const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const sharp = require('sharp')
const hero = require('../src/hero-photos')

const temp = async t => {
  const uploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hero-'))
  t.after(() => fs.rm(uploadDir, { recursive: true, force: true }))
  return { uploadDir }
}
const png = () => sharp({ create: { width: 60, height: 90, channels: 4, background: { r: 9, g: 9, b: 9, alpha: 0 } } }).png().toBuffer()

test('the bundled portraits show until the committee changes them', async t => {
  assert.equal((await hero.list({})).length, 10)
  assert.equal((await hero.list(await temp(t))).length, 10)
})

test('uploads join the collage and split into two equal rows', async t => {
  const settings = await temp(t)
  await hero.add(settings, await Promise.all(Array.from({ length: 10 }, png)))
  const photos = await hero.list(settings)
  assert.equal(photos.length, 20)
  assert.deepEqual(hero.rows(photos).map(row => row.length), [10, 10])
})

test('an upload keeps its transparency and is stored as webp', async t => {
  const settings = await temp(t)
  await hero.add(settings, [await png()])
  const added = (await hero.list(settings)).at(-1)
  assert.match(added.id, hero.keyPattern)
  const meta = await sharp(await fs.readFile(path.join(hero.folder(settings), added.id))).metadata()
  assert.equal(meta.format, 'webp')
  assert.equal(meta.hasAlpha, true)
})

test('removing hides a bundled portrait and deletes an uploaded file', async t => {
  const settings = await temp(t)
  await hero.add(settings, [await png()])
  const { id } = (await hero.list(settings)).at(-1)
  await hero.remove(settings, id)
  await hero.remove(settings, 'collage-2')
  assert.equal((await hero.list(settings)).length, 9)
  await assert.rejects(fs.access(path.join(hero.folder(settings), id)))
})

test('a short row repeats its photos so the screen stays full', () => {
  const rows = hero.rows([{ id: 'a' }, { id: 'b' }, { id: 'c' }])
  assert.deepEqual(rows.map(row => row.map(p => p.id)), [['a', 'b', 'a', 'b', 'a', 'b'], ['c', 'c', 'c', 'c', 'c']])
})

test('rejects files that are not photos, too many photos and emptying the collage', async t => {
  const settings = await temp(t)
  await assert.rejects(hero.add(settings, [Buffer.from('not a photo')]), /readable/)
  await assert.rejects(hero.add(settings, await Promise.all(Array.from({ length: 31 }, png))), /40/)
  assert.equal((await hero.list(settings)).length, 10)
  for (const { id } of (await hero.list(settings)).slice(2)) await hero.remove(settings, id)
  await assert.rejects(hero.remove(settings, (await hero.list(settings))[0].id), /at least two/)
})
