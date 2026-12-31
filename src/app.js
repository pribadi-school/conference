const path = require('node:path')
const crypto = require('node:crypto')
const fs = require('node:fs')
const { promisify } = require('node:util')
const express = require('express')
const session = require('express-session')
const MySQLStore = require('express-mysql-session')(session)
const { rateLimit } = require('express-rate-limit')
const helmet = require('helmet')
const bcrypt = require('bcryptjs')
const { googleProvider, identity } = require('./google')
const { publicVerification } = require('./certificate-routes')
const { committeeRoutes } = require('./committee')
const { speakerRoutes } = require('./speakers')
const { participantRoutes } = require('./participants')
const { dailyRoutes } = require('./daily-routes')
const { access, login, audit } = require('./accounts')

const destinations = { participant: '/participant', speaker: '/speaker', admin: '/admin' }

function sessionOp(req, method) {
  return promisify(req.session[method]).call(req.session)
}
function problem(res, status, message) {
  return res.status(status).render('page', { screen: 'error', message })
}
function limit(max) {
  return rateLimit({
    windowMs: 15 * 60 * 1000, limit: max, standardHeaders: 'draft-7', legacyHeaders: false,
    handler: (req, res) => problem(res, 429, 'Too many attempts. Please try again in 15 minutes.')
  })
}

// The <style> that public/piko/piko.js adds to the dashboards (checked by test/piko.test.js).
const pikoStyleHash = "'sha256-3VBj3ZrP7lNvozqEd7FrGdO8pOYy+HnrTqH5g18QZWs='"

function createApp(settings, pool, google = googleProvider(settings)) {
  const app = express()
  const assetDir = path.join(__dirname, '../public')
  const versions = new Map()
  app.locals.asset = name => {
    if (!settings.production) return '/assets/' + name
    if (!versions.has(name)) {
      const content = fs.readFileSync(path.join(assetDir,name))
      versions.set(name,crypto.createHash('sha256').update(content).digest('hex').slice(0,16))
    }
    return '/assets/' + name + '?v=' + versions.get(name)
  }
  app.set('views', path.join(__dirname, '../views'))
  app.set('view engine', 'ejs')
  app.set('trust proxy', settings.trustProxy)
  app.disable('x-powered-by')
  app.use(helmet({
    contentSecurityPolicy: { directives: {
      'default-src': ["'self'"], 'style-src': ["'self'", pikoStyleHash], 'form-action': ["'self'"],
      'frame-src': ["'self'", "https://www.youtube-nocookie.com"],
      'img-src': ["'self'", 'data:', 'blob:'],
      'frame-ancestors': ["'none'"], 'upgrade-insecure-requests': settings.secure ? [] : null
    } },
    strictTransportSecurity: settings.secure
  }))
  app.use('/assets', express.static(assetDir, { maxAge: settings.production ? '1d' : 0, index: false }))
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store')
    res.locals = { ...res.locals, user: null, csrf: '', enabled: Boolean(settings.clientId) }
    next()
  })
  app.get('/healthz', async (req, res) => {
    try {
      await pool.query('SELECT session_id FROM web_sessions LIMIT 0')
      await pool.query('SELECT verify_code FROM certificates LIMIT 0')
      await pool.query('SELECT challenge_date FROM daily_challenges LIMIT 0')
      res.json({ status: 'ok' })
    } catch { res.status(503).json({ status: 'unavailable' }) }
  })

  const loginLimit = limit(30)
  const pinLimit = limit(5)
  const cookieName = settings.secure ? '__Host-pdsc' : 'pdsc'
  const basicForm = express.urlencoded({ extended: false, limit: '8kb' })
  const sessionForm = express.urlencoded({ extended: false, limit: '230kb', parameterLimit: 16 })
  app.use((req, res, next) => (
    req.method === 'POST' && /^\/speaker\/session\/\d+$/.test(req.path) ? sessionForm : basicForm
  )(req, res, next))
  app.use(session({
    name: cookieName, secret: settings.secret, resave: false, saveUninitialized: false,
    store: new MySQLStore({
      createDatabaseTable: false, clearExpired: false, schema: { tableName: 'web_sessions' }
    }, pool),
    cookie: { httpOnly: true, secure: settings.secure, sameSite: 'lax', maxAge: 8 * 3600 * 1000 }
  }))
  app.use(async (req, res, next) => {
    if (!req.session) return problem(res, 503, 'Sign-in is temporarily unavailable.')
    if (req.method === 'POST') {
      const expected = req.session.csrf
      const token = req.body?.csrf ?? req.get('X-CSRF-Token')
      if (!expected || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) ||
          !crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected))) {
        return problem(res, 403, 'Please reload the page and try again.')
      }
    }
    if (req.session.uid) {
      res.locals.user = await access(pool, req.session.uid, settings.admins)
      if (!res.locals.user) await sessionOp(req, 'regenerate')
      else res.locals.csrf = req.session.csrf
    }
    next()
  })

  publicVerification(app, pool)
  dailyRoutes(app, pool, settings)
  participantRoutes(app, pool, settings, sessionOp)
  for (const prefix of ['', '/speaker']) {
    const callback = settings.baseUrl + prefix + '/auth/google/callback'
    app.get(prefix + '/auth/google', loginLimit, async (req, res) => {
      if (!settings.clientId) return problem(res, 503, 'Google sign-in has not been configured for this preview.')
      const portal = prefix ? 'speaker' : req.query.portal === 'admin' ? 'admin' : 'participant'
      const { flow, url } = await google.start(callback, portal)
      req.session.flow = flow
      await sessionOp(req, 'save')
      res.redirect(url)
    })
    app.get(prefix + '/auth/google/callback', loginLimit, async (req, res) => {
      const flow = req.session.flow
      if (!flow || (flow.portal === 'speaker') !== Boolean(prefix) ||
          req.query.state !== flow.state || Date.now() - flow.started > 600000) {
        return problem(res, 400, 'Sign-in expired or could not be verified. Please start again.')
      }
      delete req.session.flow
      await sessionOp(req, 'save')
      const url = new URL(callback)
      url.search = new URL(req.originalUrl, settings.baseUrl).search
      let person
      try { person = identity(await google.finish(url, flow)) }
      catch { return problem(res, 401, 'Google sign-in was cancelled or could not be verified.') }
      const picks = req.session.picks || []
      const user = person && await login(pool, person, flow.portal, settings.admins, picks)
      if (!user) return problem(res, 403, 'This account cannot enter the selected portal.')
      await sessionOp(req, 'regenerate')
      req.session.uid = user.id
      if (!user.participant) req.session.picks = picks
      req.session.csrf = crypto.randomBytes(32).toString('hex')
      await sessionOp(req, 'save')
      res.redirect(303, destinations[flow.portal])
    })
  }

  speakerRoutes(app, pool, settings)
  app.use('/admin', (req, res, next) => {
    if (!res.locals.user?.admin) {
      if (req.method === 'GET' && req.path === '/') return res.render('login', { registration: false, adminLogin: true })
      return problem(res, 403, 'Committee access required.')
    }
    next()
  })
  app.get('/admin/pin', (req, res) => res.render('admin/pin', { invalid: false }))
  app.post('/admin/pin', pinLimit, async (req, res) => {
    const { id } = res.locals.user
    const [[pin]] = await pool.execute('SELECT pin_hash,version FROM admin_pins WHERE user_id=?', [id])
    const input = req.body.pin
    if (!pin || typeof input !== 'string' || !/^\d{6,12}$/.test(input) || !await bcrypt.compare(input, pin.pin_hash)) {
      await audit(pool, id, 'admin.pin.denied')
      return res.status(403).render('admin/pin', { invalid: true })
    }
    await sessionOp(req, 'regenerate')
    Object.assign(req.session, {
      uid: id, csrf: crypto.randomBytes(32).toString('hex'),
      pinVersion: pin.version, unlockUntil: Date.now() + 30 * 60000
    })
    await audit(pool, id, 'admin.unlock')
    await sessionOp(req, 'save')
    res.redirect(303, '/admin')
  })
  app.post('/admin/lock', async (req, res) => {
    const id = res.locals.user.id
    await sessionOp(req, 'regenerate')
    req.session.uid = id
    req.session.csrf = crypto.randomBytes(32).toString('hex')
    await audit(pool, id, 'admin.lock')
    await sessionOp(req, 'save')
    res.redirect(303, '/admin/pin')
  })
  app.use('/admin', (req, res, next) => {
    if (req.session.unlockUntil > Date.now() && req.session.pinVersion === res.locals.user.pinVersion) return next()
    res.redirect(303, '/admin/pin')
  })
  committeeRoutes(app, pool, settings)
  app.post('/logout', async (req, res) => {
    await sessionOp(req, 'destroy')
    res.clearCookie(cookieName, { path: '/', secure: settings.secure })
    res.redirect(303, '/')
  })
  app.use((req, res) => problem(res, 404, 'This page could not be found.'))
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err)
    console.error('Request failed', err.code || err.name)
    if (err.status === 413) return problem(res, 413, 'Request too large.')
    problem(res, 503, 'This service is temporarily unavailable. Please try again later.')
  })
  return app
}
module.exports = { pikoStyleHash, createApp }
