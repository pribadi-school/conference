const test = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const request = require('supertest')
const { createApp } = require('../src/app')
const { config,database } = require('../src/config')
const { createPool } = require('../src/db')
const { migrate } = require('../scripts/migrate')
const { seed } = require('../scripts/seed')
const { setPin } = require('../scripts/set-admin-pin')
const { codeHash,windowOpen } = require('../src/attendance')
const { eligibility } = require('../src/certificates')
const { sendCertificates } = require('../scripts/send-certificates')

test('attendance opens inclusively and closes exclusively, and every day has its own requirement',()=>{
  const open=new Date('2027-02-01T02:00:00Z')
  const close=new Date('2027-02-01T02:25:00Z')
  const window={opens_at:open,closes_at:close,closed_at:null}
  assert.equal(windowOpen(window,new Date(+open-1)),false)
  assert.equal(windowOpen(window,open),true)
  assert.equal(windowOpen(window,new Date(+close-1)),true)
  assert.equal(windowOpen(window,close),false)
  assert.equal(windowOpen({...window,closed_at:open},open),false)
  const days=[1,2,3,4].map(day=>({day,count:5,keynote:true}))
  assert.equal(eligibility(days).eligible,true)
  days[0].count=6
  days[3].count=4
  assert.equal(eligibility(days).total,20)
  assert.equal(eligibility(days).eligible,false)
  days[3]={day:4,count:5,keynote:false}
  assert.equal(eligibility(days).eligible,false)
})

test('attendance and certificate delivery against MySQL',{skip:!process.env.TEST_ATTENDANCE_DB_NAME},async t=>{
  const db=process.env.TEST_ATTENDANCE_DB_NAME
  assert.match(db,/_test$/)
  const pool=createPool(database({...process.env,DB_NAME:db}))
  t.after(()=>pool.end())
  await migrate(pool)
  await seed(pool)
  const adminEmail='committee-'+randomUUID()+'@example.org'
  const speakerEmail='speaker-'+randomUUID()+'@pribadidepok.sch.id'
  const recipientEmail='participant-'+randomUUID()+'@example.org'
  const settings=config({SESSION_SECRET:randomUUID(),GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',
    ADMIN_EMAILS:adminEmail,MAIL_HOST:'smtp.example.org',MAIL_FROM:'event@example.org'})
  const identities=new Map()
  const provider={
    async start(callback,portal){
      const state=randomUUID()
      return {flow:{state,started:Date.now(),portal},url:callback+'?state='+state}
    },
    async finish(url){
      const email=identities.get(url.searchParams.get('state'))
      return {sub:email,email,name:email===speakerEmail?'Sample Speaker':'Sample Participant',email_verified:true,hd:email===speakerEmail?'pribadidepok.sch.id':undefined}
    }
  }
  const app=createApp(settings,pool,provider)
  const admin=request.agent(app), speaker=request.agent(app), participant=request.agent(app)
  const guest=request(app)
  const csrf=result=>result.text.match(/name="csrf-token" content="([a-f0-9]+)"/)?.[1]||
    result.text.match(/name="csrf" value="([a-f0-9]+)"/)?.[1]
  async function enter(agent,path,email){
    const url=new URL((await agent.get(path).expect(302)).headers.location)
    identities.set(url.searchParams.get('state'),email)
    await agent.get(url.pathname+url.search).expect(303)
  }
  await enter(participant,'/auth/google',recipientEmail)
  await participant.post('/participant/register').type('form').send({
    csrf:csrf(await participant.get('/participant/register')),certificate_name:'Nadía Rahma',institution:'Sample school',occupation:'Teacher',city:'Depok'
  }).expect(303)
  const [[{id:uid}]]=await pool.execute('SELECT id FROM users WHERE email=?',[recipientEmail])
  const pt=csrf(await participant.get('/participant/watch').expect(200))
  const claim=(session,code,token=pt)=>participant.post('/participant/attendance').set('Accept','application/json')
    .type('form').send({csrf:token,session,code})
  await enter(admin,'/auth/google?portal=admin',adminEmail)
  await setPin(pool,adminEmail,settings.admins,async()=> '478201')
  await admin.post('/admin/pin').type('form').send({csrf:csrf(await admin.get('/admin/pin')),pin:'478201'}).expect(303)
  const at=csrf(await admin.get('/admin').expect(200))
  const adminPost=(path,body={})=>admin.post('/admin/'+path).type('form').send({csrf:at,...body})
  await adminPost('roster/4',{email:speakerEmail,active:'1'}).expect(303)
  await enter(speaker,'/speaker/auth/google',speakerEmail)

  const previous=[1,2,3,4,5,6,12,13,14,15,16,23,24,25,26,27,35,36,37,38]
  for(const id of previous) await pool.execute('INSERT INTO attendance (user_id,session_id) VALUES (?,?)',[uid,id])
  await participant.get('/participant/certificate').expect(200,/Unlocks after 5 sessions/)
  await participant.get('/participant/certificate.pdf').expect(303).expect('Location','/participant/certificate')
  const old='AABBCCDDEE', current='12345ABCDE'
  async function window(code,offsetStart,offsetEnd){
    const now=Date.now()
    await pool.execute(`INSERT INTO session_codes (session_id,code_hash,secret_box,opens_at,closes_at)
      VALUES (34,?,'test',?,?) ON DUPLICATE KEY UPDATE code_hash=?,opens_at=?,closes_at=?,closed_at=NULL`,
      [codeHash(code),new Date(now+offsetStart),new Date(now+offsetEnd),codeHash(code),new Date(now+offsetStart),new Date(now+offsetEnd)])
  }

  await t.test('wrong window, code, session, CSRF and paused redemption are rejected',async()=>{
    await claim('34',current,'bad-token').expect(403)
    await window(current,60000,120000)
    await claim('34',current).expect(422).expect(r=>assert.match(r.body.message,/not open/))
    await window(current,-120000,-60000)
    await claim('34',current).expect(422).expect(r=>assert.match(r.body.message,/not open/))
    await window(old,-60000,60000)
    await window(current,-60000,60000)
    await claim('34',old).expect(422).expect(r=>assert.match(r.body.message,/does not match/))
    await claim('33',current).expect(422)
    await pool.query("INSERT INTO conference_settings VALUES ('codes_enabled','0')")
    await claim('34',current).expect(403).expect(r=>assert.match(r.body.message,/paused/))
    await pool.query("UPDATE conference_settings SET setting_value='1' WHERE setting_key='codes_enabled'")
  })

  let certificate, originalPdf
  await t.test('claiming a keynote outside the plan is idempotent and issues the PDF snapshot',async()=>{
    await adminPost('certificates',{ signatory_one:'Conference Chair',signatory_two:'Programme Director' }).expect(303)
    const responses=await Promise.all([claim('34',current.toLowerCase()),claim('34',current)])
    assert.deepEqual(responses.map(r=>r.status),[200,200])
    assert.deepEqual(responses.map(r=>r.body.already).sort(),[false,true])
    assert.ok(responses.every(r=>r.body.eligible && r.body.total===21))
    const [[stats]]=await pool.execute('SELECT COUNT(*) AS n FROM attendance WHERE user_id=? AND session_id=34',[uid])
    assert.equal(stats.n,1)
    const [issued]=await pool.execute('SELECT * FROM certificates WHERE user_id=?',[uid])
    assert.equal(issued.length,1)
    certificate=issued[0]
    assert.equal(certificate.attended_total,21)
    assert.equal(certificate.recipient_name,'Nadía Rahma')
    const pdf=await participant.get('/participant/certificate.pdf').expect(200).expect('Content-Type',/application\/pdf/)
    assert.equal(pdf.body.subarray(0,4).toString(),'%PDF')
    originalPdf=pdf.body
    await participant.get('/participant/certificate').expect(200,/Download PDF/)
    await guest.get('/verify/'+certificate.verify_code.toUpperCase()).expect(200,/Nadía Rahma/)
      .expect('X-Robots-Tag',/noindex/).expect(r=>assert.ok(!r.text.includes(recipientEmail)))
    await guest.get('/verify/'+'f'.repeat(32)).expect(404)
    await speaker.get('/admin/certificates/'+certificate.id+'/pdf').expect(403)
  })

  await t.test('committee resend keeps issued details and delivers only once per queue item',async()=>{
    await adminPost('certificates',{signatory_one:'Updated signatory'}).expect(303)
    await adminPost('certificates/'+certificate.id+'/resend').expect(303)
    await adminPost('certificates/'+certificate.id+'/resend').expect(409)
    const messages=[]
    const transport={sendMail:async message=>messages.push(message)}
    await sendCertificates(pool,transport,settings.mail)
    await sendCertificates(pool,transport,settings.mail)
    assert.equal(messages.length,1)
    assert.equal(messages[0].to,recipientEmail)
    assert.match(messages[0].text,new RegExp(certificate.verify_code))
    assert.deepEqual(messages[0].attachments[0].content,originalPdf)
    await admin.get('/admin/certificates').expect(200,/Email sent/)
    const [[original]]=await pool.execute('SELECT * FROM certificates WHERE id=?',[certificate.id])
    assert.equal(original.signatory_one,'Conference Chair')
    assert.equal(original.verify_code,certificate.verify_code)
  })

  await t.test('committee premiere enables speaker issuance without participant attendance',async()=>{
    await speaker.get('/speaker/certificate').expect(200,/confirms your session has aired/)
    await adminPost('video/4',{day:'1',stage:'aired'}).expect(303)
    await adminPost('certificates/issue/speaker').expect(303).expect('Location','/admin/certificates?issued=1')
    await speaker.get('/speaker/certificate.pdf').expect(200).expect('Content-Type',/application\/pdf/)
    const [[item]]=await pool.execute("SELECT c.* FROM certificates c JOIN users u ON u.id=c.user_id WHERE email=? AND kind='speaker'",[speakerEmail])
    assert.ok(item)
    assert.equal(item.attended_total,null)
    await guest.get('/verify/'+item.verify_code).expect(200,/Certificate of Appreciation/)
  })

  await t.test('attempt limits persist past a page reload',async()=>{
    await pool.execute('UPDATE attendance_attempts SET attempts=15,window_started_at=UTC_TIMESTAMP() WHERE user_id=?',[uid])
    await participant.get('/participant/watch').expect(200)
    await claim('34',current).expect(429).expect('Retry-After',/^[0-9]+$/)
    await pool.execute('UPDATE attendance_attempts SET window_started_at=UTC_TIMESTAMP()-INTERVAL 6 MINUTE WHERE user_id=?',[uid])
    await claim('34',current).expect(200)
  })
})
