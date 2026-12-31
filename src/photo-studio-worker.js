const sharp = require('sharp')

const presets = {
  keynote: {
    label: 'PDSC Keynote',
    description: 'Formal conference portrait with soft blue edge lighting and a relaxed speaker gesture.',
    direction: 'Use formal conference attire in navy, charcoal or a muted PDSC blue, respecting the subject’s existing modesty and headwear. Give them a relaxed natural speaker stance with a subtle open-hand gesture. Add a restrained cobalt rim light.'
  },
  editorial: {
    label: 'PDSC Editorial',
    description: 'Formal studio portrait with a neutral key light and a composed pose.',
    direction: 'Use a tailored blazer in an understated navy or charcoal tone, respecting the subject’s existing modesty and headwear. Use a composed three-quarter stance with natural relaxed arms or loosely folded arms. Use soft neutral studio lighting.'
  }
}

async function editPortrait(settings, source, preset) {
  const prompt = [
    'Edit the uploaded portrait of one person for the Pribadi Depok School Conference 2027. Preserve their recognizable facial features, age, skin tone, hairstyle, glasses, headwear and likeness. Do not apply glamour retouching or substitute another face.',
    'Make a photorealistic editorial portrait, framed from the top of the head to slightly below the waist. Keep natural head, neck, shoulder and torso proportions consistent with the source. Keep the entire head and both shoulders in frame. Render any hands naturally.',
    presets[preset].direction,
    'Place the person alone on a truly transparent background. No microphone, props, logos, text, frames, shadows outside the silhouette or added people.'
  ].join(' ')
  const response = await fetch('https://api.openai.com/v1/images/edits', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + settings.apiKey, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(180_000),
    body: JSON.stringify({
      model: 'gpt-image-2.6-sunburst',
      images: [{ image_url: 'data:image/webp;base64,' + source.toString('base64') }],
      prompt, size: '1024x1536', quality: 'medium', background: 'transparent',
      output_format: 'webp', store: false
    })
  })
  if (!response.ok) throw Object.assign(Error('Image editing request failed'), { status: response.status })
  const payload = await response.json()
  const encoded = payload.data?.[0]?.b64_json
  if (typeof encoded !== 'string' || encoded.length > 18_000_000) throw Error('Invalid image response')
  const image = sharp(Buffer.from(encoded, 'base64'), { limitInputPixels: 10_000_000 })
  const { hasAlpha } = await image.metadata()
  if (!hasAlpha) throw Error('Transparent image expected')
  return image.trim({ background: '#00000000', threshold: 15, lineArt: true }).webp({ quality: 92 }).toBuffer()
}

async function processStudioJobs(pool, settings) {
  if (!settings.apiKey) return
  await pool.query(`UPDATE photo_studio_jobs SET status='failed',source=NULL
    WHERE status='processing' AND started_at < UTC_TIMESTAMP() - INTERVAL 5 MINUTE`)
  for (;;) {
    const [[job]] = await pool.query("SELECT id FROM photo_studio_jobs WHERE status='queued' ORDER BY id LIMIT 1")
    if (!job) return
    const [claimed] = await pool.execute(`UPDATE photo_studio_jobs SET status='processing',started_at=UTC_TIMESTAMP()
      WHERE id=? AND status='queued'`, [job.id])
    if (!claimed.affectedRows) continue
    const [[input]] = await pool.execute('SELECT source,preset FROM photo_studio_jobs WHERE id=?', [job.id])
    let result = null
    try {
      result = await editPortrait(settings, input.source, input.preset)
    } catch (error) {
      console.error('Photo Studio edit failed', { job: job.id, status: error.status || error.name })
    }
    await pool.execute(`UPDATE photo_studio_jobs SET status=?,source=NULL,result=?
      WHERE id=? AND status='processing'`, [result ? 'ready' : 'failed', result, job.id])
  }
}

module.exports = { presets, processStudioJobs }
