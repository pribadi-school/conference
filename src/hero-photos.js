// Portraits in the landing page collage. Kept as files (no database): uploads plus a manifest in UPLOAD_DIR/hero.
const path = require('node:path')
const fs = require('node:fs/promises')
const { randomUUID } = require('node:crypto')
const sharp = require('sharp')
const { EditError } = require('./speaker-content')
const { photoRoot } = require('./speaker-photos')

const keyPattern = /^[a-f0-9-]{36}\.webp$/
const limit = 40
const bundled = ['collage-2', 'waist-6', 'collage-9', 'waist-3', 'waist-4',
  'waist-5', 'waist-10', 'collage-7', 'collage-8', 'collage-1'].map(id => ({ id, bundled: true }))

const folder = settings => path.join(photoRoot(settings), 'hero')
const manifest = settings => path.join(folder(settings), 'manifest.json')

async function list(settings) {
  if (!settings.uploadDir) return bundled
  try {
    return JSON.parse(await fs.readFile(manifest(settings), 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return bundled
    throw error
  }
}

async function save(settings, photos) {
  const temporary = manifest(settings) + '.tmp'
  await fs.writeFile(temporary, JSON.stringify(photos), { mode: 0o600 })
  await fs.rename(temporary, manifest(settings))
}

// One change at a time, so two admins cannot overwrite each other's manifest.
let queue = Promise.resolve()
const serial = work => {
  const result = queue.then(work)
  queue = result.catch(() => {})
  return result
}

function add(settings, buffers) {
  return serial(async () => {
    await fs.mkdir(folder(settings), { recursive: true, mode: 0o700 })
    const photos = [...await list(settings)]
    if (!buffers.length) throw new EditError('Choose at least one photo.')
    if (photos.length + buffers.length > limit) throw new EditError(`The collage holds up to ${limit} photos.`)
    let images
    try {
      images = await Promise.all(buffers.map(async buffer => {
        const input = sharp(buffer, { limitInputPixels: 25_000_000 })
        const source = await input.metadata()
        if (!['jpeg', 'png', 'webp'].includes(source.format) || (source.pages || 1) > 1) throw Error('unsupported')
        return input.rotate().resize(900, 1200, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 84 }).toBuffer()
      }))
    } catch { throw new EditError('Choose readable JPEG, PNG or WebP photos, up to 5 MB each.') }
    for (const image of images) {
      const id = randomUUID() + '.webp'
      await fs.writeFile(path.join(folder(settings), id), image, { flag: 'wx', mode: 0o600 })
      photos.push({ id })
    }
    await save(settings, photos)
  })
}

function remove(settings, id) {
  return serial(async () => {
    const photos = await list(settings)
    const rest = photos.filter(photo => photo.id !== id)
    if (rest.length === photos.length) throw new EditError('That photo is no longer in the collage.', 404)
    if (rest.length < 2) throw new EditError('Keep at least two photos in the collage.')
    await fs.mkdir(folder(settings), { recursive: true, mode: 0o700 })
    await save(settings, rest)
    if (keyPattern.test(id)) await fs.rm(path.join(folder(settings), id), { force: true })
  })
}

// Two rows of equal length (give or take one). A row needs five tiles to fill the screen.
function rows(photos) {
  const half = Math.ceil(photos.length / 2)
  return [photos.slice(0, half), photos.slice(half)].map(row => {
    const filled = [...row]
    while (filled.length < 5) filled.push(...row)
    return filled
  })
}

module.exports = { list, add, remove, rows, folder, keyPattern, limit }
