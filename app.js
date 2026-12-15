const { config } = require('./src/config')
const { createPool } = require('./src/db')
const { createApp } = require('./src/app')

const settings = config()
const pool = createPool()
const app = createApp(settings, pool)
const server = app.listen(settings.port, settings.production ? undefined : '127.0.0.1', () => {
  console.log('PDSC 2027 listening on port ' + settings.port)
})

function shutdown() {
  server.close(() => pool.end())
}
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
