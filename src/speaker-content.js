const { transaction } = require('./db')
const { audit } = require('./accounts')
const { languages } = require('./programme')
const { speakerRoles } = require('./speaker-roster')
const defaultCrop = { x: 0.5, y: 0.3846154 }

class EditError extends Error {
  constructor(message, status = 422) {
    super(message)
    this.status = status
  }
}

function words(text) {
  return (text.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu) || []).length
}

function field(body, key, max) {
  const value = typeof body[key] === 'string' ? body[key].trim() : ''
  if (value.length > max) throw new EditError('One of your entries is too long. Shorten it and try again.')
  return value
}

function webLink(value) {
  try {
    const url = new URL(value)
    return /^https?:$/.test(url.protocol) && !url.username && !url.password
  } catch { return false }
}

function list(body, key, max) {
  try {
    const value = JSON.parse(body[key] || '[]')
    if (Array.isArray(value) && value.length <= max) return value
  } catch {}
  throw new EditError('Check the references and related sessions.')
}

function profileInput(body) {
  const name = field(body, 'name', 255)
  const role = field(body, 'role', 255)
  if (!speakerRoles.includes(role)) throw new EditError('Choose Keynote Speaker or Speaker.')
  const bio = field(body, 'bio', 4000)
  const tone = field(body, 'tone', 8) || 'none'
  const zoom = Number(body.zoom || 1)
  const cropX = body.crop_x === undefined ? defaultCrop.x : Number(body.crop_x)
  const cropY = body.crop_y === undefined ? defaultCrop.y : Number(body.crop_y)
  if (!['none', 'soft', 'duo'].includes(tone) || !Number.isFinite(zoom) || zoom < 1 || zoom > 2.2) {
    throw new EditError('Choose a valid photo filter and zoom.')
  }
  if ([cropX, cropY].some(value => !Number.isFinite(value) || value < 0 || value > 1)) {
    throw new EditError('Choose a valid photo position.')
  }
  const count = words(bio)
  if (bio && (count < 80 || count > 150) && body.intent !== 'draft') {
    throw new EditError('Your speaker bio must be 80–150 words. Save a draft if you’re still writing.')
  }
  if (body.intent !== 'draft' && (!name || !role || count < 80)) {
    throw new EditError('Add your name, role and an 80–150-word bio to complete your profile.')
  }
  return { name, role, bio, tone, zoom, cropX, cropY }
}

function sessionInput(body, submitting, id) {
  const title = field(body, 'title', 255)
  const topic = field(body, 'topic', 255)
  const lang = field(body, 'lang', 6)
  const abstract = field(body, 'abstract', 8000)
  const link = field(body, 'link', 2048)
  const keywords = [...new Set(field(body, 'keywords', 400).split(',').map(value => value.trim()).filter(Boolean))]
  const refs = list(body, 'refs', 20).map(ref => {
    if (!ref || !['Link','Citation'].includes(ref.type) || typeof ref.text !== 'string' ||
        !ref.text.trim() || ref.text.length > 2048 || (ref.type === 'Link' && !webLink(ref.text))) {
      throw new EditError('Use a valid web link or a written citation for each reference.')
    }
    return { type: ref.type, text: ref.text.trim() }
  })
  const related = [...new Set(list(body, 'related', 20))]
  if (!id && related.length) throw new EditError('Related sessions can be added after scheduling.')
  if (related.some(value => !Number.isSafeInteger(value) || value <= 0 || value === id)) {
    throw new EditError('Choose a different conference session to connect.')
  }
  if (lang && !Object.hasOwn(languages, lang)) throw new EditError('Choose a presentation language.')
  if (link && !webLink(link)) throw new EditError('Enter an http or https link for your slides.')
  if (keywords.length > 5) throw new EditError('Enter up to five keywords.')
  if (submitting && !(title && topic && lang && link && words(abstract) >= 30 && words(abstract) <= 250)) {
    throw new EditError('Add a title, topic, language, 30–250-word abstract and slides link before submitting.')
  }
  return { title, topic, language_code: lang || null, abstract_text: abstract, slides_link: link, keywords, refs, related }
}

async function roster(db, email, lock = false) {
  const [[row]] = await db.execute(
    `SELECT sp.id,sp.display_name,sp.field FROM speaker_allowlist a JOIN speakers sp ON sp.id=a.speaker_id
    LEFT JOIN removed_speakers removed ON removed.speaker_id=sp.id
    WHERE a.email=? AND a.active=1 AND removed.speaker_id IS NULL` +
    (lock ? ' FOR UPDATE' : ''), [email])
  return row
}

async function currentProfile(db, id) {
  if (!id) return null
  return (await db.execute('SELECT * FROM speaker_revisions WHERE speaker_id=? ORDER BY id DESC LIMIT 1', [id]))[0][0] || null
}

function checkRevision(body, previous) {
  if (!/^\d+$/.test(body.revision || '') || Number(body.revision) !== (previous?.id || 0)) {
    throw new EditError('A newer version was saved. Reload the page before applying your changes.', 409)
  }
}

async function saveSession(pool, user, id, body) {
  const submitting = body.intent === 'submit'
  if (!submitting && body.intent !== 'draft') throw new EditError('Choose Save draft or Submit for review.')
  const values = sessionInput(body, submitting, id)
  return transaction(pool, async db => {
    if (id) await db.execute('SELECT id FROM sessions WHERE id=? FOR UPDATE', [id])
    const speaker = await roster(db, user.email, true)
    if (!speaker) throw new EditError('Your speaker profile could not be found.', 404)
    const [[session]] = id ? (await db.execute(`SELECT s.id FROM sessions s
      JOIN session_speakers link ON link.session_id=s.id
      WHERE s.id=? AND link.speaker_id=? FOR UPDATE`, [id, speaker.id])) : [[]]
    if (id && !session) throw new EditError('This session is not assigned to your account.', 404)
    const owner = id ? 'session_id' : 'topic_speaker_id'
    const [[previous]] = await db.execute(
      `SELECT id FROM session_revisions WHERE ${owner}=? ORDER BY id DESC LIMIT 1 FOR UPDATE`, [id || speaker.id])
    if (!id && !previous) {
      const [[assigned]] = await db.execute('SELECT session_id FROM session_speakers WHERE speaker_id=? LIMIT 1', [speaker.id])
      if (assigned) throw new EditError('Your session has been assigned. Reload My Topic to continue.', 409)
    }
    checkRevision(body, previous)
    if (values.related.length) {
      const placeholders = values.related.map(() => '?').join(',')
      const [rows] = await db.execute('SELECT id FROM sessions WHERE id IN (' + placeholders + ')', values.related)
      if (rows.length !== values.related.length) throw new EditError('Choose sessions from the programme.')
    }
    await db.execute(`INSERT INTO session_revisions
      (${owner},author_id,action,title,topic,language_code,abstract_text,slides_link,keywords,refs,related)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`, [id || speaker.id, user.id, submitting ? 'submitted' : 'draft', values.title,
      values.topic, values.language_code, values.abstract_text, values.slides_link,
      JSON.stringify(values.keywords), JSON.stringify(values.refs), JSON.stringify(values.related)])
    await audit(db, user.id, submitting ? 'speaker.session.submitted' : 'speaker.session.draft')
  })
}

module.exports = { EditError, defaultCrop, words, webLink, profileInput, roster, currentProfile, checkRevision, saveSession }
