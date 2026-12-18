const speakerRoles = ['Keynote Speaker','Speaker']

function speakerRole(value, isKeynote = false) {
  if (speakerRoles.includes(value)) return value
  return isKeynote ? 'Keynote Speaker' : 'Speaker'
}

async function lockRoster(db) {
  await db.execute(`INSERT INTO conference_settings VALUES ('roster_counter','0')
    ON DUPLICATE KEY UPDATE setting_key=setting_key`)
}

async function addRosterSpeaker(db, name, field = null) {
  const [[{ id }]] = await db.query('SELECT COALESCE(MAX(id),0)+1 AS id FROM speakers')
  await db.execute('INSERT INTO speakers (id,display_name,field) VALUES (?,?,?)',[id,name,field])
  return id
}

module.exports = { lockRoster, addRosterSpeaker, speakerRole, speakerRoles }
