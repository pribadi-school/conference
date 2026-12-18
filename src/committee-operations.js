const { randomBytes, createHash, createCipheriv, createDecipheriv } = require('node:crypto')
const { codeHash } = require('./attendance')
const { EditError, webLink } = require('./speaker-content')
const { library } = require('./speaker-copy')

function text(body,key,max) {
  const value = typeof body[key] === 'string' ? body[key].trim() : ''
  if (value.length > max) throw new EditError('Shorten the highlighted information and try again.')
  return value
}

function integer(value) {
  if (!/^\d+$/.test(value || '') || !Number.isSafeInteger(Number(value)) || Number(value) < 1 || Number(value) > 4294967295) {
    throw new EditError('Choose a valid record.',400)
  }
  return Number(value)
}

function wib(value) {
  if (!value) return null
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) throw new EditError('Enter a valid date and time in WIB.')
  const instant = new Date(value + ':00+07:00')
  if (!Number.isFinite(+instant) || new Date(+instant+7*3600000).toISOString().slice(0,16) !== value) {
    throw new EditError('Enter a valid date and time in WIB.')
  }
  return instant
}
function localInput(value) {
  return value ? new Date(+value+7*3600000).toISOString().slice(0,16) : ''
}

function youtubeId(value) {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.port || url.username || url.password) return null
    const parts = url.pathname.split('/').filter(Boolean)
    if (url.hostname === 'youtu.be' && parts.length === 1) return validId(parts[0])
    if (!['youtube.com','www.youtube.com','m.youtube.com'].includes(url.hostname)) return null
    return validId(url.pathname === '/watch' ? url.searchParams.get('v') : parts.length === 2 && ['live','embed'].includes(parts[0]) ? parts[1] : '')
  } catch { return null }
}
const validId = value => /^[A-Za-z0-9_-]{11}$/.test(value || '') ? value : null

async function lockedSession(db,id) {
  const [[row]] = await db.execute(`SELECT s.id,s.slot_id,s.kind,sl.day_id,sl.starts_wib
    FROM sessions s LEFT JOIN programme_slots sl ON s.slot_id=sl.id WHERE s.id=? FOR UPDATE`,[id])
  if (!row) throw new EditError('Session not found.',404)
  return row
}

async function programmeEdit(db,id,body) {
  await lockedSession(db,id)
  const title = text(body,'title',255)
  const ids = [...new Set([body.primary,body.secondary].filter(Boolean).map(integer))]
  if (!body.primary || !ids.length) throw new EditError('Choose at least one speaker.')
  if (body.primary && body.primary === body.secondary) throw new EditError('Choose a different partner.')
  const [people] = await db.execute('SELECT id FROM speakers WHERE id IN (' + ids.map(()=>'?').join(',') + ') ORDER BY id FOR UPDATE',ids)
  if (people.length !== ids.length) throw new EditError('Choose speakers from the roster.')
  const [removed] = await db.execute('SELECT speaker_id FROM removed_speakers WHERE speaker_id IN (' + ids.map(()=>'?').join(',') + ')',ids)
  if (removed.length) throw new EditError('Choose speakers from the active roster.')
  await db.execute('UPDATE sessions SET title=? WHERE id=?',[title || null,id])
  await db.execute('DELETE FROM session_speakers WHERE session_id=?',[id])
  for (const [index,person] of ids.entries()) await db.execute('INSERT INTO session_speakers VALUES (?,?,?)',[id,person,index+1])
  const [[revision]] = await db.execute('SELECT id FROM session_revisions WHERE session_id=? LIMIT 1 FOR UPDATE',[id])
  if (!revision) await db.execute('UPDATE session_revisions SET session_id=?,topic_speaker_id=NULL WHERE topic_speaker_id=?',[id,ids[0]])
}

async function moveSession(db,id,day,body) {
  const [[locked]] = await db.execute('SELECT id FROM conference_days WHERE id=? FOR UPDATE',[day])
  if (!locked) throw new EditError('Conference day not found.',404)
  const [ordered] = await db.execute(`SELECT s.id,s.slot_id FROM programme_slots slot JOIN sessions s ON s.slot_id=slot.id
    WHERE slot.day_id=? AND s.kind='session' ORDER BY slot.starts_wib FOR UPDATE`,[day])
  const i = ordered.findIndex(row => row.id===id)
  const direction = { earlier:-1,later:1 }[body.direction]
  const current = ordered[i]
  if (!current || !direction || String(current.slot_id) !== body.slot) throw new EditError('The programme changed. Reload and try again.',409)
  const adjacent = ordered[i+direction]
  if (!adjacent) throw new EditError('This session is already at the end of the list.')
  await db.execute('UPDATE sessions SET slot_id=NULL WHERE id=?',[id])
  await db.execute('UPDATE sessions SET slot_id=? WHERE id=?',[current.slot_id,adjacent.id])
  await db.execute('UPDATE sessions SET slot_id=? WHERE id=?',[adjacent.slot_id,id])
}

async function productionEdit(db,id,body) {
  await lockedSession(db,id)
  const rehearsal = wib(body.rehearsal)
  const recording = wib(body.recording)
  if (!['planned','recorded','edited','aired'].includes(body.stage)) throw new EditError('Choose a recording status.')
  const [[row]] = await db.execute('SELECT * FROM production_status WHERE session_id=? FOR UPDATE',[id])
  const stage = ['planned','recorded','edited','aired'].indexOf(body.stage)
  const now = new Date()
  const values = [rehearsal,body.rehearsed === '1' ? row?.rehearsed_at || now : null,recording,
    stage>0 ? row?.recorded_at || now : null, stage>1 ? row?.edited_at || now : null,stage>2 ? row?.aired_at || now : null]
  await db.execute(`INSERT INTO production_status (session_id,rehearsal_at,rehearsed_at,recording_at,recorded_at,edited_at,aired_at)
    VALUES (?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE rehearsal_at=?,rehearsed_at=?,recording_at=?,recorded_at=?,edited_at=?,aired_at=?`,
  [id,...values,...values])
  if (stage===3) await db.execute(`INSERT INTO speaker_premieres (speaker_id,session_id,aired_at)
    SELECT speaker_id,session_id,? FROM session_speakers WHERE session_id=?
    ON DUPLICATE KEY UPDATE speaker_premieres.aired_at=speaker_premieres.aired_at`,[values[5],id])
}

const key = secret => createHash('sha256').update('PDSC attendance code storage\0'+secret).digest()
function lockCode(secret,code) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm',key(secret),iv)
  const ciphertext = Buffer.concat([cipher.update(code,'utf8'),cipher.final()])
  return Buffer.concat([iv,cipher.getAuthTag(),ciphertext]).toString('base64url')
}
function decryptCode(secret,box) {
  try {
    const buffer = Buffer.from(box,'base64url')
    const decipher = createDecipheriv('aes-256-gcm',key(secret),buffer.subarray(0,12))
    decipher.setAuthTag(buffer.subarray(12,28))
    return Buffer.concat([decipher.update(buffer.subarray(28)),decipher.final()]).toString('utf8')
  } catch { return null }
}

async function configureCode(db,id,body,secret) {
  await lockedSession(db,id)
  if (body.intent === 'close') {
    await db.execute('UPDATE session_codes SET closed_at=COALESCE(closed_at,UTC_TIMESTAMP()) WHERE session_id=?',[id])
    return
  }
  if (body.intent !== 'generate') throw new EditError('Choose a code action.')
  const opens = wib(body.opens)
  const closes = wib(body.closes)
  if (!opens || !closes || closes<=opens || closes<=new Date()) throw new EditError('Enter an opening time and a later closing time in WIB.')
  const code = randomBytes(5).toString('hex').toUpperCase()
  const values = [codeHash(code),lockCode(secret,code),opens,closes]
  await db.execute(`INSERT INTO session_codes (session_id,code_hash,secret_box,opens_at,closes_at)
    VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE code_hash=?,secret_box=?,opens_at=?,closes_at=?,closed_at=NULL`,[id,...values,...values])
}

async function rosterInvite(db,id,body) {
  const [[speaker]] = await db.execute('SELECT id FROM speakers WHERE id=? FOR UPDATE',[id])
  if (!speaker) throw new EditError('Speaker not found.',404)
  const email = text(body,'email',254).toLowerCase()
  const [[old]] = await db.execute('SELECT email FROM speaker_allowlist WHERE speaker_id=? FOR UPDATE',[id])
  if (!email && old) {
    await db.execute('UPDATE speaker_allowlist SET active=0,speaker_id=NULL WHERE email=?',[old.email])
    return
  }
  if (!/^[\w.+-]+@pribadidepok\.sch\.id$/.test(email)) throw new EditError('Enter a school Google email.')
  const [[existing]] = await db.execute('SELECT speaker_id FROM speaker_allowlist WHERE email=? FOR UPDATE',[email])
  if (existing?.speaker_id && existing.speaker_id!==id) throw new EditError('This email is already linked to another speaker.',409)
  if (old && old.email!==email) await db.execute('UPDATE speaker_allowlist SET active=0,speaker_id=NULL WHERE email=?',[old.email])
  const active = body.active==='1' ? 1 : 0
  await db.execute(`INSERT INTO speaker_allowlist(email,speaker_id,active) VALUES (?,?,?)
    ON DUPLICATE KEY UPDATE speaker_id=?,active=?`,[email,id,active,id,active])
}

async function announcement(db,body,mailEnabled) {
  const title = text(body,'title',200)
  const message = text(body,'message',6000)
  if (!title || !message || !['all','participants','speakers'].includes(body.audience)) {
    throw new EditError('Select an audience and enter a title and message.')
  }
  if (body.mail === '1' && !mailEnabled) throw new EditError('Email is unavailable until SMTP is configured.')
  const [result] = await db.execute('INSERT INTO announcements(audience,title,body,pinned) VALUES (?,?,?,?)',
    [body.audience,title,message,body.pinned==='1'])
  if (body.mail === '1') {
    const eligible = []
    if (body.audience !== 'speakers') eligible.push(`EXISTS (SELECT 1 FROM participant_profiles p
      LEFT JOIN removed_participants removed ON removed.user_id=p.user_id WHERE p.user_id=u.id AND removed.user_id IS NULL)`)
    if (body.audience !== 'participants') eligible.push(`EXISTS (SELECT 1 FROM speaker_allowlist al
      LEFT JOIN removed_speakers removed ON removed.speaker_id=al.speaker_id
      WHERE al.email=u.email AND al.active=1 AND removed.speaker_id IS NULL AND u.hosted_domain='pribadidepok.sch.id')`)
    await db.execute(`INSERT INTO announcement_mail (announcement_id,user_id)
      SELECT ?,MIN(u.id) FROM users u WHERE (${eligible.join(' OR ')}) GROUP BY u.email`,[result.insertId])
  }
}

async function resourceEdit(db,body) {
  const index = Number(body.theme)
  if (!/^\d+$/.test(body.theme || '') || !library[index]) throw new EditError('Choose a resource theme.')
  const [, ,defaults, fallback] = library[index]
  await db.execute('INSERT INTO resource_overrides VALUES (?,?,?) ON DUPLICATE KEY UPDATE theme_id=?',
    [index,fallback,JSON.stringify(defaults),index])
  const [[{ description,references_json:refs }]] = await db.execute(
    'SELECT description,references_json FROM resource_overrides WHERE theme_id=? FOR UPDATE',[index])
  if (body.version !== resourceVersion(refs,description)) throw new EditError('This theme changed. Reload and try again.',409)
  let updated = description
  if (body.intent==='add') {
    const title = text(body,'title',255)
    const url = text(body,'url',2048)
    const type = text(body,'type',40)
    if (!title || !type || (url && !webLink(url)) || refs.length>=80) throw new EditError('Enter a title, type and a valid optional link.')
    refs.push([title,url,type])
  } else if (body.intent==='description') {
    updated = text(body,'description',1200)
  } else if (body.intent==='remove') {
    if (!/^\d+$/.test(body.reference || '') || !refs[Number(body.reference)]) throw new EditError('Reference not found.',404)
    refs.splice(Number(body.reference),1)
  } else throw new EditError('Choose an action.')
  const encoded = JSON.stringify(refs)
  await db.execute(`INSERT INTO resource_overrides VALUES (?,?,?)
    ON DUPLICATE KEY UPDATE description=?,references_json=?`,[index,updated,encoded,updated,encoded])
}

const resourceVersion = (refs,description) => createHash('sha256').update(JSON.stringify([refs,description])).digest('hex')

module.exports = { text, integer, wib, localInput, youtubeId, validId, programmeEdit, moveSession, productionEdit,
  configureCode, decryptCode, rosterInvite, announcement, resourceEdit, resourceVersion }
