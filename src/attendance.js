const { createHash,timingSafeEqual } = require('node:crypto')
const { transaction } = require('./db')
const { attendanceDays,eligibility,certificateFor,issue } = require('./certificates')

const maxAttempts = 15
const interval = 5*60*1000
function codeHash(code) {
  return createHash('sha256').update(code).digest('hex')
}
function windowOpen(window,now) {
  return Boolean(window && !window.closed_at && window.opens_at<=now && window.closes_at>now)
}

async function redeem(pool,settings,uid,body) {
  const sessionId = typeof body.session === 'string' && /^\d{1,10}$/.test(body.session) ? Number(body.session) : 0
  const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : ''
  const fail = (status,message) => ({status,message})
  return transaction(pool,async db=>{
    const [[profile]] = await db.execute('SELECT certificate_name FROM participant_profiles WHERE user_id=? FOR UPDATE',[uid])
    if (!profile) return fail(403,'Complete registration before confirming attendance.')
    const [[flag]] = await db.execute("SELECT setting_value FROM conference_settings WHERE setting_key='codes_enabled' LOCK IN SHARE MODE")
    if (flag?.setting_value==='0') return fail(403,'Attendance code entry is currently paused.')
    await db.execute(`INSERT INTO attendance_attempts VALUES (?,UTC_TIMESTAMP(),0)
      ON DUPLICATE KEY UPDATE user_id=user_id`,[uid])
    const [[limit]] = await db.execute('SELECT * FROM attendance_attempts WHERE user_id=? FOR UPDATE',[uid])
    const [[{ start }]] = await db.query('SELECT UTC_TIMESTAMP(6) AS start')
    const sameWindow = limit && start-limit.window_started_at<interval
    if (sameWindow && limit.attempts>=maxAttempts) {
      return {...fail(429,'Too many attempts. Please try again in a few minutes.'),
        retry:Math.max(1,Math.ceil((interval-(start-limit.window_started_at))/1000))}
    }
    const since = sameWindow ? limit.window_started_at : start
    const attempts = sameWindow ? limit.attempts+1 : 1
    await db.execute('UPDATE attendance_attempts SET window_started_at=?,attempts=? WHERE user_id=?',[since,attempts,uid])
    if (!sessionId || sessionId>4294967295 || !/^[0-9A-F]{10}$/.test(code)) {
      return fail(422,'Choose a session and enter the 10-character code shown during the broadcast.')
    }
    const [[slot]] = await db.execute(`SELECT s.kind,sl.day_id FROM sessions s
      JOIN programme_slots sl ON sl.id=s.slot_id WHERE s.id=? LOCK IN SHARE MODE`,[sessionId])
    const [[active]] = await db.execute('SELECT * FROM session_codes WHERE session_id=? LOCK IN SHARE MODE',[sessionId])
    const [[{ now }]] = await db.query('SELECT UTC_TIMESTAMP(6) AS now')
    if (!slot || !windowOpen(active,now)) return fail(422,'The code window for this session is not open.')
    if (!timingSafeEqual(Buffer.from(codeHash(code)),Buffer.from(active.code_hash))) {
      return fail(422,'That code does not match this session. Check the code shown on the broadcast.')
    }
    const [[existing]] = await db.execute('SELECT session_id FROM attendance WHERE user_id=? AND session_id=?',[uid,sessionId])
    if (!existing) {
      await db.execute('INSERT INTO attendance (user_id,session_id,confirmed_at) VALUES (?,?,?)',[uid,sessionId,now])
      await db.execute('INSERT INTO attendance_credits VALUES (?,?,?,?)',[uid,sessionId,slot.day_id,slot.kind])
    }
    const progress = eligibility(await attendanceDays(db,uid))
    if (progress.eligible && !await certificateFor(db,uid,'participant')) {
      await issue(db,settings,uid,'participant',profile.certificate_name,progress.total)
    }
    return { status:200,sessionId,already:Boolean(existing),...progress,message:existing ?
      'Attendance was already confirmed for this session.' : 'Attendance confirmed. It now counts toward your certificate.' }
  })
}

module.exports = { redeem,windowOpen,codeHash }
