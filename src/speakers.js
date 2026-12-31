const path = require('node:path')
const fs = require('node:fs/promises')
const { createHash } = require('node:crypto')
const multer = require('multer')
const { transaction } = require('./db')
const { audit } = require('./accounts')
const { programme, summary, initials, languages } = require('./programme')
const { EditError, words, webLink, profileInput, roster, currentProfile, checkRevision, saveSession } = require('./speaker-content')
const { photoRoot, newPhoto, maxSize, keyPattern } = require('./speaker-photos')
const { speakerCertificate } = require('./certificates')
const { downloadCertificate } = require('./certificate-pdf')
const { resources } = require('./conference-settings')
const { speakerRole, speakerRoles } = require('./speaker-roster')
const { speakerNav, letter, frameworks, outline, tips } = require('./speaker-copy')
const { dailyPage } = require('./daily-routes')
const { photoStudioRoutes } = require('./photo-studio')

const upload = multer({ limits: { fileSize: maxSize, files: 1, fields: 10, fieldSize: 8000, parts: 12 } }).single('photo')
const formatDate = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
})
const when = value => value ? formatDate.format(value) + ' WIB' : ''

async function loadWork(pool, user, selection) {
  const speaker = await roster(pool, user.email)
  const profile = await currentProfile(pool, speaker?.id)
  const [assigned] = speaker ? await pool.execute(`SELECT s.id,DATE_FORMAT(day.event_date,'%Y-%m-%d') AS date,
      slot.starts_wib AS starts,slot.ends_wib AS ends
      FROM session_speakers link JOIN sessions s ON s.id=link.session_id
      LEFT JOIN programme_slots slot ON slot.id=s.slot_id
      LEFT JOIN conference_days day ON day.id=slot.day_id
      WHERE link.speaker_id=? ORDER BY day.event_date,slot.starts_wib,s.id`, [speaker.id]) : [[]]
  const [[personal]] = speaker && assigned.length ? await pool.execute(
    'SELECT id FROM session_revisions WHERE topic_speaker_id=? LIMIT 1', [speaker.id]) : [[]]
  if (selection === 'topic' && assigned.length && !personal) selection = undefined
  const personalTopic = !assigned.length || (selection === 'topic' && Boolean(personal))
  const selected = personalTopic ? null : selection ? assigned.find(row => row.id === Number(selection)) : assigned[0]
  if (selection && !selected && selection !== 'topic') throw new EditError('This session is not assigned to your account.', 404)
  const id = selected?.id
  const revisionOwner = personalTopic ? 'topic_speaker_id' : 'session_id'
  const revisionId = personalTopic ? speaker?.id : id
  const partners = id ? (await pool.execute(`SELECT COALESCE(p.display_name,sp.display_name) AS name
      FROM session_speakers link JOIN speakers sp ON sp.id=link.speaker_id
      LEFT JOIN published_speakers p ON p.speaker_id=sp.id
      LEFT JOIN removed_speakers removed ON removed.speaker_id=sp.id
      WHERE link.session_id=? AND sp.id<>? AND removed.speaker_id IS NULL ORDER BY link.position_no`, [id, speaker.id]))[0].map(p => p.name) : []
  const versions = revisionId ? (await pool.execute(`SELECT r.id,r.action,r.created_at,u.display_name AS author
      FROM session_revisions r JOIN users u ON u.id=r.author_id
      WHERE r.${revisionOwner}=? ORDER BY r.id DESC LIMIT 20`, [revisionId]))[0] : []
  const previous = versions.length ? (await pool.execute('SELECT * FROM session_revisions WHERE id=?', [versions[0].id]))[0][0] : {}
  const submission = revisionId ? (await pool.execute(`SELECT r.id,review.decision,review.comment
      FROM session_revisions r LEFT JOIN session_reviews review ON review.revision_id=r.id
      WHERE r.${revisionOwner}=? AND r.action='submitted' ORDER BY r.id DESC,review.id DESC LIMIT 1`, [revisionId]))[0][0] : null
  const production = id ? (await pool.execute('SELECT * FROM production_status WHERE session_id=?', [id]))[0][0] || {} : {}
  const [[{ registrants }]] = id ? await pool.execute('SELECT COUNT(*) AS registrants FROM plans WHERE session_id=?', [id]) : [[{ registrants: 0 }]]
  return { speaker, profile, assigned, selected, personal, partners, versions, submission, production, registrants, previous }
}

function speakerRoutes(app, pool, settings) {
  app.use('/speaker', (req, res, next) => {
    if (res.locals.user?.speaker) return next()
    if (req.method === 'GET' && req.path === '/') return res.render('login', { registration: false, speakerLogin: true })
    if (req.method === 'GET' && !req.path.startsWith('/photo/')) return res.redirect('/speaker')
    res.sendStatus(403)
  })

  app.use('/speaker/profile/photo-studio', async (req, res, next) => {
    if (!await roster(pool, res.locals.user.email)) return res.sendStatus(403)
    next()
  })
  const speakerStudio = photoStudioRoutes(app, pool, settings, 'speaker')

  app.get('/speaker/photo/:variant', async (req, res) => {
    if (!['original','badge'].includes(req.params.variant)) return res.sendStatus(404)
    const owner = await roster(pool, res.locals.user.email)
    const profile = await currentProfile(pool, owner?.id)
    const key = req.params.variant === 'original' ? profile?.original_key : profile?.photo_key
    if (!keyPattern.test(key || '')) return res.sendStatus(404)
    res.sendFile(key, { root: photoRoot(settings), dotfiles: 'deny' }, error => {
      if (error && !res.headersSent) res.sendStatus(404)
    })
  })

  app.post('/speaker/profile', (req, res, next) => upload(req, res, error => {
    if (error) return res.status(422).json({ message: 'Choose one JPEG, PNG or WebP photo up to 5 MB.' })
    next()
  }), async (req, res, next) => {
    const created = []
    let committing = false
    try {
      const values = profileInput(req.body)
      const owner = await roster(pool, res.locals.user.email)
      if (!owner) throw new EditError('Ask the committee to link your speaker profile.', 409)
      const previous = await currentProfile(pool, owner.id)
      checkRevision(req.body, previous)
      if (req.body.crop_x === undefined && previous?.crop_x != null) values.cropX = Number(previous.crop_x)
      if (req.body.crop_y === undefined && previous?.crop_y != null) values.cropY = Number(previous.crop_y)
      const { originalKey, photoKey } = await newPhoto(settings, previous, req.file, values, created)
      await transaction(pool, async db => {
        const locked = await roster(db, res.locals.user.email, true)
        if (locked?.id !== owner.id) throw new EditError('Your speaker assignment changed. Reload the page.', 409)
        checkRevision(req.body, await currentProfile(db, owner.id))
        await db.execute(`INSERT INTO speaker_revisions (speaker_id,author_id,display_name,speaker_role,bio,original_key,photo_key,tone,zoom,crop_x,crop_y)
          VALUES (?,?,?,?,?,?,?,?,?,?,?)`, [owner.id, res.locals.user.id, values.name, values.role, values.bio,
          originalKey || null, photoKey || null, values.tone, values.zoom, values.cropX, values.cropY])
        await audit(db, res.locals.user.id, 'speaker.profile.saved')
        committing = true
      })
      res.json({ url: '/speaker/profile?saved=1' })
    } catch (error) {
      if (!committing) await Promise.allSettled(created.map(file => fs.unlink(file)))
      if (error instanceof EditError) return res.status(error.status).json({ message: error.message })
      next(error)
    }
  })
  app.post('/speaker/session/:id', async (req, res, next) => {
    const id = req.params.id === 'topic' ? null : Number(req.params.id)
    if (id !== null && (!Number.isSafeInteger(id) || id < 1)) return res.sendStatus(404)
    try {
      await saveSession(pool, res.locals.user, id, req.body)
      res.json({ url: '/speaker/session?' + (id ? 'id=' + id : 'id=topic') + '&saved=' + req.body.intent })
    } catch (error) {
      if (error instanceof EditError) return res.status(error.status).json({ message: error.message })
      next(error)
    }
  })

  app.post('/speaker/announcements/:id/read', async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) return res.sendStatus(404)
    await pool.execute(`INSERT INTO announcement_reads (announcement_id,user_id)
      SELECT id,? FROM announcements WHERE id=? AND audience IN ('all','speakers') AND published_at<=CURRENT_TIMESTAMP
      ON DUPLICATE KEY UPDATE user_id=?`, [res.locals.user.id, req.params.id, res.locals.user.id])
    res.redirect(303, '/speaker/announcements')
  })

  const guideDir = settings.guideDir || (!settings.production ? path.resolve(__dirname, '../tmp/speaker-guide') : '')
  const guidePdfs = [
    { file:'en.pdf', label:'English PDF', lang:'en' },
    { file:'id.pdf', label:'PDF Bahasa Indonesia', lang:'id' }
  ]
  app.get('/speaker/guide', async (req, res) => {
    try {
      if (!guideDir) throw Object.assign(Error(), { code: 'ENOENT' })
      const html = await fs.readFile(path.join(guideDir, 'index.html'), 'utf8')
      const hashes = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), ([,code]) =>
        "'sha256-" + createHash('sha256').update(code).digest('base64') + "'")
      res.set('Content-Security-Policy', `default-src 'self'; script-src 'self' ${hashes.join(' ')}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`)
      res.send(html.replace(/<\/head>/i, '<link rel="stylesheet" href="' + req.app.locals.asset('guide.css') + '"></head>'))
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      res.status(503).render('speaker/error', { message: 'The speaker guide is being prepared.', back: '/speaker/resources' })
    }
  })
  app.get('/speaker/guide/:file', (req, res) => {
    if (!guideDir || !guidePdfs.some(pdf => pdf.file === req.params.file)) return res.sendStatus(404)
    res.download(req.params.file, 'PDSC 2027 Speaker Guide ' + req.params.file, { root: path.resolve(guideDir) },
      error => { if (error && !res.headersSent) res.sendStatus(404) })
  })
  app.get('/speaker/guide/img/:file', (req, res) => {
    if (!guideDir || !/^[\w-]+\.(?:jpg|png)$/.test(req.params.file)) return res.sendStatus(404)
    res.sendFile(req.params.file, { root: path.resolve(guideDir, 'img'), dotfiles: 'deny' },
      error => { if (error && !res.headersSent) res.sendStatus(404) })
  })

  app.get('/speaker/certificate.pdf',async(req,res)=>{
    const certificate = await speakerCertificate(pool,settings,res.locals.user.id)
    if (!certificate) return res.redirect(303,'/speaker/certificate')
    await downloadCertificate(res,certificate)
  })

  app.get(['/speaker', '/speaker/:page'], async (req, res, next) => {
    const page = req.params.page || 'welcome'
    if (!speakerNav.some(item => item[0] === page)) return res.sendStatus(404)
    const user = res.locals.user
    let work
    try { work = await loadWork(pool, user, req.query.id) }
    catch (error) {
      if (error instanceof EditError) return res.status(error.status).render('speaker/error', { message: error.message, back: '/speaker/session' })
      return next(error)
    }
    const { profile, speaker, selected, previous, submission, production } = work
    const [[profileReview]] = speaker ? await pool.execute(`SELECT review.decision,review.comment,review.revision_id,
      published.revision_id AS published_revision FROM speaker_reviews review JOIN speaker_revisions r ON r.id=review.revision_id
      LEFT JOIN published_speaker_revisions published ON published.speaker_id=r.speaker_id
      WHERE r.speaker_id=? ORDER BY review.id DESC LIMIT 1`,[speaker.id]) : [[]]
    const rows = await programme(pool, null)
    const { tabs } = summary(rows)
    const talk = rows.find(row => row.id === selected?.id)
    const profileRole = speakerRole(profile?.speaker_role,rows.some(row=>row.isKeynote && work.assigned.some(session=>session.id===row.id)))
    const [[stream]] = talk ? await pool.execute('SELECT youtube_id FROM streams WHERE day_id=?', [talk.day]) : [[]]
    const video = /^[\w-]{11}$/.test(stream?.youtube_id || '') ? stream.youtube_id : null
    const [news] = await pool.execute(`SELECT a.*,r.read_at FROM announcements a
      LEFT JOIN announcement_reads r ON a.id=r.announcement_id AND r.user_id=?
      WHERE a.audience IN ('all','speakers') AND a.published_at<=CURRENT_TIMESTAMP
      ORDER BY a.pinned DESC,a.published_at DESC,a.id DESC`, [user.id])
    const status = { approved:'Approved', changes_requested:'Changes requested' }[submission?.decision] || 'Submitted'
    const statusLabel = previous.id ? previous.action === 'draft' ? 'Draft' : status : 'Not started'
    const count = words(profile?.bio || '')
    const abstractCount = words(previous.abstract_text || '')
    const checks = [
      ['Complete your profile and bio', count >= 80 && count <= 150 && profile.display_name && profile.speaker_role, 'profile'],
      ['Add title, topic and language', previous.title && previous.topic && previous.language_code, 'session'],
      ['Write your abstract', abstractCount >= 30 && abstractCount <= 250, 'session'],
      ['Link your slides', previous.slides_link, 'session'],
      ['Add your references', previous.refs?.length, 'session'],
      ['Submit for review', submission, 'session'],
      ['Technical rehearsal with the IT team', production.rehearsed_at, 'stream'],
      ['Video recorded by the IT team', production.recorded_at, 'stream']
    ]
    const name = profile?.display_name || speaker?.display_name || user.name
    const photo = profile?.photo_key ? '/speaker/photo/badge?v=' + profile.id : ''
    const daily = page === 'daily' ? await dailyPage(pool, settings, user.id, req, 'speaker') : {}
    const certificate = page==='certificate' ? await speakerCertificate(pool,settings,user.id) : null
    const availableGuidePdfs = page === 'resources' && guideDir ? (await Promise.all(guidePdfs.map(async pdf => {
      const entry = await fs.stat(path.join(guideDir,pdf.file)).catch(() => null)
      return entry?.isFile() ? pdf : null
    }))).filter(Boolean) : []
    const studio = page === 'profile' && speaker ? await speakerStudio(user.id) : null
    res.render('participant', { ...work, certificate, page, name, firstName: name.split(' ')[0], initials: initials(name), profileRole, speakerRoles, studio,
      photo, q: typeof req.query.q === 'string' ? req.query.q.slice(0,120) : '', chair: settings.chair, video, talk, rows, tabs, languages,
      checks, ...daily, statusLabel, when, news, unread: news.filter(n => !n.read_at).length, letter: letter(req.query.lang === 'id'), profileReview,
      indonesian: req.query.lang === 'id', library: page==='resources' ? await resources(pool) : [], frameworks, outline, tips,
      saved: ['1','draft','submit'].includes(req.query.saved) ? req.query.saved : null,
      slidesTemplate: webLink(settings.slidesTemplate) ? settings.slidesTemplate : null,
      availableGuidePdfs,
      nav: speakerNav.map(([key,label,icon]) => ({ key, label, icon, active: key === page, url: key === 'welcome' ? '/speaker' : '/speaker/' + key })) })
  })
  app.use('/speaker', (error, req, res, next) => {
    if (!res.headersSent && req.method === 'POST') {
      console.error('Speaker request failed', error.code || error.name)
      return res.status(503).json({ message: 'Your changes could not be saved. Please try again.' })
    }
    next(error)
  })
}

module.exports = { speakerRoutes }
