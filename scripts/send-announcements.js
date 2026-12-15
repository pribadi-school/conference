const nodemailer = require('nodemailer')
const { config } = require('../src/config')
const { cli } = require('../src/db')

async function processMail(pool, transport, mail) {
  const db = await pool.getConnection()
  try {
    const [[{ locked }]] = await db.query("SELECT GET_LOCK(SHA2(CONCAT(DATABASE(),':announcement-mail'),256),0) AS locked")
    if (!locked) return
    const [pending] = await db.query(`SELECT m.id,a.title,a.body,u.email FROM announcement_mail m
      JOIN announcements a ON a.id=m.announcement_id JOIN users u ON u.id=m.user_id
      WHERE m.sent_at IS NULL AND m.attempts<5 AND m.retry_at<=UTC_TIMESTAMP() ORDER BY m.id LIMIT 10`)
    for (const item of pending) {
      try {
        await transport.sendMail({ from:mail.from, to:item.email, subject:item.title, text:item.body, messageId:'<pdsc2027-announcement-'+item.id+'@conference.pribadidepok.sch.id>' })
      } catch (error) {
        await db.execute(`UPDATE announcement_mail SET attempts=attempts+1,retry_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 MINUTE),
          last_error=? WHERE id=?`,[String(error.code || 'SMTP_ERROR').slice(0,96),item.id])
        continue
      }
      await db.execute('UPDATE announcement_mail SET sent_at=UTC_TIMESTAMP(),attempts=attempts+1,last_error=NULL WHERE id=?',[item.id])
    }
  } finally { db.destroy() }
}
if (require.main===module) cli(async pool=>{
  const {mail}=config()
  if (!mail.host || !mail.from) return
  const transport=nodemailer.createTransport({ host:mail.host,port:mail.port,secure:mail.port===465,requireTLS:mail.port!==465,
    auth:mail.user ? {user:mail.user,pass:mail.password} : undefined,
    connectionTimeout:8000,greetingTimeout:8000,socketTimeout:12000 })
  await processMail(pool,transport,mail)
})
module.exports={processMail}
