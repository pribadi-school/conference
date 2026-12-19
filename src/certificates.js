const { randomBytes } = require('node:crypto')
const { transaction } = require('./db')
const { conferenceSettings } = require('./conference-settings')
const { audit } = require('./accounts')
const { EditError } = require('./speaker-content')

const event = 'Pribadi Depok School Conference 2027'
const eventDates = '1–4 February 2027 · Online'
const kinds = { participant:'Certificate of Participation', speaker:'Certificate of Appreciation' }
const dayNumbers = [1,2,3,4]
const timestamp = new Intl.DateTimeFormat('en-GB',{ day:'numeric', month:'long', year:'numeric', timeZone:'Asia/Jakarta' })
const issuedDate = date => timestamp.format(date)
const verifyPath = certificate => '/verify/' + certificate.verify_code

async function attendanceDays(db, uid = null) {
  const [rows] = await db.execute(`SELECT a.user_id,COALESCE(c.day_id,slot.day_id) AS day,COUNT(*) AS count,
      MAX(COALESCE(c.event_kind='keynote',s.kind='keynote')) AS keynote
    FROM attendance a JOIN sessions s ON s.id=a.session_id
    LEFT JOIN attendance_credits c ON c.user_id=a.user_id AND c.session_id=a.session_id
    LEFT JOIN programme_slots slot ON slot.id=s.slot_id
    WHERE COALESCE(c.day_id,slot.day_id) IS NOT NULL AND (? IS NULL OR a.user_id=?)
    GROUP BY a.user_id,COALESCE(c.day_id,slot.day_id)`,[uid,uid])
  return rows
}

function eligibility(rows) {
  const days = dayNumbers.map(day=>{
    const result = rows.find(row=>row.day===day)
    return { day,count:Number(result?.count || 0),keynote:Boolean(result?.keynote) }
  })
  const total = days.reduce((sum,day)=>sum+day.count,0)
  const completeDays = days.filter(day=>day.count>=5 && day.keynote).length
  return { days,total,completeDays,eligible:completeDays===dayNumbers.length && total>=20 }
}

async function certificateFor(db, uid, kind) {
  const [[item]] = await db.execute('SELECT * FROM certificates WHERE user_id=? AND kind=?',[uid,kind])
  return item || null
}

async function issue(db, settings, uid, kind, name, total = null) {
  const flags = await conferenceSettings(db)
  await db.execute(`INSERT INTO certificates
      (user_id,kind,recipient_name,attended_total,signatory_one,signatory_two,verify_code,verify_origin)
    VALUES (?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE id=id`,
  [uid,kind,name,total,flags.signatory_one,flags.signatory_two,randomBytes(16).toString('hex'),settings.baseUrl])
  // A current read returns the winner even if another request issued this type first.
  const [[certificate]] = await db.execute('SELECT * FROM certificates WHERE user_id=? AND kind=? LOCK IN SHARE MODE',[uid,kind])
  if (!certificate) throw Error('Certificate could not be issued')
  return certificate
}

async function participantCertificate(db,settings,uid) {
  return transaction(db,async conn=>{
    const [[profile]] = await conn.execute(`SELECT p.certificate_name FROM participant_profiles p
      LEFT JOIN removed_participants removed ON removed.user_id=p.user_id
      WHERE p.user_id=? AND removed.user_id IS NULL FOR UPDATE`,[uid])
    if (!profile) return null
    const existing = await certificateFor(conn,uid,'participant')
    if (existing) return existing
    const progress = eligibility(await attendanceDays(conn,uid))
    return progress.eligible ? issue(conn,settings,uid,'participant',profile.certificate_name,progress.total) : null
  })
}

async function speakerCandidates(db,uid = null) {
  const [rows] = await db.execute(`SELECT u.id AS user_id,sp.id AS speaker_id,u.email,
      COALESCE(NULLIF(profile.display_name,''),published.display_name,sp.display_name) AS name,
      EXISTS (SELECT 1 FROM speaker_premieres premiere WHERE premiere.speaker_id=sp.id) AS eligible,
      c.id AS certificate_id,c.issued_at
    FROM speaker_allowlist a JOIN speakers sp ON sp.id=a.speaker_id
    JOIN users u ON u.email=a.email AND u.hosted_domain='pribadidepok.sch.id'
    JOIN user_roles role ON role.user_id=u.id AND role.role='speaker'
    LEFT JOIN speaker_revisions profile ON profile.id=(SELECT MAX(r.id) FROM speaker_revisions r WHERE r.speaker_id=sp.id)
    LEFT JOIN published_speakers published ON published.speaker_id=sp.id
    LEFT JOIN certificates c ON c.user_id=u.id AND c.kind='speaker'
    WHERE a.active=1 AND (? IS NULL OR u.id=?)
      AND NOT EXISTS (SELECT 1 FROM removed_speakers removed WHERE removed.speaker_id=sp.id)
    ORDER BY name,u.id`,[uid,uid])
  return rows
}

async function speakerCertificate(pool,settings,uid) {
  const existing = await certificateFor(pool,uid,'speaker')
  if (existing) return existing
  const [candidate] = await speakerCandidates(pool,uid)
  if (!candidate?.eligible) return null
  return transaction(pool,db=>issue(db,settings,uid,'speaker',candidate.name))
}

async function enqueueCertificate(pool, id, actor) {
  return transaction(pool,async db=>{
    const [[item]] = await db.execute('SELECT id FROM certificates WHERE id=? FOR UPDATE',[id])
    if (!item) throw new EditError('Certificate not found.',404)
    const [[pending]] = await db.execute(`SELECT id FROM certificate_mail WHERE certificate_id=?
      AND ((sent_at IS NULL AND attempts<5) OR requested_at>UTC_TIMESTAMP()-INTERVAL 2 MINUTE) LIMIT 1`,[id])
    if (pending) throw new EditError('A copy is already queued or was just sent. Check the delivery status.',409)
    await db.execute('INSERT INTO certificate_mail(certificate_id,requested_by) VALUES (?,?)',[id,actor])
    await audit(db,actor,'committee.certificate.resend')
  })
}

module.exports = { event,eventDates,kinds,issuedDate,verifyPath,attendanceDays,eligibility,
  certificateFor,issue,participantCertificate,speakerCandidates,speakerCertificate,enqueueCertificate }
