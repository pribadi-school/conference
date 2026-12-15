const fs = require('node:fs/promises')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { cli } = require('../src/db')

async function migrate(pool) {
  const db = await pool.getConnection()
  try {
    const [[{ locked }]] = await db.query("SELECT GET_LOCK(SHA2(CONCAT(DATABASE(),':migrate'),256),10) AS locked")
    if (!locked) throw Error('Another migration is in progress')
    await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (name VARCHAR(150) PRIMARY KEY, checksum CHAR(64) NOT NULL, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)')
    const dir = path.join(__dirname, '../migrations')
    for (const name of (await fs.readdir(dir)).filter(s => /^\d+_.*\.sql$/.test(s)).sort()) {
      const sql = await fs.readFile(path.join(dir, name), 'utf8')
      const checksum = createHash('sha256').update(sql).digest('hex')
      const [[previous]] = await db.execute('SELECT checksum FROM schema_migrations WHERE name=?', [name])
      if (previous && previous.checksum !== checksum) throw Error('Applied migration changed: ' + name)
      if (previous) continue
      // DDL commits implicitly. Use restartable statements ending on their own line.
      for (const statement of sql.split(/;[ \t]*(?:\r?\n|$)/)) {
        if (statement.trim()) await db.query(statement)
      }
      await db.execute('INSERT INTO schema_migrations (name,checksum) VALUES (?,?)', [name, checksum])
      console.log('Applied', name)
    }
  } finally {
    // Disconnect this dedicated connection to release its advisory lock even after errors.
    db.destroy()
  }
}
if (require.main === module) cli(migrate)
module.exports = { migrate }
