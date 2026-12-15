const { transaction }=require('./db')
const { createSudoku,solve,generator,shuffled }=require('./sudoku')
const { EditError }=require('./speaker-content')

const end='2027-02-04'
const defaultStart='2026-12-15'
const dayMs=86400000
const seedFor=date=>Number(date.replaceAll('-',''))
const before=(date,days)=>new Date(Date.parse(date+'T00:00:00Z')-days*dayMs).toISOString().slice(0,10)
const open=(date,settings)=>date>=(settings.dailyStart||defaultStart) && date<=end

async function dateInWib(db) {
  const [[row]]=await db.query("SELECT DATE_FORMAT(UTC_TIMESTAMP(6)+INTERVAL 7 HOUR,'%Y-%m-%d') AS day")
  return row.day
}

const challengeQuery='SELECT puzzle, CAST(questions AS CHAR CHARACTER SET utf8mb4) AS questions FROM daily_challenges WHERE challenge_date=?'

async function challenge(pool,date) {
  const [[existing]]=await pool.execute(challengeQuery,[date])
  if (existing) return { ...existing, questions:JSON.parse(existing.questions) }
  return transaction(pool,async db=>{
    await db.query('SELECT id FROM quiz_bank_lock WHERE id=1 FOR UPDATE')
    return freezeChallenge(db,date)
  })
}

async function freezeChallenge(db,date) {
  const [[current]]=await db.execute(challengeQuery+' FOR UPDATE',[date])
  if (current) return { ...current, questions:JSON.parse(current.questions) }
  const [bank]=await db.query('SELECT id,prompt,options,correct_index,explanation FROM quiz_questions WHERE active=1 ORDER BY id')
  if(bank.length<2) throw Error('The daily quiz requires two active questions')
  const seed=seedFor(date)
  const random=generator(seed*3+1)
  const questions=shuffled(bank,random).slice(0,2).map(row=>{
    const order=shuffled([0,1,2,3],random)
    const options=Array.isArray(row.options)?row.options:JSON.parse(row.options)
    return { id:row.id,prompt:row.prompt,options:order.map(index=>options[index]),
      correct:order.indexOf(row.correct_index),explanation:row.explanation }
  })
  const puzzle=createSudoku(seed)
  await db.execute('INSERT INTO daily_challenges (challenge_date,puzzle,questions) VALUES (?,?,?)',[date,puzzle,JSON.stringify(questions)])
  return { puzzle,questions }
}

function streak(checked,date) {
  let start=checked.has(date)?0:1
  const initial=start
  while (checked.has(before(date,start))) start++
  return start-initial
}

async function dailyView(pool,settings,uid,flash) {
  const date=await dateInWib(pool)
  // At the end of the event, retain the final history and the streak on the closing day.
  const through=date>end?end:date
  const [earned]=await pool.execute("SELECT DATE_FORMAT(challenge_date,'%Y-%m-%d') AS day,kind FROM daily_stamps WHERE user_id=? ORDER BY challenge_date DESC",[uid])
  const checked=new Set(earned.filter(item=>item.kind==='check-in').map(item=>item.day))
  const marks=new Map()
  for (const row of earned) marks.set(row.day,(marks.get(row.day)||0)+1)
  const history=Array.from({length:14},(_,i)=>{
    const day=before(through,13-i)
    return { day, label:Number(day.slice(-2)), weekday:'SMTWTFS'[new Date(day+'T00:00:00Z').getUTCDay()], count:marks.get(day)||0 }
  })
  const result={date,history,streak:streak(checked,through),total:earned.length,checked:checked.has(date),
    open:open(date,settings), ended:date>end, flash:flash?.date===date ? flash : null}
  if(!result.open) return result
  const set=await challenge(pool,date)
  const [answers]=await pool.execute('SELECT position,choice,correct FROM daily_quiz_answers WHERE user_id=? AND challenge_date=?',[uid,date])
  const solved=earned.some(item=>item.kind==='sudoku' && item.day===date)
  const grid=solved ? solve(set.puzzle).solution : result.flash?.grid || set.puzzle
  return {...result,solved,grid,puzzle:set.puzzle,quiz:set.questions.map((question,index)=>{
    const answer=answers.find(item=>item.position===index)
    return {prompt:question.prompt,options:question.options,answer,
      ...(answer ? {correct:question.correct,explanation:question.explanation} : {})}
  })}
}

async function stamp(db,uid,date,kind) {
  await db.execute('INSERT INTO daily_stamps (user_id,challenge_date,kind) VALUES (?,?,?) ON DUPLICATE KEY UPDATE user_id=user_id',[uid,date,kind])
}

async function dailyAction(pool,settings,uid,action,body) {
  const date=await dateInWib(pool)
  if (body.date!==date || !open(date,settings)) {
    return {date,message:'That daily challenge is closed. Refresh to see today’s challenge.', status:409}
  }
  const set=await challenge(pool,date)
  return transaction(pool,async db=>{
    // Serialize writes for the account across the speaker and participant portals.
    await db.execute('SELECT id FROM users WHERE id=? FOR UPDATE',[uid])
    const currentDate=await dateInWib(db)
    if (date!==currentDate) return {date:currentDate,message:'A new challenge has opened. Refresh to play it.',status:409}
    if (action==='check-in') {
      await stamp(db,uid,date,'check-in')
      return {date,message:'Checked in today. Your stamp is saved.',status:200}
    }
    if (action==='sudoku') {
      const entries=Array.isArray(body.cell)?body.cell:[]
      if(entries.length!==36 || entries.some(value=>typeof value!=='string' || !/^[1-6]?$/.test(value))) {
        return {date,message:'Fill the grid with numbers from 1 to 6.',status:422}
      }
      const grid=entries.map((value,index)=>set.puzzle[index]!=='0'?set.puzzle[index]:value||'0').join('')
      if(grid.includes('0')) return {date,grid,message:'Fill all 36 squares before checking your grid.',status:422}
      if(grid!==solve(set.puzzle).solution) return {date,grid,message:'Still looking. Check that each row, column and box contains 1–6.',status:422}
      await stamp(db,uid,date,'sudoku')
      return {date,message:'Sudoku solved. Your bonus stamp is saved.',status:200}
    }
    if (action==='quiz') {
      const position=typeof body.position==='string' && /^[01]$/.test(body.position)?Number(body.position):null
      const choice=typeof body.choice==='string' && /^[0-3]$/.test(body.choice)?Number(body.choice):null
      if(position===null || choice===null) return {date,message:'Choose a quiz answer.',status:422}
      const [[previous]]=await db.execute('SELECT choice FROM daily_quiz_answers WHERE user_id=? AND challenge_date=? AND position=?',[uid,date,position])
      if (previous) return {date,message:'Your first answer is already saved.',status:200}
      await db.execute(`INSERT INTO daily_quiz_answers (user_id,challenge_date,position,choice,correct)
        VALUES (?,?,?,?,?)`,[uid,date,position,choice,choice===set.questions[position].correct])
      const [[{ correct }]]=await db.execute('SELECT COUNT(*) AS correct FROM daily_quiz_answers WHERE user_id=? AND challenge_date=? AND correct=1',[uid,date])
      if(correct===2) await stamp(db,uid,date,'quiz')
      return {date,message:correct===2 ?
        'Both answers are correct. Your bonus stamp is saved.':'Answer saved.',status:200}
    }
    return {date,message:'Challenge action not found.',status:404}
  })
}

async function saveQuestion(pool,settings,actor,id,body) {
  const prompt=clean(body.prompt,350)
  const explanation=clean(body.explanation,1000)
  const options=Array.from({length:4},(_,i)=>clean(body['option'+i],200))
  if (!prompt || !explanation || options.some(x=>!x) || new Set(options.map(x=>x.toLowerCase())).size!==4 ||
      typeof body.correct!=='string' || !/^[0-3]$/.test(body.correct)) {
    throw new EditError('Add a question, four distinct choices, one correct answer and an explanation.')
  }
  return transaction(pool,async db=>{
    await db.query('SELECT id FROM quiz_bank_lock WHERE id=1 FOR UPDATE')
    const date=await dateInWib(db)
    if(open(date,settings)) await freezeChallenge(db,date)
    const active=body.active==='1'?1:0
    const values=[prompt,JSON.stringify(options),Number(body.correct),explanation,active]
    if (id) {
      const [[row]]=await db.execute('SELECT revision FROM quiz_questions WHERE id=? FOR UPDATE',[id])
      if(!row) throw new EditError('Question not found.',404)
      if(String(row.revision)!==body.revision) throw new EditError('This question changed. Open it again before saving.',409)
      await db.execute(`UPDATE quiz_questions SET prompt=?,options=?,correct_index=?,explanation=?,active=?,revision=revision+1
        WHERE id=?`,[...values,id])
    } else {
      await db.execute('INSERT INTO quiz_questions (prompt,options,correct_index,explanation,active) VALUES (?,?,?,?,?)',values)
    }
    const [[{count}]]=await db.query('SELECT COUNT(*) AS count FROM quiz_questions WHERE active=1')
    if(count<2) throw new EditError('Keep at least two active questions in the quiz bank.')
    await db.execute("INSERT INTO audit_log(user_id,action) VALUES (?,'committee.quiz.save')",[actor])
  })
}

function clean(value,max){
  if(typeof value!=='string') return ''
  const text=value.trim()
  if(text.length>max) throw new EditError('Shorten the text and try again.')
  return text
}

module.exports={ dailyView,dailyAction,dateInWib,challenge,streak,saveQuestion }
