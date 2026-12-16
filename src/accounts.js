const { savePick } = require('./programme')
const { transaction } = require('./db')
const { schoolAccount } = require('./google')
const { lockRoster, addRosterSpeaker } = require('./speaker-roster')

async function access(db, id, admins) {
  const [[user]] = await db.execute(
    `SELECT u.id,u.email,u.display_name AS name,u.hosted_domain AS hd,p.version AS pinVersion,
       EXISTS (SELECT 1 FROM user_roles WHERE user_id=u.id AND role='admin') AS isAdmin,
       EXISTS (SELECT 1 FROM user_roles WHERE user_id=u.id AND role='participant') AS isParticipant,
       EXISTS (SELECT 1 FROM user_roles r JOIN speaker_allowlist a ON a.email=u.email
         WHERE r.user_id=u.id AND r.role='speaker' AND a.active=1) AS isSpeaker
     FROM users u LEFT JOIN admin_pins p ON p.user_id=u.id WHERE u.id=?`, [id])
  if (!user) return null
  return { ...user, admin: admins.has(user.email) || Boolean(user.isAdmin),
    speaker: Boolean(user.isSpeaker) && schoolAccount(user), participant: Boolean(user.isParticipant) }
}

async function login(pool, person, portal, admins, picks = []) {
  return transaction(pool, async db => {
    const { sub, email, name, hd } = person
    if (portal === 'speaker') {
      if (!schoolAccount(person)) return null
      await lockRoster(db)
      const [[record]] = await db.execute('SELECT speaker_id,active FROM speaker_allowlist WHERE email=? FOR UPDATE', [email])
      if (record && !record.active) return null
      if (!record?.speaker_id) {
        const speakerId = await addRosterSpeaker(db,name)
        await db.execute(`INSERT INTO speaker_allowlist (email,speaker_id) VALUES (?,?)
          ON DUPLICATE KEY UPDATE speaker_id=?`, [email,speakerId,speakerId])
      }
    }
    await db.execute(
      `INSERT INTO users (google_sub,email,display_name,hosted_domain) VALUES (?,?,?,?)
       ON DUPLICATE KEY UPDATE email=?,display_name=?,hosted_domain=?,last_login_at=CURRENT_TIMESTAMP`,
      [sub, email, name, hd, email, name, hd])
    const [[{ id }]] = await db.execute('SELECT id FROM users WHERE google_sub=?', [sub])
    if (portal !== 'admin') {
      await db.execute('INSERT INTO user_roles (user_id,role) VALUES (?,?) ON DUPLICATE KEY UPDATE user_id=?',
        [id, portal, id])
    }
    const user = await access(db, id, admins)
    if (!user[portal]) return null
    if (user.participant) {
      for (const pick of picks) await savePick(db, id, pick)
    }
    await audit(db, id, 'login.' + portal)
    return user
  })
}

async function audit(db, id, action) {
  await db.execute('INSERT INTO audit_log (user_id,action) VALUES (?,?)', [id, action])
}
module.exports = { access, login, audit }
