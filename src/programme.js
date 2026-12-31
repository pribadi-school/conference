const languages = { EN: 'English', ID: 'Bahasa Indonesia', 'EN/ID': 'Mixed' }
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday']

function initials(name) {
  return name.split(',')[0].replace(/^Dr\.\s*/, '').trim().split(/\s+/)
    .slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase()
}

function makeSpeaker(row) {
  const name = row.display_name || 'Speaker to be announced'
  return {
    name, ini: row.display_name ? initials(name) : '?',
    role: row.speaker_role || '', bio: row.bio || 'Speaker bio will be published soon.',
    photo: row.photo_key ? '/speakers/' + row.speaker_id + '/photo' : null
  }
}

async function programme(pool, userId, picks = []) {
  const [records] = await pool.execute(
    `SELECT s.id,s.kind,slot.day_id AS day,
        CONCAT(TIME_FORMAT(slot.starts_wib,'%H.%i'),'–',TIME_FORMAT(slot.ends_wib,'%H.%i')) AS time,
        pub.title,pub.abstract_text,pub.language_code,
        sp.speaker_id,sp.display_name,sp.speaker_role,sp.bio,sp.photo_key,
        plan.session_id IS NOT NULL AS picked,att.session_id IS NOT NULL AS attended
      FROM programme_slots slot JOIN sessions s ON s.slot_id=slot.id
      LEFT JOIN published_sessions pub ON s.id=pub.session_id
      LEFT JOIN session_speakers link ON link.session_id=s.id
        AND NOT EXISTS (SELECT 1 FROM removed_speakers removed WHERE removed.speaker_id=link.speaker_id)
      LEFT JOIN published_speakers sp ON sp.speaker_id=link.speaker_id
      LEFT JOIN plans plan ON plan.session_id=s.id AND plan.user_id=?
      LEFT JOIN attendance att ON att.session_id=s.id AND att.user_id=?
      ORDER BY slot.day_id,slot.starts_wib,link.position_no`, [userId, userId])
  const events = new Map()
  let number = 0
  for (const row of records) {
    const isKeynote = row.kind === 'keynote'
    if (!events.has(row.id)) {
      const meta = isKeynote ? 'Keynote' : 'Session ' + (++number)
      events.set(row.id, {
        id: row.id, day: row.day, time: row.time, isKeynote, meta,
        title: row.title || (isKeynote ? 'Keynote' : 'Session') + ' title to be announced',
        abstract: row.abstract_text || 'The abstract will be published soon.',
        lang: row.language_code, langFull: languages[row.language_code],
        picked: isKeynote || Boolean(userId ? row.picked : picks.includes(row.id)),
        attended: Boolean(row.attended), people: []
      })
    }
    events.get(row.id).people.push(makeSpeaker(row))
  }
  const rows = Array.from(events.values())
  for (const event of rows) {
    event.speaker = event.people.map(p => p.name).join(' & ')
    event.badge = event.meta + (event.people.length > 1 ? ' · Duo' : '')
  }
  return rows
}

function planNote(tabs, keynotesShown = true) {
  const short = tabs.filter(t => t.picked < 5)
  if (!short.length) return 'Every day has 5+ planned sessions.'
  const missing = short.map(t => 5 - t.picked)
  const lead = keynotesShown && short.every(t => t.keynote) ? 'Keynotes added. ' : ''
  if (short.length === tabs.length && missing.every(n => n === missing[0])) return lead + 'Pick ' + missing[0] + ' more on each day.'
  return lead + 'Still to pick: ' + short.map((t, i) => t.label + ' (' + missing[i] + ')').join(', ') + '.'
}

function summary(rows, keynotesShown) {
  const tabs = days.map((weekday, i) => {
    const day = i + 1
    const sessions = rows.filter(r => r.day === day)
    const picked = sessions.filter(s => s.picked).length
    const attended = sessions.filter(s => s.attended).length
    const keynote = sessions.find(s => s.isKeynote)
    return { day, weekday, label: 'Day ' + day, date: weekday.slice(0, 3) + ', ' + day + ' Feb',
      sessions, picked, attended, keynote, complete: attended >= 5 && keynote?.attended }
  })
  return { tabs, planCount: rows.filter(r => r.picked).length,
    planNote: planNote(tabs, keynotesShown),
    totalAtt: rows.filter(r => r.attended).length,
    dayRings: tabs.map(t => ({
      label: t.label, v: Math.min(t.attended, 5) + '/5', off: 163.4 * (1 - Math.min(t.attended, 5) / 5),
      color: t.complete ? '#22A06B' : '#2F8CFF', note: t.keynote?.attended ? 'Keynote attended' : 'Keynote needed',
      aria: t.label + ', ' + t.attended + ' of 5 sessions attended'
    })) }
}

function schedule(tab) {
  const pause = (time, title) => ({ time, title, isPause: true })
  const events = tab.sessions.slice()
  const afterLunch = events.findIndex(r => r.time.startsWith('13.00'))
  if (afterLunch !== -1) events.splice(afterLunch, 0, pause('12.00–13.00', 'Lunch break'))
  return [pause('09.00–09.15', 'Opening'), ...events, pause('15.55–16.05', 'Closing of the day')]
}

async function savePick(db, userId, id) {
  await db.execute(`INSERT INTO plans (user_id,session_id)
    SELECT ?,id FROM sessions WHERE id=? AND kind='session' AND slot_id IS NOT NULL
    ON DUPLICATE KEY UPDATE user_id=?`, [userId, id, userId])
}

module.exports = { programme, summary, schedule, savePick, initials, languages }
