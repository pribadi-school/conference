const test = require('node:test')
const assert = require('node:assert/strict')
const { summary } = require('../src/programme')

// counts = sessions picked per day, keynote included
const rows = (counts, keynote = true) => counts.flatMap((n, i) =>
  Array.from({ length: n }, (_, j) => ({ day: i + 1, isKeynote: keynote && j === 0, picked: true, attended: false })))
const note = (...args) => summary(rows(...args)).planNote

test('plan note says how many sessions are still to pick', () => {
  assert.equal(note([1, 1, 1, 1]), 'Keynotes added. Pick 4 more on each day.')
  assert.equal(note([3, 5, 1, 5]), 'Keynotes added. Still to pick: Day 1 (2), Day 3 (4).')
  assert.equal(note([3, 5, 5, 5]), 'Keynotes added. Still to pick: Day 1 (2).')
  assert.equal(note([5, 6, 5, 5]), 'Every day has 5+ planned sessions.')
  assert.equal(note([0, 0, 0, 0]), 'Pick 5 more on each day.')
})

const { tiltAngles, tiltAllowed, tiltLimit } = require('../public/tilt')

test('a card leans toward the pointer and never exceeds its limit', () => {
  assert.deepEqual(tiltAngles(100, 50, 200, 100, 6), { rx: 0, ry: 0, mx: 50, my: 50 })
  assert.deepEqual(tiltAngles(200, 100, 200, 100, 6), { rx: 6, ry: -6, mx: 100, my: 100 })
  assert.deepEqual(tiltAngles(900, -900, 200, 100, 4), { rx: -4, ry: -4, mx: 100, my: 0 })
  assert.deepEqual(tiltAngles(0, 0, 0, 0, 6), { rx: 0, ry: 0, mx: 50, my: 50 })
})

test('only a mouse tilts cards, and never with reduced motion', () => {
  const mouse = { hover: true, fine: true, reduced: false, pointerType: 'mouse' }
  assert.equal(tiltAllowed(mouse), true)
  assert.equal(tiltAllowed({ ...mouse, pointerType: 'touch' }), false)
  assert.equal(tiltAllowed({ ...mouse, reduced: true }), false)
  assert.equal(tiltAllowed({ ...mouse, hover: false }), false)
})

test('very wide cards tilt gently', () => {
  assert.equal(tiltLimit(6, 280), 6)
  assert.equal(tiltLimit(6, 930), 2)
  assert.equal(tiltLimit(2, 1100), 2)
})

test('plan note does not mention keynotes while they are hidden', () => {
  assert.equal(summary(rows([1, 1, 1, 1]), false).planNote, 'Pick 4 more on each day.')
  assert.equal(summary(rows([3, 5, 5, 5]), false).planNote, 'Still to pick: Day 1 (2).')
})
