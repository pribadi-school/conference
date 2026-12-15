const { library } = require('./speaker-copy')
const defaults = {
  programme_public:'1', show_keynotes:'1', show_titles:'1', registration_open:'1',
  codes_enabled:'1', banner:'', signatory_one:'', signatory_two:''
}
async function conferenceSettings(db) {
  const [rows] = await db.execute('SELECT setting_key,setting_value FROM conference_settings')
  return { ...defaults, ...Object.fromEntries(rows.map(row => [row.setting_key,row.setting_value])) }
}

async function saveSettings(db, settings) {
  for (const [key,value] of Object.entries(settings)) {
    await db.execute(`INSERT INTO conference_settings(setting_key,setting_value) VALUES (?,?)
      ON DUPLICATE KEY UPDATE setting_value=?`,[key,value,value])
  }
}

async function resources(db) {
  const [rows] = await db.query('SELECT * FROM resource_overrides')
  const overrides = new Map(rows.map(row => [row.theme_id,row]))
  return library.map(([title,subtitle,refs,description],i) => {
    const row = overrides.get(i)
    return [title,subtitle,row?.references_json ?? refs,row?.description ?? description]
  })
}

module.exports = { conferenceSettings, saveSettings, resources }
