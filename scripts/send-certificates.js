const nodemailer = require('nodemailer')
const { config } = require('../src/config')
const { cli } = require('../src/db')
const { certificateBuffer } = require('../src/certificate-pdf')
const { event,kinds,verifyPath } = require('../src/certificates')

async function sendCertificates(pool,transport,mail) {
  const db=await pool.getConnection()
  try {
    const [[{locked}]]=await db.query("SELECT GET_LOCK(SHA2(CONCAT(DATABASE(),':certificate-mail'),256),0) AS locked")
    if (!locked) return
    const [pending]=await db.query(`SELECT m.id AS mail_id,c.*,u.email FROM certificate_mail m
      JOIN certificates c ON c.id=m.certificate_id JOIN users u ON u.id=c.user_id
      WHERE m.sent_at IS NULL AND m.attempts<5 AND m.retry_at<=UTC_TIMESTAMP() ORDER BY m.id LIMIT 10`)
    for(const item of pending){
      try {
        const pdf=await certificateBuffer(item)
        await transport.sendMail({
          from:mail.from,to:item.email,subject:kinds[item.kind]+' · PDSC 2027',
          text:'Your certificate for the '+event+' is attached. Verify it at '+item.verify_origin+verifyPath(item),
          attachments:[{filename:'PDSC-2027-'+item.kind+'-certificate.pdf',content:pdf,contentType:'application/pdf'}],
          messageId:'<pdsc2027-certificate-mail-'+item.mail_id+'@conference.pribadidepok.sch.id>'
        })
      } catch(error) {
        await db.execute(`UPDATE certificate_mail SET attempts=attempts+1,retry_at=UTC_TIMESTAMP()+INTERVAL 30 MINUTE,
          last_error=? WHERE id=?`,[String(error.code || 'DELIVERY_ERROR').slice(0,96),item.mail_id])
        continue
      }
      await db.execute('UPDATE certificate_mail SET sent_at=UTC_TIMESTAMP(),attempts=attempts+1,last_error=NULL WHERE id=?',[item.mail_id])
    }
  } finally { db.destroy() }
}

if(require.main===module) cli(async pool=>{
  const {mail}=config()
  if(!mail.host||!mail.from) return
  const transport=nodemailer.createTransport({host:mail.host,port:mail.port,secure:mail.port===465,requireTLS:mail.port!==465,
    auth:mail.user?{user:mail.user,pass:mail.password}:undefined,connectionTimeout:8000,greetingTimeout:8000,socketTimeout:12000})
  await sendCertificates(pool,transport,mail)
})
module.exports={sendCertificates}
