const test = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { mkdtemp, rm } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const path = require('node:path')
const request = require('supertest')
const sharp = require('sharp')
const { createApp } = require('../src/app')
const { config, database } = require('../src/config')
const { createPool } = require('../src/db')
const { migrate } = require('../scripts/migrate')
const { setPin } = require('../scripts/set-admin-pin')

test('Photo Studio keeps edits private until the owner adds them to the collage', { skip: !process.env.TEST_COMMITTEE_DB_NAME }, async t => {
  const name=process.env.TEST_COMMITTEE_DB_NAME
  assert.match(name,/_test$/)
  const pool=createPool(database({...process.env,DB_NAME:name}))
  t.after(()=>pool.end())
  await migrate(pool)
  const email='studio-'+randomUUID()+'@example.org'
  const speakerEmail='studio-'+randomUUID()+'@pribadidepok.sch.id'
  const photoDir=await mkdtemp(path.join(tmpdir(),'pdsc-studio-test-'))
  t.after(()=>rm(photoDir,{recursive:true}))
  const settings=config({SESSION_SECRET:randomUUID(),GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',
    ADMIN_EMAILS:email,OPENAI_API_KEY:'test-key',UPLOAD_DIR:photoDir})
  const provider={
    async start(callback,portal) {
      const state=randomUUID()
      return {flow:{state,started:Date.now(),portal},url:callback+'?state='+state}
    },
    async finish(_url,flow) {
      const school=flow.portal==='speaker'
      return {sub:school?speakerEmail:email,email:school?speakerEmail:email,name:'Studio Test',
        email_verified:true,hd:school?'pribadidepok.sch.id':undefined}
    }
  }
  const app=createApp(settings,pool,provider)
  const admin=request.agent(app)
  const guest=request(app)
  const entry=await admin.get('/auth/google?portal=admin').expect(302)
  const callback=new URL(entry.headers.location)
  await admin.get(callback.pathname+callback.search).expect(303)
  await setPin(pool,email,settings.admins,async()=> '463921')
  const pinPage=await admin.get('/admin/pin').expect(200)
  const pinToken=pinPage.text.match(/name="csrf" value="([a-f0-9]+)"/)[1]
  await admin.post('/admin/pin').type('form').send({csrf:pinToken,pin:'463921'}).expect(303)
  const studioPage=await admin.get('/admin/photo-studio').expect(200,/Create a portrait/)
  const token=studioPage.text.match(/name="csrf-token" content="([a-f0-9]+)"/)[1]
  const post=(path,body={})=>admin.post('/admin/'+path).type('form').send({csrf:token,...body})
  const label='studio-test-'+randomUUID()
  const speakerLabel=label+'-speaker'
  try {
    const right=await sharp({create:{width:75,height:90,channels:4,background:'#2266dd'}}).png().toBuffer()
    const source=await sharp({create:{width:150,height:90,channels:4,background:'#de2822'}})
      .composite([{input:right,left:75,top:0}]).png().toBuffer()
    const result=await sharp(source).extend({top:8,bottom:0,left:8,right:8,background:'#00000000'}).webp().toBuffer()
    const editor=t.mock.method(globalThis,'fetch',async(url,options)=>{
      assert.equal(url,'https://api.openai.com/v1/images/edits')
      const payload=JSON.parse(options.body)
      assert.equal(payload.background,'transparent')
      assert.equal(payload.store,false)
      assert.match(payload.images[0].image_url,/^data:image\/webp;base64,/)
      assert.match(payload.prompt,/Preserve their recognizable facial features/)
      return Response.json({data:[{b64_json:result.toString('base64')}]})
    })
    async function waitForJob(name) {
      for (let i=0;i<60;i++) {
        const [[job]]=await pool.execute('SELECT id,status,source FROM photo_studio_jobs WHERE label=?',[name])
        if (job?.status === 'ready' || job?.status === 'failed') return job
        await new Promise(resolve=>setTimeout(resolve,25))
      }
      assert.fail('Studio job did not finish')
    }
    await admin.post('/admin/photo-studio').set('X-CSRF-Token',token)
      .field('preset','keynote').field('permission','yes')
      .attach('photo',source,{filename:label+'.png'}).expect(202)
    const job=await waitForJob(label)
    assert.equal(editor.mock.callCount(),1)
    assert.equal(job?.status,'ready')
    assert.equal(job.source,null)
    await admin.get('/admin/photo-studio/status').expect(200,/Ready for review/)
    const resultUrl='/admin/photo-studio/'+job.id+'/result'
    await guest.get(resultUrl).expect(403)
    await admin.get(resultUrl+'?download=1').expect(200).expect('Content-Type',/image\/webp/)
      .expect('Content-Disposition',/attachment/)
    const [[privatePhoto]]=await pool.execute('SELECT id FROM hero_photos WHERE label=?',[label])
    assert.equal(privatePhoto,undefined)
    await post('photo-studio/'+job.id+'/publish').expect(303)
    await post('photo-studio/'+job.id+'/publish').expect(303)
    const [photos]=await pool.execute('SELECT id FROM hero_photos WHERE label=?',[label])
    assert.equal(photos.length,1)
    await guest.get('/hero-photos/'+photos[0].id).expect(200).expect('Content-Type',/image\/webp/)

    const speaker=request.agent(app)
    const login=await speaker.get('/speaker/auth/google').expect(302)
    const speakerCallback=new URL(login.headers.location)
    await speaker.get(speakerCallback.pathname+speakerCallback.search).expect(303)
    const profile=await speaker.get('/speaker/profile').expect(200,/id="photo-studio"/)
    const speakerToken=profile.text.match(/name="csrf-token" content="([a-f0-9]+)"/)[1]
    const studio='/speaker/profile/photo-studio'
    await speaker.post(studio).set('X-CSRF-Token',speakerToken)
      .field('preset','editorial').field('permission','yes')
      .attach('photo',source,{filename:speakerLabel+'.png'}).expect(202)
    const speakerJob=await waitForJob(speakerLabel)
    assert.equal(speakerJob.status,'ready')
    await speaker.get(studio+'/status').expect(200,/Use for profile photo/)
      .expect(response=>assert.doesNotMatch(response.text,/Add to collage/))
    await admin.get('/admin/photo-studio/'+speakerJob.id+'/result').expect(404)
    await post('photo-studio/'+speakerJob.id+'/publish').expect(404)
    const portrait=await speaker.get(studio+'/'+speakerJob.id+'/result').expect(200)
    const save=(revision,x)=>speaker.post('/speaker/profile').set('X-CSRF-Token',speakerToken)
      .field('revision',String(revision)).field('intent','draft').field('role','Speaker')
      .field('zoom','1').field('crop_x',String(x)).field('crop_y','0.5')
    await save(0,1).attach('photo',portrait.body,{filename:'studio.webp'}).expect(200)
    const [[crop]]=await pool.execute(`SELECT r.id,r.original_key,r.crop_x FROM speaker_revisions r
      JOIN speaker_allowlist a ON a.speaker_id=r.speaker_id WHERE a.email=? ORDER BY r.id DESC LIMIT 1`,[speakerEmail])
    assert.equal(Number(crop.crop_x),1)
    const badge=async()=>{
      const response=await speaker.get('/speaker/photo/badge').expect(200)
      return sharp(response.body).extract({left:300,top:300,width:1,height:1}).raw().toBuffer()
    }
    const blue=await badge()
    assert.ok(blue[2]>blue[0])
    await save(crop.id,0).expect(200)
    const red=await badge()
    assert.ok(red[0]>red[2])
    await speaker.get('/speaker/profile').expect(200,/name="crop_x" value="0\.0000000"/)
    const [[updated]]=await pool.execute('SELECT original_key FROM speaker_revisions WHERE speaker_id=(SELECT speaker_id FROM speaker_allowlist WHERE email=?) ORDER BY id DESC LIMIT 1',[speakerEmail])
    assert.equal(updated.original_key,crop.original_key)
  } finally {
    const [jobs]=await pool.execute('SELECT id,hero_photo_id FROM photo_studio_jobs WHERE label IN (?,?)',[label,speakerLabel])
    for (const job of jobs) {
      await pool.execute('DELETE FROM photo_studio_jobs WHERE id=?',[job.id])
      if (job.hero_photo_id) await pool.execute('DELETE FROM hero_photos WHERE id=?',[job.hero_photo_id])
    }
  }
})
