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

  const pick = (token, number, add = true) => agent.post('/participant/plan/' + number)
    .type('form').send({ csrf: token, add: String(add) })
  const planToken = res => res.text.match(/name="csrf-token" content="([a-f0-9]+)"/)[1]

  await t.test('guest picks persist, require CSRF and exclude keynotes', async () => {
    const token = planToken(await agent.get('/').expect(200))
    await pick('invalid', 2).expect(403)
    await pick(token, 1).expect(404)
    await pick(token, 9999).expect(404)
    await pick(token, 2).expect(200)
    assert.equal((await pick(token, 2).expect(200)).body.count, 5)
    assert.equal((await pick(token, 3, false).expect(200)).body.count, 5)
    await agent.get('/').expect(200, /data-plan-count>5</)
    await request(app).get('/').expect(200, /data-plan-count>4</)
  })

  await t.test('session rotation, persistence across app instances and escaping', async () => {
    const start = await agent.get('/auth/google').expect(302)
    const result = await agent.get(start.headers.location.replace(settings.baseUrl, '')).expect(303)
    const cookie = result.headers['set-cookie'][0]
    assert.notEqual(cookie.split(';')[0], start.headers['set-cookie'][0].split(';')[0])
    assert.match(cookie, /HttpOnly.*SameSite=Lax/)
    await request(build()).get('/participant/register').set('Cookie', cookie.split(';')[0]).expect(200, /&lt;Teacher&gt;/)
    await agent.post('/logout').send({}).expect(403)
  })

  await t.test('registration validates all fields and a returning participant keeps both sets of picks', async () => {
    await agent.get('/participant/dashboard').expect(303).expect('Location', '/participant/register')
    const token = csrf(await agent.get('/participant/register'))
    const details = { csrf: token, certificate_name: 'Nadia <Teacher>', occupation: 'Teacher', institution: 'Example school', city: 'Depok' }
    const submit = form => agent.post('/participant/register').type('form').send(form)
    await submit({ ...details, city: '  ' }).expect(422)
    await submit({ ...details, institution: 'x'.repeat(181) }).expect(422)
    await submit(details).expect(303)
    await agent.get('/participant').expect(200, /Nadia &lt;Teacher&gt;/)
    await agent.get('/participant/programme').expect(200, /aria-pressed="true" data-plan="2"/)
    await pick(token, 3).expect(200)
    await agent.post('/logout').type('form').send({ csrf: token }).expect(303)
    const guest = planToken(await agent.get('/'))
    await pick(guest, 2).expect(200)
    await pick(guest, 13).expect(200)
    await agent.get(await callback('/auth/google')).expect(303)
    const dashboard = await agent.get('/participant/dashboard').expect(200, /4 keynotes \+ 3 sessions/)
    assert.match(dashboard.text, /progress-count">0 \/ 20/)
    await pick(guest, 13, false).expect(403)
    assert.deepEqual((await pick(csrf(dashboard), 13, false)).body.days, [3, 1, 1, 1])
    for (const page of ['dashboard','programme','watch','daily','share','certificate','announcements']) {
      await agent.get('/participant/' + page).expect(200).expect(/class="portal sA"/)
    }
  })

  await t.test('public snapshots protect draft names, duo partners and session changes', async () => {
    await pool.execute('INSERT INTO published_speakers (speaker_id,display_name,speaker_role,bio) VALUES (4,?,?,?)',
      ['Published partner', 'Teacher', '<script>private()</script>'])
    try {
      await pool.execute('INSERT INTO published_sessions (session_id,title,abstract_text,language_code) VALUES (4,?,?,?)',
        ['Published session', 'Example abstract', 'ID'])
      const details = await request(app).get('/programme/4').expect(200)
      assert.match(details.text, /Published partner/)
      assert.match(details.text, /Speaker to be announced/)
      assert.doesNotMatch(details.text, /Teacher 4|<script>private/)
      assert.match(details.text, /Example abstract/)
      await agent.get('/participant/programme').expect(200, /Published session/)
      await request(app).get('/speakers/4/photo').expect(404)
    } finally {
      await pool.query('DELETE FROM published_speakers WHERE speaker_id=4')
      await pool.query('DELETE FROM published_sessions WHERE session_id=4')
    }
    const home = await request(app).get('/').expect(200)
    assert.doesNotMatch(home.text, /Published partner|Published session|Teacher 3/)
  })

  await t.test('announcement audiences and per-user read receipts', async () => {
    const [result] = await pool.execute('INSERT INTO announcements (audience,title,body) VALUES (?,?,?)',
      ['participants', 'Hello ' + id, 'Test'])
    await pool.execute('INSERT INTO announcements (audience,title,body) VALUES (?,?,?)',
      ['speakers', 'Speaker only ' + id, 'Test'])
    const page = await agent.get('/participant/announcements').expect(200)
    assert.ok(page.text.includes('Hello ' + id))
    assert.ok(!page.text.includes('Speaker only ' + id))
    const action = '/announcements/' + result.insertId + '/read'
    assert.ok(page.text.includes(action))
    await agent.post(action).type('form').send({ csrf: csrf(page) }).expect(303)
    assert.ok(!(await agent.get('/participant/announcements')).text.includes(action))
  })

  await t.test('school speakers can register directly and committee access controls still apply', async () => {
    const speaker = async status => agent.get(await callback('/speaker/auth/google')).expect(status)
    claims.hd = 'example.org'
    await speaker(403)
    claims.hd = 'pribadidepok.sch.id'
    const original = claims
    claims = { ...claims, email:'outside@example.org' }
    await speaker(403)
    claims = original
    await speaker(303)
    const [[entry]] = await pool.execute('SELECT speaker_id FROM speaker_allowlist WHERE email=?',[email])
    assert.ok(entry.speaker_id)
    await agent.get('/speaker/profile').expect(200,/Save profile/)
    await speaker(303)
    assert.equal(await count('speakers'),53)
    await agent.get('/speaker').expect(200, /Welcome, outstanding educators/)
    await agent.get('/participant').expect(200, /Welcome to PDSC 2027, Nadia!/)
    await pool.execute('UPDATE speaker_allowlist SET active=0 WHERE email=?', [email])
    await agent.get('/speaker').expect(200, /Continue with school account/)
    await speaker(403)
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
    await agent.get('/participant').expect(200, /Participant sign-in/)
  })
  await t.test('admin sign-in denies unlisted users and production cookies use HTTPS', async () => {
    claims = { ...claims, sub: randomUUID(), email: 'unlisted@example.org' }
    await agent.get(await callback('/auth/google?portal=admin')).expect(403)
    const secure = createApp({ ...settings, secure: true, trustProxy: 1 }, pool, provider)
    const res = await request(secure).get('/auth/google').set('X-Forwarded-Proto', 'https').expect(302)
    assert.match(res.headers['set-cookie'][0], /^__Host-pdsc=.*Secure/)
  })
})
