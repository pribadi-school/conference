// Opt in only on a clean, anonymized development database.
const { cli, transaction } = require('../src/db')
cli(pool => transaction(pool, async db => {
  if (process.env.NODE_ENV === 'production') throw Error('Development databases only')
  const [people] = await db.query('SELECT id,display_name,field FROM speakers')
  if (people.length !== 52 || people.some(p => !/^(Teacher|Keynote) \d+$/.test(p.display_name))) {
    throw Error('Run the anonymous seed on a clean development database first')
  }
  const [[existing]] = await db.query('SELECT (SELECT COUNT(*) FROM published_speakers)+(SELECT COUNT(*) FROM published_sessions) AS n')
  if (existing.n) throw Error('Publication records already exist')
  for (const person of people) {
    await db.execute('INSERT INTO published_speakers (speaker_id,display_name,speaker_role,bio) VALUES (?,?,?,?)',
      [person.id, person.display_name, person.field, 'Speaker bio will be published soon.'])
  }
  const [events] = await db.query("SELECT id FROM sessions WHERE kind='session' ORDER BY id")
  for (const [i, event] of events.entries()) {
    await db.execute('INSERT INTO published_sessions (session_id,title,abstract_text,language_code) VALUES (?,?,?,?)',
      [event.id, 'Session title to be announced', 'The abstract will be published soon.', ['EN','ID','EN/ID'][((i+1)*5+1)%3]])
  }
  await db.execute('INSERT INTO announcements (audience,title,body,pinned) VALUES (?,?,?,1),(?,?,?,0)',
    ['participants','Welcome to PDSC 2027','Thank you for registering. Session titles will appear in your programme as soon as speakers confirm them.',
      'all','How attendance works','Enter the code shown during each session under Watch live. Attend at least five sessions a day, including the keynote.'])
}))
