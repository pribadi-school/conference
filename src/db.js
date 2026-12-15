const mysql = require('mysql2/promise')
const { database } = require('./config')

function createPool(options = database()) {
  const pool = mysql.createPool(options)
  pool.on('connection', conn => conn.query("SET time_zone = '+00:00'"))
  return pool
}

async function transaction(pool, work) {
  const db = await pool.getConnection()
  try {
    await db.beginTransaction()
    const result = await work(db)
    await db.commit()
    return result
  } catch (error) {
    await db.rollback()
    throw error
  } finally {
    db.release()
  }
}

async function run(task) {
  const pool = createPool()
  try { await task(pool) } finally { await pool.end() }
}

function cli(task) {
  run(task).catch(error => {
    console.error(error.code || error.message)
    process.exitCode = 1
  })
}
module.exports = { createPool, transaction, cli }
