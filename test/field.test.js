const test = require('node:test')
const assert = require('node:assert/strict')
const T = require('../public/vendor/three.min.js')
const { buildShape, weightsAt, heroPlacement, nextCount, createField, logoDots, gatherTarget } = require('../public/field')

const points = a => Array.from({ length: a.length / 3 }, (_, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]])

test('shapes have the sizes the page relies on', () => {
  for (const name of ['scatter', 'pentagon', 'wave', 'ring']) {
    const a = buildShape(name, 2000)
    assert.equal(a.length, 6000)
    assert.ok(a.every(Number.isFinite))
  }
  assert.ok(points(buildShape('scatter', 2000)).every(([x, y]) => Math.abs(x) <= 1 && Math.abs(y) <= 1))
  assert.ok(points(buildShape('ring', 2000)).every(([x, y]) => Math.hypot(x, y) > 2.8))
})

test('the first half of the dots still draws the whole pentagon', () => {
  const half = points(buildShape('pentagon', 4000)).slice(0, 2000)
  const sides = new Set(half.map(([x, y]) => Math.floor(((Math.atan2(y, x) * 180 / Math.PI + 270) % 360) / 72)))
  assert.equal(sides.size, 5)
})

test('scroll position picks and blends shapes', () => {
  const anchors = [{ name: 'logo', top: 0 }, { name: 'pentagon', top: 1000 },
    { name: 'wave', top: 2000 }, { name: 'ring', top: 5000 }]
  assert.deepEqual(weightsAt(0, 800, anchors), [1, 0, 0, 0])
  assert.deepEqual(weightsAt(3000, 800, anchors), [0, 0, 1, 0])
  assert.deepEqual(weightsAt(9000, 800, anchors), [0, 0, 0, 1])
  assert.deepEqual(weightsAt(100, 800, []), [1, 0, 0, 0])
})

test('the logo holds for half a screen before turning into the pentagon', () => {
  const anchors = [{ name: 'logo', top: 0 }, { name: 'pentagon', top: 1000 }]
  assert.deepEqual(weightsAt(400, 800, anchors), [1, 0, 0, 0])
  assert.deepEqual(weightsAt(700, 800, anchors), [0.5, 0.5, 0, 0])
  assert.deepEqual(weightsAt(1000, 800, anchors), [0, 1, 0, 0])
  // A section closer than that still gets its blend.
  assert.deepEqual(weightsAt(375, 800, [{ name: 'logo', top: 0 }, { name: 'pentagon', top: 500 }]), [0.5, 0.5, 0, 0])
})

test('dots gather when the cursor comes near the logo or the page scrolls', () => {
  const place = { wide: true, x: 3, y: 0, scale: 1 }
  const at = (dx, scrollY = 0) => gatherTarget(dx === null ? null : { x: 3 + dx, y: 0 }, place, scrollY, 800)
  assert.equal(at(null), 0)
  assert.equal(at(0), 1)
  assert.equal(at(-2.6), 1)
  assert.equal(at(-2.7 * 1.35).toFixed(2), '0.50')
  assert.equal(at(-6), 0)
  assert.equal(at(null, 120), 0.5)
  assert.equal(at(-6, 240), 1)
})

test('logo dots take their place and colour from the picture', () => {
  // 4 by 4: a red pixel top left, a blue one bottom right, the rest see-through.
  const pixels = new Uint8ClampedArray(64)
  pixels.set([255, 0, 0, 255], 0)
  pixels.set([0, 0, 255, 255], 60)
  const logo = logoDots(pixels, 4, 4, 200)
  const found = points(logo.positions).map(([x, y], i) => {
    const colour = points(logo.colors)[i].join()
    assert.ok(Math.abs(x) <= 2.9 && Math.abs(y) <= 2.9)
    if (colour === '1,0,0') assert.ok(x < 0 && y > 0)
    else assert.ok(colour === '0,0,1' && x > 0 && y < 0)
    return colour
  })
  assert.equal(new Set(found).size, 2)
  assert.equal(logoDots(new Uint8ClampedArray(64), 4, 4, 10), null)
})

test('the sphere stays clear of the headline', () => {
  const edges = (width, height, textRight) => {
    const place = heroPlacement(width, height, textRight)
    const perPixel = 2 * 11 * Math.tan(19 * Math.PI / 180) / height
    const radius = 2.7 * place.scale / perPixel
    const centre = width / 2 + place.x / perPixel
    return { left: centre - radius, right: centre + radius, scale: place.scale }
  }
  assert.ok(edges(1024, 768, 690).left >= 713.9)
  const wide = edges(1440, 900, 870)
  assert.ok(wide.left >= 893.9 && wide.right <= 1440.1 && wide.scale <= 1)
  assert.equal(edges(1024, 768, 1000).scale.toFixed(2), '0.55')
  assert.deepEqual(heroPlacement(800, 1000, 700), { wide: false, x: 0, y: 1.2, scale: 0.8 })
})

test('a slow page draws fewer dots, but never under 5000', () => {
  assert.equal(nextCount(20000, 30), 10000)
  assert.equal(nextCount(10000, 30), 5000)
  assert.equal(nextCount(5000, 30), 5000)
  assert.equal(nextCount(20000, 16), 20000)
})

test('the field holds every shape, gathers once the logo is in, and dims behind text', () => {
  const field = createField(T, 100)
  const { geometry, material } = field.points
  for (const name of ['position', 'aLogo', 'aLogoColor', 'aPentagon', 'aWave', 'aRing']) assert.equal(geometry.getAttribute(name).count, 100)
  const draw = (weights, wide, gather = 0) => {
    field.update(0, weights, null, { wide, x: 0, y: 0, scale: 1 }, gather)
    return Number(material.uniforms.uOpacity.value.toFixed(3))
  }
  // Without the picture there is nothing to gather into.
  assert.equal(draw([1, 0, 0, 0], true, 1), 0.5)
  assert.equal(material.uniforms.uGather.value, 0)
  field.setLogo(logoDots(new Uint8ClampedArray([255, 0, 0, 255]), 1, 1, 100))
  assert.equal(draw([1, 0, 0, 0], true, 1), 0.95)
  assert.equal(material.uniforms.uGather.value, 1)
  assert.equal(material.blending, T.NormalBlending)
  assert.equal(draw([0.5, 0.5, 0, 0], true, 1), 0.525)
  assert.equal(draw([0, 0, 1, 0], true), 0.25)
  assert.equal(material.blending, T.AdditiveBlending)
  assert.equal(draw([1, 0, 0, 0], false, 1), 0.35)
  field.setView(8, 4)
  assert.deepEqual([material.uniforms.uView.value.x, material.uniforms.uView.value.y], [8, 4])
  field.setCount(40)
  assert.equal(geometry.drawRange.count, 40)
})
