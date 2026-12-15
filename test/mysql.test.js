const test = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const request = require('supertest')
const { createApp } = require('../src/app')
const { createPool } = require('../src/db')
const { config, database } = require('../src/config')
const { migrate } = require('../scripts/migrate')
const { seed } = require('../scripts/seed')
const { setPin } = require('../scripts/set-admin-pin')

test('MySQL and HTTP integration', { skip: !process.env.TEST_DB_NAME }, async t => {
  assert.match(process.env.TEST_DB_NAME, /_test$/, 'Use a dedicated database ending in _test')
  const pool = createPool(database({ ...process.env, DB_NAME: process.env.TEST_DB_NAME }))
  t.after(() => pool.end())
  const id = randomUUID()
  const email = id + '@pribadidepok.sch.id'
  const settings = config({ SESSION_SECRET: id, GOOGLE_CLIENT_ID: 'test',
    GOOGLE_CLIENT_SECRET: 'test', ADMIN_EMAILS: email })
  let claims = { email, email_verified: true, sub: id, name: '<Teacher>' }
  const provider = {
    async start(callback, portal) {
      return { flow: { state: id, started: Date.now(), portal }, url: callback + '?state=' + id + '&code=test' }
    },
    async finish() { return claims }
  }
  const build = () => createApp(settings, pool, provider)
  const app = build()
  const agent = request.agent(app)
  const csrf = res => res.text.match(/name="csrf" value="([a-f0-9]+)"/)[1]
  const callback = async start => (await agent.get(start).expect(302)).headers.location.replace(settings.baseUrl, '')
  const count = async table => (await pool.query('SELECT COUNT(*) AS n FROM ??', [table]))[0][0].n

  await t.test('repeatable migrations, sample data and readiness', async () => {
    await migrate(pool)
    await migrate(pool)
    await seed(pool)
    await seed(pool)
    assert.equal(await count('sessions'), 44)
    assert.equal(await count('conference_days'), 4)
    assert.equal(await count('speakers'), 52)
    await agent.get('/healthz').expect(200, { status: 'ok' })
    await agent.get('/').expect(200).expect('content-security-policy', /frame-ancestors 'none'/)
    await agent.get('/admin/pin').expect(403)
    await agent.get('/.env').expect(404)
  })

  await t.test('callback binding, unverified identity and replay', async () => {
    const url = await callback('/auth/google')
    await agent.get('/speaker' + url).expect(400)
    await agent.get(url.replace(id, 'invalid')).expect(400)
    claims.email_verified = false
    await agent.get(url).expect(403)
    claims.email_verified = true
    await agent.get(url).expect(400)
  })

  await t.test('session rotation, persistence across app instances and escaping', async () => {
    const start = await agent.get('/auth/google').expect(302)
    const result = await agent.get(start.headers.location.replace(settings.baseUrl, '')).expect(303)
    const cookie = result.headers['set-cookie'][0]
    assert.notEqual(cookie.split(';')[0], start.headers['set-cookie'][0].split(';')[0])
    assert.match(cookie, /HttpOnly.*SameSite=Lax/)
    await request(build()).get('/participant').set('Cookie', cookie.split(';')[0]).expect(200, /&lt;Teacher&gt;/)
    await agent.post('/logout').send({}).expect(403)
  })

  await t.test('speaker requires both domain checks and a current allowlist entry', async () => {
    const speaker = async status => agent.get(await callback('/speaker/auth/google')).expect(status)
    claims.hd = 'pribadidepok.sch.id'
    await speaker(403)
    await pool.execute('INSERT INTO speaker_allowlist(email) VALUES (?)', [email])
    claims.hd = 'example.org'
    await speaker(403)
    claims.hd = 'pribadidepok.sch.id'
    await speaker(303)
    await agent.get('/speaker').expect(200, /signed in to the speaker/)
    await agent.get('/participant').expect(200, /signed in to the participant/)
    await pool.execute('UPDATE speaker_allowlist SET active=0 WHERE email=?', [email])
    await agent.get('/speaker').expect(200, /invited/)
  })

  await t.test('PIN setup, role checks, CSRF, lock, rotation and logout', async () => {
    const [[user]] = await pool.execute('SELECT id FROM users WHERE google_sub=?', [id])
    const changePin = () => setPin(pool, email, settings.admins, async () => '516283')
    await agent.get('/admin').expect(303).expect('Location', '/admin/pin')
    await agent.get('/admin/pin').expect(200, /pending setup/)
    await changePin()
    const token = csrf(await agent.get('/admin/pin').expect(200))
    const unlock = (csrf, pin) => agent.post('/admin/pin').type('form').send({ csrf, pin })
    await unlock('bad', '516283').expect(403)
    await unlock(token, '111111').expect(403)
    await unlock(token, '516283').expect(303)
    const opened = await agent.get('/admin').expect(200, /Lock admin/)
    await agent.post('/admin/lock').type('form').send({ csrf: csrf(opened) }).expect(303)
    await agent.get('/admin').expect(303)
    await unlock(csrf(await agent.get('/admin/pin')), '516283').expect(303)
    await changePin()
    await agent.get('/admin').expect(303)
    settings.admins.clear()
    await agent.get('/admin/pin').expect(403)
    await pool.execute("INSERT INTO user_roles VALUES (?,'admin')", [user.id])
    const locked = await agent.get('/admin/pin').expect(200)
    await unlock(csrf(locked), '111111').expect(403)
    await unlock(csrf(locked), '111111').expect(403)
    await unlock(csrf(locked), '111111').expect(429)
    await agent.post('/logout').type('form').send({ csrf: csrf(locked) }).expect(303)
    await agent.get('/participant').expect(200, /Register free/)
  })
  await t.test('admin sign-in denies unlisted users and production cookies use HTTPS', async () => {
    claims = { ...claims, sub: randomUUID(), email: 'unlisted@example.org' }
    await agent.get(await callback('/auth/google?portal=admin')).expect(403)
    const secure = createApp({ ...settings, secure: true, trustProxy: 1 }, pool, provider)
    const res = await request(secure).get('/auth/google').set('X-Forwarded-Proto', 'https').expect(302)
    assert.match(res.headers['set-cookie'][0], /^__Host-pdsc=.*Secure/)
  })
})
