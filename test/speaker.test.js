const test = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { mkdtemp, rm } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const path = require('node:path')
const sharp = require('sharp')
const request = require('supertest')
const { createApp } = require('../src/app')
const { createPool } = require('../src/db')
const { config, database } = require('../src/config')
const { migrate } = require('../scripts/migrate')
const { seed } = require('../scripts/seed')
const { profileInput } = require('../src/speaker-content')

const bio = n => Array(n).fill('Teacher').join(' ')
test('profile requires 80–150 words and supports incomplete drafts', () => {
  const data = { name:'Speaker', role:'Speaker' }
  for (const n of [80,150]) assert.equal(profileInput({ ...data, bio:bio(n) }).bio, bio(n))
  for (const n of [0,79,151]) assert.throws(() => profileInput({ ...data, bio:bio(n) }), /80–150/)
  assert.equal(profileInput({ ...data, bio:'Draft', intent:'draft' }).bio,'Draft')
  assert.equal(profileInput({ ...data, role:'Keynote Speaker', bio:bio(80) }).role,'Keynote Speaker')
  assert.throws(()=>profileInput({ ...data, role:'Teacher', bio:bio(80) }),/Choose Keynote Speaker or Speaker/)
})

test('speaker revisions, photo privacy and duo conflict handling', { skip: !process.env.TEST_SPEAKER_DB_NAME }, async t => {
  const name = process.env.TEST_SPEAKER_DB_NAME
  assert.match(name, /_test$/)
  const pool = createPool(database({ ...process.env, DB_NAME:name }))
  t.after(() => pool.end())
  const photoDir = await mkdtemp(path.join(tmpdir(),'pdsc-speaker-test-'))
  t.after(() => rm(photoDir,{recursive:true}))
  await migrate(pool)
  await seed(pool)
  const addresses = new Map()
  const provider = {
    async start(callback, portal) {
      const state = randomUUID()
      return { flow:{state,started:Date.now(),portal}, url:callback+'?state='+state }
    },
    async finish(url) {
      const email = addresses.get(url.searchParams.get('state'))
      return { sub:email,email,email_verified:true,hd:'pribadidepok.sch.id',name:'Test teacher' }
    }
  }
  const settings = config({ GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',SESSION_SECRET:randomUUID(),UPLOAD_DIR:photoDir })
  const site = createApp(settings,pool,provider)
  async function enter(speaker) {
    const email = randomUUID()+'@pribadidepok.sch.id'
    await pool.execute('INSERT INTO speaker_allowlist (email,speaker_id) VALUES (?,?)', [email,speaker])
    const agent = request.agent(site)
    const response = await agent.get('/speaker/auth/google').expect(302)
    const url = new URL(response.headers.location)
    addresses.set(url.searchParams.get('state'),email)
    await agent.get(url.pathname+url.search).expect(303)
    return agent
  }
  const a = await enter(4)
  const b = await enter(5)
  const open = await a.get('/speaker/profile').expect(200)
  const csrf = open.text.match(/name="csrf-token" content="([a-f0-9]+)"/)[1]
  const postProfile = (photo, name) => a.post('/speaker/profile').set('X-CSRF-Token',csrf)
    .field('revision','0').field('name','A').field('role','Speaker').field('bio',bio(80))
    .field('tone','duo').field('zoom','1.3').field('intent','complete').attach('photo',photo,name)
  await postProfile(Buffer.from('invalid'),'bad.png').expect(422)
  const original = await sharp({create:{width:80,height:120,channels:3,background:'#0a63ae'}}).png().toBuffer()
  await postProfile(original,'portrait.png').expect(200)
  await a.get('/speaker/photo/badge').expect(200).expect('Content-Type', /image\/jpeg/)
  await b.get('/speaker/photo/badge').expect(404)
  await request(site).get('/speakers/4/photo').expect(404)
  await a.get('/speaker/profile').expect(200,/Teacher Teacher Teacher/)
  const second = await b.get('/speaker/session').expect(200)
  const otherToken = second.text.match(/name="csrf-token" content="([a-f0-9]+)"/)[1]
  const form = { revision:'0', intent:'submit',title:'Test title',topic:'Student voice',lang:'EN',
    abstract:bio(40),link:'https://example.org/slides', related:'[2]',refs:'[{"type":"Citation","text":"Example reference"}]', keywords:'teaching, learning' }
  await a.post('/speaker/session/5').set('X-CSRF-Token',csrf).type('form').send(form).expect(404)
  const [left,right] = await Promise.all([
    a.post('/speaker/session/4').set('X-CSRF-Token',csrf).type('form').send(form),
    b.post('/speaker/session/4').set('X-CSRF-Token',otherToken).type('form').send({ ...form,title:'Partner title' })
  ])
  assert.deepEqual([left.status,right.status].sort(),[200,409])
  await b.get('/speaker/session').expect(200,/Revision history/)
  await request(site).get('/programme/4').expect(200).expect(response => assert.doesNotMatch(response.text,/Test title|Partner title/))
  const [[approved]] = await pool.execute('SELECT id FROM session_revisions WHERE session_id=4')
  await pool.execute("INSERT INTO published_sessions (session_id,title,abstract_text,language_code) VALUES (4,'Published session','Published bio','EN')")
  await pool.execute('INSERT INTO published_session_revisions VALUES (4,?)',[approved.id])
  await request(site).get('/programme/4').expect(200,/Example reference/)
  for (const page of ['/','/overview','/resources','/share','/stream','/programme','/certificate','/announcements','/daily']) {
    await a.get('/speaker'+page).expect(200)
  }
})
