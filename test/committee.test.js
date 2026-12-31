const test = require('node:test')
const sharp = require('sharp')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const request = require('supertest')
const { createApp } = require('../src/app')
const { config, database } = require('../src/config')
const { createPool } = require('../src/db')
const { migrate } = require('../scripts/migrate')
const { seed } = require('../scripts/seed')
const { setPin } = require('../scripts/set-admin-pin')
const { processMail } = require('../scripts/send-announcements')
const { youtubeId } = require('../src/committee-operations')
const { participantCsv } = require('../src/committee-report')

test('YouTube link validation and spreadsheet-safe participant export',()=>{
  assert.equal(youtubeId('https://www.youtube.com/live/abcdefghijk?si=example'),'abcdefghijk')
  assert.equal(youtubeId('https://youtu.be/abcdefghijk'),'abcdefghijk')
  assert.equal(youtubeId('https://youtube.com.example.com/live/abcdefghijk'),null)
  assert.equal(youtubeId('https://username@youtube.com/live/abcdefghijk'),null)
  assert.match(participantCsv([{name:'=SUM(1)',email:'sample@invalid',attendance:[0,0,0,0]}]),/"'=SUM\(1\)"/)
})

test('committee workflows against MySQL',{skip:!process.env.TEST_COMMITTEE_DB_NAME},async t=>{
  const db = process.env.TEST_COMMITTEE_DB_NAME
  assert.match(db,/_test$/)
  const pool = createPool(database({...process.env,DB_NAME:db}))
  t.after(()=>pool.end())
  await migrate(pool)
  await seed(pool)
  const committeeEmail='committee-'+randomUUID()+'@example.org'
  const schoolEmail='speaker-'+randomUUID()+'@pribadidepok.sch.id'
  const pendingEmail='pending-'+randomUUID()+'@pribadidepok.sch.id'
  const participantEmail='visitor-'+randomUUID()+'@example.org'
  const settings=config({SESSION_SECRET:randomUUID(),GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',ADMIN_EMAILS:committeeEmail,MAIL_HOST:'smtp.example.org',MAIL_FROM:'event@example.org'})
  const identities=new Map()
  const provider={
    async start(callback,portal){
      const state=randomUUID()
      return {flow:{state,started:Date.now(),portal},url:callback+'?state='+state}
    },
    async finish(url){
      const email=identities.get(url.searchParams.get('state'))
      return {sub:email,email,name:email.split('@')[0],email_verified:true,hd:[schoolEmail,pendingEmail].includes(email)?'pribadidepok.sch.id':undefined}
    }
  }
  const app=createApp(settings,pool,provider)
  const admin=request.agent(app)
  const speaker=request.agent(app)
  const participant=request.agent(app)
  const guest=request(app)
  const csrf=response=>response.text.match(/name="csrf-token" content="([a-f0-9]+)"/)?.[1]||
    response.text.match(/name="csrf" value="([a-f0-9]+)"/)?.[1]
  async function enter(agent,start,email,expected=303){
    const initial=await agent.get(start).expect(302)
    const callback=new URL(initial.headers.location)
    identities.set(callback.searchParams.get('state'),email)
    await agent.get(callback.pathname+callback.search).expect(expected)
  }
  await enter(admin,'/auth/google?portal=admin',committeeEmail)
  await enter(participant,'/auth/google',participantEmail)
  await participant.post('/participant/register').type('form').send({
    csrf:csrf(await participant.get('/participant/register')),certificate_name:'=Formula example',institution:'Test school',occupation:'Teacher',city:'Depok'
  }).expect(303)
  await admin.get('/admin/submissions/live').expect(303).expect('Location','/admin/pin')
  await admin.get('/admin/participants.csv').expect(303)
  await participant.get('/admin/submissions').expect(403)
  await setPin(pool,committeeEmail,settings.admins,async()=> '463921')
  await admin.post('/admin/pin').type('form').send({csrf:csrf(await admin.get('/admin/pin')),pin:'463921'}).expect(303)
  const token=csrf(await admin.get('/admin').expect(200))
  const post=(path,body={})=>admin.post('/admin/'+path).type('form').send({csrf:token,...body})
  await t.test('the landing collage grows to two rows of fifteen and only shows visible photos',async t=>{
    const prefix='hero-test-'+randomUUID()
    t.after(()=>pool.execute('DELETE FROM hero_photos WHERE label LIKE ?',[prefix+'-%']))
    const png=await sharp({create:{width:40,height:60,channels:4,background:'#4488ff80'}}).png().toBuffer()
    const upload=()=>admin.post('/admin/hero-photos').set('X-CSRF-Token',token)
    const attach=(req,index)=>req.attach('photos',png,{filename:prefix+'-'+index+'.png'})
    const checkRows=async count=>{
      const home=await guest.get('/').expect(200)
      const tracks=[...home.text.matchAll(/data-hero-photo-count="(\d+)"/g)].map(match=>Number(match[1]))
      assert.deepEqual(tracks,[Math.ceil(count/2),Math.floor(count/2)])
    }
    await participant.get('/admin/hero-photos').expect(403)
    await admin.get('/admin/hero-photos').expect(200,/5 upper row · 5 lower row/)
    await checkRows(10)
    await attach(admin.post('/admin/hero-photos'),0).expect(403)
    await attach(upload(),0).attach('photos',Buffer.from('invalid'),{filename:'bad.png'}).expect(422)
    await checkRows(10)
    for (const offset of [0,10]) {
      let batch=upload()
      for (let index=1;index<=10;index++) batch=attach(batch,offset+index)
      await batch.expect(201)
      await checkRows(20+offset)
    }
    const [[photo]]=await pool.execute('SELECT id FROM hero_photos WHERE label=?',[prefix+'-1'])
    await guest.get('/hero-photos/'+photo.id).expect(200).expect('Content-Type',/image\/webp/)
    await post('hero-photos/'+photo.id+'/visibility',{visible:'0'}).expect(303)
    await guest.get('/hero-photos/'+photo.id).expect(404)
    await admin.get('/admin/hero-photos/'+photo.id+'/image').expect(200)
    await checkRows(29)
    await post('hero-photos/'+photo.id+'/visibility',{visible:'1'}).expect(303)
    await checkRows(30)
  })
  await post('roster/4',{email:schoolEmail,active:'1'}).expect(303)
  await enter(speaker,'/speaker/auth/google',schoolEmail)
  await admin.get('/admin/submissions').expect(200,/\/admin\/programme\?speaker=4[^>]*>Assign a session/)
  await admin.get('/admin/programme?speaker=4').expect(200,/Assign a session to/)
  const speakerToken=csrf(await speaker.get('/speaker/profile').expect(200))
  const bio=Array(90).fill('Teaching').join(' ')
  await speaker.post('/speaker/profile').set('X-CSRF-Token',speakerToken).field('revision','0').field('intent','complete')
    .field('name','Private Teacher').field('role','Speaker').field('bio',bio).expect(200)
  const [[profile]]=await pool.query('SELECT id FROM speaker_revisions WHERE speaker_id=4 ORDER BY id DESC LIMIT 1')
  const draft={revision:'0',intent:'draft',title:'Private working title',topic:'Reading',lang:'EN',link:'https://example.org/slides',abstract:bio,related:'[2]',refs:'[{"type":"Citation","text":"Reference for workshop"}]'}
  await speaker.post('/speaker/session/4').set('X-CSRF-Token',speakerToken).type('form').send(draft).expect(200)

  async function latest(){
    return (await pool.query('SELECT * FROM session_revisions WHERE session_id=4 ORDER BY id DESC LIMIT 1'))[0][0]
  }
  function action(kind,id,command,body){
    return post('revisions/'+kind+'/'+id+'/'+command,{review:'0',publication:'0',...body})
  }
  await t.test('a speaker can submit a topic before scheduling and keep the review after assignment',async()=>{
    const pending=request.agent(app)
    await enter(pending,'/speaker/auth/google',pendingEmail)
    const [[{speaker_id}]]=await pool.execute('SELECT speaker_id FROM speaker_allowlist WHERE email=?',[pendingEmail])
    const page=await pending.get('/speaker/session').expect(200,/My Topic/).expect(/action="\/speaker\/session\/topic"/)
    const save=body=>pending.post('/speaker/session/topic').set('X-CSRF-Token',csrf(page)).type('form').send(body)
    const topic={...draft,title:'Unscheduled reading workshop',related:'[]'}
    await save(topic).expect(200)
    const [[first]]=await pool.execute('SELECT id FROM session_revisions WHERE topic_speaker_id=?',[speaker_id])
    await save({...topic,intent:'submit',revision:String(first.id)}).expect(200)
    await save(topic).expect(409)
    const [[submitted]]=await pool.execute("SELECT id FROM session_revisions WHERE topic_speaker_id=? AND action='submitted'",[speaker_id])
    await speaker.get('/speaker/session').expect(200).expect(r=>assert.doesNotMatch(r.text,/Unscheduled reading workshop/))
    await admin.get('/admin/submissions').expect(200,/Unscheduled Topics/).expect(/Unscheduled reading workshop/)
    await action('session',submitted.id,'approve',{comment:'Topic approved'}).expect(303)
    const [[approval]]=await pool.execute('SELECT id FROM session_reviews WHERE revision_id=?',[submitted.id])
    await action('session',submitted.id,'publish',{review:String(approval.id)}).expect(409)
    await post('programme/44/edit',{day:'4',primary:String(speaker_id)}).expect(303)
    await pending.get('/speaker/session').expect(200,/action="\/speaker\/session\/44"/).expect(/Topic approved/)
    await admin.get('/admin/revisions/session/'+submitted.id).expect(200,/Publish approved revision/)
    await action('session',submitted.id,'publish',{review:String(approval.id)}).expect(303)
    await guest.get('/programme/44').expect(200,/Unscheduled reading workshop/)
  })
  await t.test('profile can be published independently of session review',async()=>{
    await guest.get('/programme/4').expect(200).expect(r=>assert.doesNotMatch(r.text,/Private Teacher|Private working title/))
    await action('profile',profile.id,'publish').expect(409)
    await action('profile',profile.id,'approve').expect(303)
    const [[review]]=await pool.execute('SELECT id FROM speaker_reviews WHERE revision_id=?',[profile.id])
    await guest.get('/programme/4').expect(200).expect(r=>assert.doesNotMatch(r.text,/Private Teacher/))
    await action('profile',profile.id,'publish',{review:String(review.id)}).expect(303)
    await guest.get('/programme/4').expect(200,/Private Teacher/).expect(r=>assert.doesNotMatch(r.text,/Private working title/))
  })
  await t.test('draft, changes, approval, publication and withdrawal use exact revisions',async()=>{
    const first=await latest()
    await action('session',first.id,'approve').expect(409)
    await speaker.post('/speaker/session/4').set('X-CSRF-Token',speakerToken).type('form')
      .send({...draft,revision:String(first.id),intent:'submit',title:'First submission'}).expect(200)
    const submitted=await latest()
    await admin.get('/admin/revisions/session/'+submitted.id).expect(200,/Previous revision/)
    await action('session',submitted.id,'request-changes').expect(422)
    await action('session',submitted.id,'request-changes',{comment:'Clarify the takeaway'}).expect(303)
    await speaker.get('/speaker/session').expect(200,/Clarify the takeaway/)
    await action('session',submitted.id,'approve').expect(409)
    await speaker.post('/speaker/session/4').set('X-CSRF-Token',speakerToken).type('form')
      .send({...draft,revision:String(submitted.id),intent:'submit',title:'Workshop approved for publication'}).expect(200)
    const updated=await latest()
    await action('session',updated.id,'approve',{comment:'Ready'}).expect(303)
    const [[approval]]=await pool.execute('SELECT id FROM session_reviews WHERE revision_id=?',[updated.id])
    await guest.get('/programme/4').expect(200).expect(r=>assert.doesNotMatch(r.text,/Workshop approved/))
    await speaker.post('/speaker/session/4').set('X-CSRF-Token',speakerToken).type('form')
      .send({...draft,revision:String(updated.id),title:'New private edit'}).expect(200)
    await action('session',updated.id,'publish',{review:String(approval.id)}).expect(303)
    await guest.get('/programme/4').expect(200,/Workshop approved for publication/).expect(/Reference for workshop/)
      .expect(r=>assert.doesNotMatch(r.text,/New private edit/))
    await action('session',updated.id,'unpublish',{review:String(approval.id),publication:String(updated.id)}).expect(303)
    await guest.get('/programme/4').expect(200).expect(r=>assert.doesNotMatch(r.text,/Workshop approved|Reference for workshop/))
    await admin.get('/admin/submissions/live').expect(200,/New private edit/)
  })

  await t.test('admin pages, fixed slot changes and speaker recording state',async()=>{
    for (const page of ['submissions','video','programme','streams','announcements','participants','certificates','resources','settings']) {
      await admin.get('/admin/'+page).expect(200)
    }
    await post('programme/4/move',{day:'1',slot:'4',direction:'earlier'}).expect(303)
    await post('programme/4/move',{day:'1',slot:'4',direction:'earlier'}).expect(409)
    const [moved]=await pool.query('SELECT id,slot_id FROM sessions WHERE id IN (3,4) ORDER BY id')
    assert.deepEqual(moved.map(row=>row.slot_id),[4,3])
    await post('video/4',{day:'1',stage:'edited',rehearsed:'1',rehearsal:'2027-01-25T14:30'}).expect(303)
    await speaker.get('/speaker/stream').expect(200,/Complete/)
    await post('streams',{day:'1',youtube:'https://www.youtube.com/live/abcdefghijk'}).expect(303)
    await speaker.get('/speaker/stream').expect(200,/abcdefghijk/)
    await post('streams/4/code',{day:'1',intent:'generate',opens:'2099-02-01T09:00',closes:'2099-02-01T09:25'}).expect(303)
    await admin.get('/admin/streams/4/reveal').expect(200).expect(r=>assert.match(r.body.code,/^[A-F0-9]{10}$/))
    await guest.get('/admin/streams/4/reveal').expect(403)
    await post('streams/4/code',{day:'1',intent:'close'}).expect(303)
    await admin.get('/admin/streams').expect(200,/Closed/)
  })

  await t.test('audience and email queue, CSV, resources and public settings',async()=>{
    await post('announcements',{audience:'speakers',title:'Speaker-only recording memo',message:'Recording time confirmed',pinned:'1',mail:'1'}).expect(303)
    await speaker.get('/speaker/announcements').expect(200,/Speaker-only recording memo/)
    await participant.get('/participant/announcements').expect(200).expect(r=>assert.doesNotMatch(r.text,/Speaker-only recording memo/))
    const sent=[]
    await processMail(pool,{sendMail:async item=>sent.push(item)},settings.mail)
    await processMail(pool,{sendMail:async item=>sent.push(item)},settings.mail)
    assert.deepEqual(sent.map(item=>item.to).sort(),[pendingEmail,schoolEmail].sort())
    await admin.get('/admin/participants.csv?q=formula').expect(200).expect('Content-Type',/text\/csv/).expect(r=>assert.match(r.text,/"'=Formula example"/))
    const lib=await admin.get('/admin/resources').expect(200)
    const version=lib.text.match(/name="version" value="([a-f0-9]+)"/)[1]
    await post('resources',{theme:'0',version,intent:'add',title:'Committee reference',type:'Book'}).expect(303)
    await post('resources',{theme:'0',version,intent:'add',title:'Old form',type:'Book'}).expect(409)
    await speaker.get('/speaker/resources').expect(200,/Committee reference/)
    await post('settings',{banner:'Conference update',registration_open:'1',show_keynotes:'1',show_titles:'1'}).expect(303)
    await guest.get('/').expect(200,/Conference update/)
    await post('programme/visibility',{visible:'0',day:'1'}).expect(303)
    await guest.get('/').expect(200,/The programme will be announced soon/)
    await guest.get('/programme/4').expect(404)
  })
  await t.test('committee removal blocks each portal and restoring retains existing records',async()=>{
    const [[{id:participantId}]]=await pool.execute('SELECT id FROM users WHERE email=?',[participantEmail])
    await admin.get('/admin/participants').expect(200,/Confirm removal/)
    await admin.get('/admin/submissions').expect(200,/Remove speaker/)
    await admin.post('/admin/roster/4/remove').type('form').send({}).expect(403)
    await post('roster/4/remove').expect(303)
    await admin.get('/admin/submissions').expect(200,/Removed Speakers/)
    await participant.get('/programme/4').expect(200).expect(r=>assert.doesNotMatch(r.text,/Private Teacher/))
    await speaker.get('/speaker/session').expect(302).expect('Location','/speaker')
    await enter(request.agent(app),'/speaker/auth/google',schoolEmail,403)
    await post('programme/44/edit',{day:'4',primary:'4'}).expect(422)
    await post('participants/'+participantId+'/remove').expect(303)
    await admin.get('/admin/participants').expect(200,/Removed Participants/)
    await admin.get('/admin/participants.csv').expect(200).expect(r=>assert.ok(!r.text.includes(participantEmail)))
    await participant.get('/participant').expect(200).expect(r=>assert.doesNotMatch(r.text,/sidebar-nav/))
    await enter(request.agent(app),'/auth/google',participantEmail,403)
    await post('roster/4/restore').expect(303)
    await post('participants/'+participantId+'/restore').expect(303)
    await speaker.get('/speaker/profile').expect(200,/Private Teacher/)
    await participant.get('/participant').expect(200,/sidebar-nav/)
    await participant.get('/programme/4').expect(200,/Private Teacher/)
  })
  await post('lock').expect(303)
  await admin.get('/admin/revisions/profile/'+profile.id).expect(303).expect('Location','/admin/pin')
})
