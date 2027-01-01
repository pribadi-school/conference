const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { createHash } = require('node:crypto')
const { pikoStyleHash } = require('../src/app')

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8')

// Piko adds its own <style>, which the security policy only allows by hash.
// After updating public/piko, put the hash from this failure into src/app.js.
test('the security policy allows the style Piko adds', () => {
  const source = read('public/piko/piko.js')
  const start = source.indexOf('css.textContent =') + 'css.textContent ='.length
  const css = vm.runInNewContext(source.slice(start, source.indexOf('document.head.appendChild(css)')))
  assert.equal(pikoStyleHash, "'sha256-" + createHash('sha256').update(css).digest('base64') + "'")
})

test('the dashboards load the new Piko for their role', () => {
  const page = read('views/participant.ejs')
  assert.match(page, /asset\('piko\/piko\.js'\).*data-role="<%= adminPortal \? 'admin' : speakerPortal \? 'speaker' : 'participant' %>"/)
  assert.doesNotMatch(page, /portal-pet/)
})
