const { config } = require('../src/config')
const { cli } = require('../src/db')
const { processStudioJobs } = require('../src/photo-studio-worker')

cli(pool => processStudioJobs(pool, config().photoStudio))
