const path = require('node:path')
require('dotenv').config({ path: path.resolve(__dirname, '../.env'), quiet: true })

function config(env = process.env) {
  const production = env.NODE_ENV === 'production'
  const port = Number(env.PORT || 3217)
  const base = new URL(env.BASE_URL || 'http://localhost:' + port)
  const trustProxy = Number(env.TRUST_PROXY_HOPS || 0)
  const dailyStart = env.DAILY_CHALLENGE_START || '2026-12-15'
  const startTime = new Date(dailyStart + 'T00:00:00Z')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dailyStart) || !Number.isFinite(+startTime) ||
      startTime.toISOString().slice(0,10) !== dailyStart || dailyStart > '2027-02-04') {
    throw Error('DAILY_CHALLENGE_START must be a date on or before 2027-02-04')
  }
  if (!Number.isInteger(trustProxy) || trustProxy < 0 || trustProxy > 5) throw Error('Invalid TRUST_PROXY_HOPS')
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid PORT')
  if (base.href !== base.origin + '/' || !['http:', 'https:'].includes(base.protocol)) {
    throw Error('BASE_URL must be an origin')
  }
  if (production && base.protocol !== 'https:') throw Error('Production requires HTTPS')
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) throw Error('Set a random SESSION_SECRET of at least 32 characters')
  if (production || env.GOOGLE_CLIENT_ID || env.GOOGLE_CLIENT_SECRET) {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) throw Error('Set both Google OAuth credentials')
  }
  return {
    port, production, trustProxy, uploadDir: env.UPLOAD_DIR, guideDir: env.SPEAKER_GUIDE_DIR, slidesTemplate: env.SLIDES_TEMPLATE_URL, chair: env.CHAIR_NAME, baseUrl: base.origin, secure: base.protocol === 'https:',
    mail: { host:env.MAIL_HOST, port:Number(env.MAIL_PORT||587), user:env.MAIL_USER, password:env.MAIL_PASSWORD, from:env.MAIL_FROM },
    photoStudio: { apiKey: env.OPENAI_API_KEY?.trim() },
    dailyStart, secret: env.SESSION_SECRET, clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET,
    admins: new Set((env.ADMIN_EMAILS || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean))
  }
}

function database(env = process.env) {
  if (!env.DB_NAME || !env.DB_USER) throw Error('Set DB_USER and DB_NAME')
  return {
    host: env.DB_HOST || '127.0.0.1', port: Number(env.DB_PORT || 3306),
    socketPath: env.DB_SOCKET || undefined, user: env.DB_USER, password: env.DB_PASSWORD || '',
    database: env.DB_NAME, charset: 'utf8mb4', timezone: 'Z', connectionLimit: 5,
    queueLimit: 50, connectTimeout: 5000
  }
}
module.exports = { config, database }
