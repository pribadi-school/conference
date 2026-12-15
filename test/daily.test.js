const test = require('node:test')
const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const request = require('supertest')
const { createApp } = require('../src/app')
const { config, database } = require('../src/config')
const { createPool } = require('../src/db')
const { challenge, dateInWib, streak } = require('../src/daily')
const { createSudoku, solve } = require('../src/sudoku')
const { migrate } = require('../scripts/migrate')
const { seed } = require('../scripts/seed')
const { setPin } = require('../scripts/set-admin-pin')

test('all conference Sudoku boards have a unique solution and valid rows, columns and boxes', () => {
  const puzzles = new Set()
  for (let day=Date.UTC(2026,11,15); day<=Date.UTC(2027,1,4); day+=86400000) {
    const seed = Number(new Date(day).toISOString().slice(0,10).replaceAll('-',''))
    const puzzle = createSudoku(seed)
    assert.match(puzzle,/^[0-6]{36}$/)
    assert.ok(puzzle.includes('0'))
    assert.equal(createSudoku(seed),puzzle)
    const { count,solution } = solve(puzzle,2)
    assert.equal(count,1)
    for (let i=0;i<6;i++) {
      const boxRow=Math.floor(i/2)*2
      const boxCol=i%2*3
      const row=solution.slice(i*6,i*6+6)
      const column=Array.from({length:6},(_,j)=>solution[j*6+i]).join('')
      const box=solution.slice(boxRow*6+boxCol,boxRow*6+boxCol+3)+solution.slice((boxRow+1)*6+boxCol,(boxRow+1)*6+boxCol+3)
      for(const group of [row,column,box]) assert.equal([...group].sort().join(''),'123456')
    }
    puzzles.add(puzzle)
  }
  assert.equal(puzzles.size,52)
})

test('streak spans calendar boundaries and breaks after a missed day', () => {
  const days=new Set(['2026-12-31','2027-01-01'])
  assert.equal(streak(days,'2027-01-01'),2)
  assert.equal(streak(days,'2027-01-02'),2)
  assert.equal(streak(days,'2027-01-03'),0)
  assert.throws(()=>config({DAILY_CHALLENGE_START:'2027-02-31'}),/DAILY_CHALLENGE_START/)
})

test('shared Daily Challenge and quiz editing against MySQL',{skip:!process.env.TEST_DAILY_DB_NAME},async t=>{
  const dbName=process.env.TEST_DAILY_DB_NAME
  assert.match(dbName,/_test$/)
  const pool=createPool(database({...process.env,DB_NAME:dbName}))
  const date='2027-02-03'
  const atWibMidnight=Date.parse('2027-02-02T17:00:00Z')/1000
  pool.on('connection',db=>db.query('SET timestamp=?',[atWibMidnight]))
  t.after(()=>pool.end())
  await migrate(pool)
  await seed(pool)
  const [[{count}]]=await pool.query('SELECT COUNT(*) AS count FROM quiz_questions')
  assert.equal(count,40)

  const clock=await pool.getConnection()
  try {
    await clock.query('SET timestamp=?',[atWibMidnight-1])
    assert.equal(await dateInWib(clock),'2027-02-02')
    await clock.query('SET timestamp=?',[atWibMidnight])
    assert.equal(await dateInWib(clock),date)
  } finally { clock.release() }

  const school='dual-'+randomUUID()+'@pribadidepok.sch.id'
  const committee='quiz-'+randomUUID()+'@example.org'
  const guest='visitor-'+randomUUID()+'@example.org'
  const settings=config({SESSION_SECRET:randomUUID(),GOOGLE_CLIENT_ID:'test',GOOGLE_CLIENT_SECRET:'test',ADMIN_EMAILS:committee})
  await pool.execute('INSERT INTO speaker_allowlist (email,speaker_id) VALUES (?,4)',[school])
  const identities=new Map()
  const app=createApp(settings,pool,{
    async start(path,portal) {
      const state=randomUUID()
      return {flow:{state,started:Date.now(),portal},url:path+'?state='+state}
    },
    async finish(url) {
      const email=identities.get(url.searchParams.get('state'))
      return {sub:email,email,name:'Example Teacher',email_verified:true,hd:email===school?'pribadidepok.sch.id':null}
    }
  })
  const member=request.agent(app)
  const visitor=request.agent(app)
  const admin=request.agent(app)
  const token=res=>res.text.match(/name="csrf(?:-token)?" (?:value|content)="([a-f0-9]+)"/)?.[1]
  async function signIn(agent,start,email) {
    const initial=await agent.get(start).expect(302)
    const url=new URL(initial.headers.location)
    identities.set(url.searchParams.get('state'),email)
    await agent.get(url.pathname+url.search).expect(303)
  }
  for(const [agent,email] of [[member,school],[visitor,guest]]) {
    await signIn(agent,'/auth/google',email)
    await agent.post('/participant/register').type('form').send({
      csrf:token(await agent.get('/participant/register')),certificate_name:'Test Teacher',institution:'Test school',occupation:'Teacher',city:'Depok'
    }).expect(303)
  }
  await signIn(member,'/speaker/auth/google',school)
  await signIn(admin,'/auth/google?portal=admin',committee)
  await admin.get('/admin/quiz').expect(303).expect('Location','/admin/pin')
  await setPin(pool,committee,settings.admins,async()=> '463921')
  await admin.post('/admin/pin').type('form').send({csrf:token(await admin.get('/admin/pin')),pin:'463921'}).expect(303)
  const adminToken=token(await admin.get('/admin/quiz').expect(200,/Quiz bank/))
  const [[{id:uid}]]=await pool.execute('SELECT id FROM users WHERE email=?',[school])
  const current=await challenge(pool,date)
  assert.notEqual(current.questions[0].id,current.questions[1].id)
  const csrf=token(await member.get('/speaker/daily').expect(200,/Check my grid/))
  const visitorPage=await visitor.get('/participant/daily?game=quiz').expect(200)
  const visitorToken=token(visitorPage)
  const post=(action,body={})=>member.post('/daily/'+action).type('form').send({csrf,date,portal:'speaker',...body})
  for(const q of current.questions) {
    assert.ok(visitorPage.text.includes(q.prompt))
    assert.ok(!visitorPage.text.includes(q.explanation))
  }

  await t.test('shared stamps stay unique and stale submissions do not count',async()=>{
    await visitor.post('/daily/check-in').type('form').send({csrf:visitorToken,date,portal:'speaker'}).expect(403)
    await post('check-in',{date:'2027-02-02'}).expect(303)
    await member.get('/speaker/daily').expect(200,/That daily challenge is closed/)
    await Promise.all([
      post('check-in').expect(303),
      post('check-in',{portal:'participant'}).expect(303)
    ])
    await post('sudoku',{cell:Array(36).fill('1')}).expect(303)
    await member.get('/speaker/daily').expect(200,/Still looking/)
    await post('sudoku',{cell:[...solve(current.puzzle).solution]}).expect(303)
    await member.get('/participant/daily').expect(200,/Sudoku solved/)
    const [stamps]=await pool.execute('SELECT kind FROM daily_stamps WHERE user_id=? ORDER BY kind',[uid])
    assert.deepEqual(stamps.map(s=>s.kind),['check-in','sudoku'])
  })

  await t.test('first quiz answer is immutable and a stamp requires two correct answers',async()=>{
    await post('quiz',{position:'0',choice:String(current.questions[0].correct)}).expect(303)
    await post('quiz',{position:'0',choice:String((current.questions[0].correct+1)%4)}).expect(303)
    await member.get('/speaker/daily?game=quiz').expect(200,/Your first answer is already saved/)
    await Promise.all([post('quiz',{position:'1',choice:String(current.questions[1].correct)}).expect(303),
      post('quiz',{position:'1',choice:String(current.questions[1].correct),portal:'participant'}).expect(303)])
    const [[{count}]]=await pool.execute('SELECT COUNT(*) AS count FROM daily_stamps WHERE user_id=? AND kind="quiz"',[uid])
    assert.equal(count,1)
    const [answers]=await pool.execute('SELECT position,choice FROM daily_quiz_answers WHERE user_id=? ORDER BY position',[uid])
    assert.deepEqual(answers.map(row=>row.choice),current.questions.map(q=>q.correct))
    for(const [i,q] of current.questions.entries()) {
      await visitor.post('/daily/quiz').type('form').send({csrf:visitorToken,date,portal:'participant',
        position:String(i),choice:String((q.correct+1)%4)}).expect(303)
    }
    await visitor.get('/participant/daily?game=quiz').expect(200,/Incorrect/)
    assert.equal((await pool.query('SELECT COUNT(*) AS count FROM daily_stamps WHERE kind="quiz"'))[0][0].count,1)
  })

  await t.test('bank edits leave today intact and take effect on later days',async()=>{
    const payload={csrf:adminToken,prompt:'Updated quiz prompt',option0:'A',option1:'B',option2:'C',option3:'D',
      correct:'0',explanation:'Updated explanation.',revision:'1',active:'1'}
    await visitor.post('/admin/quiz/'+current.questions[0].id).type('form').send({...payload,csrf:visitorToken}).expect(403)
    await admin.post('/admin/quiz/'+current.questions[0].id).type('form').send(payload).expect(303)
    await admin.post('/admin/quiz/'+current.questions[0].id).type('form').send(payload).expect(409)
    assert.deepEqual(await challenge(pool,date),current)
    await pool.execute('UPDATE quiz_questions SET active=0 WHERE id NOT IN (?,?)',current.questions.map(q=>q.id))
    await admin.post('/admin/quiz/'+current.questions[1].id).type('form').send({...payload,active:'0'}).expect(422)
    const next=await challenge(pool,'2027-02-04')
    assert.notEqual(next.puzzle,current.puzzle)
    assert.ok(next.questions.some(q=>q.prompt===payload.prompt))
  })

  await t.test('after the conference, the closing streak and history remain visible',async()=>{
    const endPool=createPool(database({...process.env,DB_NAME:dbName}))
    endPool.on('connection',db=>db.query('SET timestamp=?',[Date.parse('2027-02-06T00:00:00Z')/1000]))
    try {
      const { dailyView }=require('../src/daily')
      const daily=await dailyView(endPool,settings,uid)
      assert.equal(daily.open,false)
      assert.equal(daily.ended,true)
      assert.equal(daily.total,3)
      assert.equal(daily.streak,1)
      assert.equal(daily.history.at(-1).day,'2027-02-04')
    } finally { await endPool.end() }
  })
})
