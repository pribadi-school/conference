const multer = require('multer')
const sharp = require('sharp')
const { audit } = require('./accounts')
const { transaction } = require('./db')
const { maxSize } = require('./speaker-photos')

const page = '/admin/hero-photos'
const batchSize = 10
const upload = multer({
  limits: { fileSize: maxSize, files: batchSize, fields: 0, parts: batchSize + 1 }
}).array('photos', batchSize)
const formats = new Set(['jpeg', 'png', 'webp'])

async function listHeroPhotos(pool, publicOnly = false) {
  const [rows] = await pool.query('SELECT id,label,starter_asset,visible FROM hero_photos' +
    (publicOnly ? ' WHERE visible=1' : '') + ' ORDER BY id')
  return rows
}

async function heroPhotoRows(pool) {
  const rows = [[], []]
  const photos = await listHeroPhotos(pool, true)
  for (const [index, photo] of photos.entries()) rows[index % 2].push(photo)
  return rows.filter(row => row.length)
}

function servePhoto(pool, publicOnly) {
  return async (req, res) => {
    if (!/^\d{1,10}$/.test(req.params.id)) return res.sendStatus(404)
    const [[photo]] = await pool.execute(
      'SELECT image FROM hero_photos WHERE id=? AND image IS NOT NULL' + (publicOnly ? ' AND visible=1' : ''),
      [req.params.id])
    if (!photo) return res.sendStatus(404)
    res.type('webp').send(photo.image)
  }
}

function adminHeroPhotoRoutes(app, pool, screen) {
  app.get(page, async (req, res) => {
    const photos = await listHeroPhotos(pool)
    const total = photos.filter(photo => photo.visible).length
    screen(res, 'hero-photos', { photos, total, saved: req.query.saved === '1' })
  })

  app.get(page + '/:id/image', servePhoto(pool, false))
  app.post(page, (req, res, next) => upload(req, res, failure => {
    if (failure || !req.files?.length) {
      return res.status(422).json({ message: 'Choose 1–10 JPEG, PNG or WebP images, up to 5 MB each.' })
    }
    next()
  }), async (req, res) => {
    const photos = []
    for (const file of req.files) {
      try {
        const input = sharp(file.buffer, { limitInputPixels: 24_000_000 })
        const { format, pages = 1 } = await input.metadata()
        if (!formats.has(format) || pages !== 1) throw Error('Invalid format')
        const image = await input.rotate().resize({ width: 600, height: 760, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 85 }).toBuffer()
        const label = Array.from(file.originalname.replace(/\.[^.]+$/, '')).slice(0, 160).join('').trim() || 'Uploaded portrait'
        photos.push({ label, image })
      } catch {
        return res.status(422).json({ message: 'Every file must be a readable, still JPEG, PNG or WebP image.' })
      }
    }
    await transaction(pool, async db => {
      for (const { label, image } of photos) {
        await db.execute('INSERT INTO hero_photos (label,image) VALUES (?,?)', [label, image])
      }
      await audit(db, res.locals.user.id, 'committee.hero-photos.upload')
    })
    res.status(201).json({ redirect: page + '?saved=1' })
  })

  app.post(page + '/:id/visibility', async (req, res) => {
    const visible = req.body?.visible
    if (!/^\d{1,10}$/.test(req.params.id) || !['0', '1'].includes(visible)) return res.sendStatus(400)
    const found = await transaction(pool, async db => {
      const [result] = await db.execute('UPDATE hero_photos SET visible=? WHERE id=?', [visible, req.params.id])
      if (!result.affectedRows) return false
      await audit(db, res.locals.user.id, 'committee.hero-photos.visibility')
      return true
    })
    if (!found) return res.sendStatus(404)
    res.redirect(303, page + '?saved=1')
  })
}

module.exports = { heroPhotoRows, servePhoto, adminHeroPhotoRoutes }
