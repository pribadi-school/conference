const multer = require('multer')
const sharp = require('sharp')
const { audit } = require('./accounts')
const { transaction } = require('./db')
const { maxSize } = require('./speaker-photos')
const { presets, processStudioJobs } = require('./photo-studio-worker')

const photoFormat = /^(jpeg|png|webp)$/
const upload = multer({
  limits: { fileSize: maxSize, files: 1, fields: 2, fieldSize: 32, parts: 4 }
}).single('photo')

const workers = new WeakMap()

function photoStudioRoutes(app, pool, settings, portal) {
  const admin = portal === 'admin'
  const page = admin ? '/admin/photo-studio' : '/speaker/profile/photo-studio'
  const enabled = Boolean(settings.photoStudio?.apiKey)

  function wakeWorker() {
    if (!enabled || workers.has(pool)) return
    const worker = processStudioJobs(pool, settings.photoStudio)
      .catch(error => console.error('Photo Studio queue unavailable', error.code || error.name))
      .finally(() => workers.delete(pool))
    workers.set(pool, worker)
  }

  async function jobsFor(userId) {
    const [jobs] = await pool.execute(`SELECT id,label,preset,status,hero_photo_id
      FROM photo_studio_jobs WHERE user_id=? AND portal=? ORDER BY id DESC`, [userId, portal])
    if (jobs.some(job => ['queued', 'processing'].includes(job.status))) wakeWorker()
    return { jobs, presets, enabled, page, admin }
  }

  app.get(page + '/status', async (req, res) => {
    res.render('photo-studio-jobs', { studio: await jobsFor(res.locals.user.id) })
  })

  app.post(page, (req, res, next) => {
    if (!enabled) return res.status(503).json({ message: 'Photo Studio is not configured on this server.' })
    upload(req, res, error => {
      if (error || !req.file) return res.status(422).json({ message: 'Choose one JPEG, PNG or WebP photo up to 5 MB.' })
      next()
    })
  }, async (req, res) => {
    const { preset, permission } = req.body
    if (!Object.hasOwn(presets, preset) || permission !== 'yes') {
      return res.status(422).json({ message: 'Choose a style and confirm you have permission to use the photo.' })
    }
    let source
    try {
      const image = sharp(req.file.buffer, { limitInputPixels: 24_000_000 })
      const { format, pages = 1 } = await image.metadata()
      if (!photoFormat.test(format) || pages !== 1) throw Error('Invalid format')
      source = await image.rotate().resize({ width: 1440, height: 1440, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 93 }).toBuffer()
    } catch {
      return res.status(422).json({ message: 'Choose a readable, still JPEG, PNG or WebP photo.' })
    }
    const uid = res.locals.user.id
    const label = Array.from(req.file.originalname.replace(/\.[^.]+$/, '')).slice(0, 160).join('').trim() || 'Studio portrait'
    const queued = await transaction(pool, async db => {
      await db.execute('SELECT id FROM users WHERE id=? FOR UPDATE', [uid])
      const [[active]] = await db.execute(`SELECT id FROM photo_studio_jobs
        WHERE user_id=? AND status IN ('queued','processing') LIMIT 1`, [uid])
      if (active) return false
      await db.execute('INSERT INTO photo_studio_jobs (user_id,label,preset,source,portal) VALUES (?,?,?,?,?)', [uid, label, preset, source, portal])
      return true
    })
    if (!queued) return res.status(409).json({ message: 'Wait for your current portrait to finish before starting another.' })
    wakeWorker()
    res.status(202).json(admin ? { redirect: page + '?notice=queued' } : {})
  })

  app.get(page + '/:id/result', async (req, res) => {
    if (!/^\d{1,10}$/.test(req.params.id)) return res.sendStatus(404)
    const [[job]] = await pool.execute(`SELECT result FROM photo_studio_jobs
      WHERE id=? AND user_id=? AND portal=? AND status='ready'`, [req.params.id, res.locals.user.id, portal])
    if (!job?.result) return res.sendStatus(404)
    if (req.query.download === '1') res.attachment('pdsc-portrait-' + req.params.id + '.webp')
    res.type('webp').send(job.result)
  })

  if (admin) app.post(page + '/:id/publish', async (req, res) => {
    if (!/^\d{1,10}$/.test(req.params.id)) return res.sendStatus(404)
    const uid = res.locals.user.id
    const published = await transaction(pool, async db => {
      const [[job]] = await db.execute(`SELECT label,result,hero_photo_id FROM photo_studio_jobs
        WHERE id=? AND user_id=? AND portal='admin' AND status='ready' FOR UPDATE`, [req.params.id, uid])
      if (!job?.result) return false
      if (job.hero_photo_id) return true
      const image = await sharp(job.result)
        .resize({ width: 600, height: 760, fit: 'inside', withoutEnlargement: true }).webp({ quality: 85 }).toBuffer()
      const [photo] = await db.execute('INSERT INTO hero_photos (label,image) VALUES (?,?)', [job.label, image])
      await db.execute('UPDATE photo_studio_jobs SET hero_photo_id=? WHERE id=?', [photo.insertId, req.params.id])
      await audit(db, uid, 'committee.photo-studio.publish')
      return true
    })
    if (!published) return res.sendStatus(404)
    res.redirect(303, page + '?notice=published')
  })

  app.post(page + '/:id/discard', async (req, res) => {
    if (!/^\d{1,10}$/.test(req.params.id)) return res.sendStatus(404)
    const [removed] = await pool.execute(`DELETE FROM photo_studio_jobs
      WHERE id=? AND user_id=? AND portal=? AND status<>'processing' AND hero_photo_id IS NULL`,
    [req.params.id, res.locals.user.id, portal])
    if (admin) return res.redirect(303, page + '?notice=' + (removed.affectedRows ? 'discarded' : 'unavailable'))
    if (!removed.affectedRows) return res.status(409).json({ message: 'The draft no longer exists or is being edited.' })
    res.json({ message: 'Studio draft discarded.' })
  })
  return jobsFor
}

module.exports = { photoStudioRoutes }
