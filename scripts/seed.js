const { readFile } = require('node:fs/promises')
const path = require('node:path')
const { cli, transaction } = require('../src/db')
const { lockRoster } = require('../src/speaker-roster')

async function seed(pool, filename = path.resolve(__dirname, '../data/sample.json'), { slotsOnly = false } = {}) {
  const data = JSON.parse(await readFile(filename, 'utf8'))
  if (data.days.length !== 4 || data.keynotes.length !== 4 || data.days.some(d => d.length !== 10)) {
    throw Error('Expected four days with one keynote and ten talks each')
  }
  return transaction(pool, async db => {
    await lockRoster(db)
    const [existing] = await db.query('SELECT id FROM conference_days LIMIT 1 FOR UPDATE')
    if (existing.length) {
      console.log('Programme already initialized. No changes made.')
      return
    }
    let session = 0
    const [[{lastSpeaker}]] = await db.query('SELECT COALESCE(MAX(id),0) AS lastSpeaker FROM speakers')
    let speaker = lastSpeaker
    for (const [day, talks] of data.days.entries()) {
      await db.execute('INSERT INTO conference_days VALUES (?,?)', [day + 1, '2027-02-0' + (day + 1)])
      const rows = [['09.15–10.00', ...data.keynotes[day]], ...talks]
      for (const [slot, [time, names, fields]] of rows.entries()) {
        const [start, end] = time.replaceAll('.', ':').split('–')
        session++
        await db.execute('INSERT INTO programme_slots VALUES (?,?,?,?)', [session, day + 1, start, end])
        await db.execute('INSERT INTO sessions (id,slot_id,kind) VALUES (?,?,?)',
          [session, session, slot === 0 ? 'keynote' : 'session'])
        if (slotsOnly) continue
        for (const [pos, name] of names.split(' & ').entries()) {
          speaker++
          await db.execute('INSERT INTO speakers (id,display_name,field) VALUES (?,?,?)',
            [speaker, name, fields.split(' · ')[pos] || fields])
          await db.execute('INSERT INTO session_speakers VALUES (?,?,?)', [session, speaker, pos + 1])
        }
      }
    }
    if (!slotsOnly && speaker - lastSpeaker !== 52) throw Error('Expected 48 session speakers and four keynotes')
    console.log(slotsOnly ? 'Seeded 4 days and 44 unassigned sessions' : 'Seeded 4 days, 44 events and 52 educators')
  })
}
if (require.main === module) {
  const input = process.argv[2]
  const slotsOnly = input === '--slots-only'
  cli(pool => seed(pool, slotsOnly ? undefined : input, { slotsOnly }))
}
module.exports = { seed }
