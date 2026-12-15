const { createInterface } = require('node:readline/promises')
const { Writable } = require('node:stream')
const bcrypt = require('bcryptjs')
const { cli, transaction } = require('../src/db')
const { config } = require('../src/config')
const { access, audit } = require('../src/accounts')

async function readPin() {
  if (!process.stdin.isTTY) throw Error('Run from an interactive terminal')
  const muted = new Writable({ write(chunk, encoding, done) { done() } })
  const rl = createInterface({ input: process.stdin, output: muted, terminal: true })
  try {
    process.stdout.write('New PIN (6–12 digits, hidden) ')
    const first = await rl.question('')
    process.stdout.write('\nConfirm PIN ')
    const second = await rl.question('')
    if (!/^\d{6,12}$/.test(first) || first !== second) throw Error('PINs must match and contain 6–12 digits')
    return first
  } finally { rl.close(); process.stdout.write('\n') }
}

async function setPin(pool, email, admins, prompt = readPin) {
  const [rows] = await pool.execute('SELECT id FROM users WHERE email=?', [email])
  if (rows.length !== 1) throw Error('Expected one account. Sign in with Google first and check the address.')
  const { id } = rows[0]
  if (!(await access(pool, id, admins)).admin) throw Error('This account is not an admin')
  const hash = await bcrypt.hash(await prompt(), 12)
  await transaction(pool, async db => {
    await db.execute(
      'INSERT INTO admin_pins (user_id,pin_hash) VALUES (?,?) ON DUPLICATE KEY UPDATE pin_hash=?,version=version+1',
      [id, hash, hash])
    await audit(db, id, 'admin.pin.changed')
  })
  console.log('Admin PIN updated. Previous unlocks are invalid.')
}
if (require.main === module) cli(pool => setPin(pool, (process.argv[2] || '').toLowerCase(), config().admins))
module.exports = { setPin }
