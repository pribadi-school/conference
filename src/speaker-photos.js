const path = require('node:path')
const fs = require('node:fs/promises')
const { randomUUID } = require('node:crypto')
const sharp = require('sharp')
const { EditError, defaultCrop } = require('./speaker-content')
const keyPattern = /^[a-f0-9-]{36}\.jpg$/
const maxSize = 5 * 1024 * 1024
const pixelLimit = 25_000_000

function photoRoot(settings) {
  if (!settings.uploadDir) throw new EditError('Photo uploads are not configured on this host.', 503)
  const root = path.resolve(settings.uploadDir)
  const app = path.resolve(__dirname, '..')
  const exposed = [path.join(app, 'public'), settings.guideDir && path.resolve(settings.guideDir)].filter(Boolean)
  if (!path.isAbsolute(settings.uploadDir) || exposed.some(dir => root === dir || root.startsWith(dir + path.sep))) {
    throw new EditError('Photo storage must use a private directory.', 503)
  }
  return root
}

async function newPhoto(settings, previous, photo, values, created) {
  if (!photo && !previous?.original_key) return {}
  if (!photo && previous.tone === values.tone && Number(previous.zoom) === values.zoom &&
      Number(previous.crop_x ?? defaultCrop.x) === values.cropX && Number(previous.crop_y ?? defaultCrop.y) === values.cropY) {
    return { originalKey: previous.original_key, photoKey: previous.photo_key }
  }
  const root = photoRoot(settings)
  async function write(buffer) {
    const key = randomUUID() + '.jpg'
    const file = path.join(root, key)
    await fs.writeFile(file, buffer, { flag: 'wx', mode: 0o600 })
    created.push(file)
    return key
  }
  let original
  let originalKey = previous?.original_key
  if (photo) {
    try {
      const input = sharp(photo.buffer, { limitInputPixels: pixelLimit })
      const source = await input.metadata()
      if (!['jpeg','png','webp'].includes(source.format) || (source.pages || 1) > 1) throw Error('unsupported')
      original = await input.rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
        .flatten({ background: '#0a1f4a' }).toColourspace('srgb').jpeg({ quality: 91 }).toBuffer()
    } catch { throw new EditError('Choose a readable JPEG, PNG or WebP photo up to 5 MB.') }
    await fs.mkdir(root, { recursive: true, mode: 0o700 })
    originalKey = await write(original)
  } else {
    if (!keyPattern.test(originalKey)) throw new EditError('Upload your photo again.')
    original = await fs.readFile(path.join(root, originalKey))
  }
  const image = sharp(original)
  const { width, height } = await image.metadata()
  const size = Math.max(1, Math.floor(Math.min(width, height) / values.zoom))
  const { data, info } = await image.extract({
    left: Math.floor((width - size) * values.cropX),
    top: Math.floor((height - size) * values.cropY),
    width: size, height: size
  })
    .resize(600, 600).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const dark = [14, 42, 92], middle = [74, 150, 232], light = [242, 248, 255]
  const mix = { none: 0, soft: 0.22, duo: 0.5 }[values.tone]
  for (let i = 0; mix && i < data.length; i += 3) {
    const tone = (0.299 * data[i] + 0.587 * data[i+1] + 0.114 * data[i+2]) / 255
    const from = tone < 0.55 ? dark : middle
    const to = tone < 0.55 ? middle : light
    const amount = tone < 0.55 ? tone / 0.55 : (tone - 0.55) / 0.45
    for (let j = 0; j < 3; j++) data[i+j] = Math.round(data[i+j]*(1-mix) + (from[j] + (to[j]-from[j])*amount)*mix)
  }
  const jpeg = await sharp(data, { raw: info }).jpeg({ quality: 90 }).toBuffer()
  return { originalKey, photoKey: await write(jpeg) }
}

module.exports = { photoRoot, newPhoto, maxSize, keyPattern }
