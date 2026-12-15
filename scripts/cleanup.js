const { cli } = require('../src/db')
cli(async pool => {
  const [result] = await pool.query('DELETE FROM web_sessions WHERE expires <= UNIX_TIMESTAMP()')
  console.log('Expired sessions removed', result.affectedRows)
})
