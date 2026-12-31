# Landing Page Upgrade Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tilting cards, four usability fixes and a scroll-driven particle background on the public landing page.

**Architecture:** Two small browser scripts (`tilt.js`, `field.js`) keep their maths in pure functions that Node can test. Layout fixes are CSS scoped under `.landing`. The only server change is the sentence built by `summary()`.

**Tech Stack:** Express 5, EJS, plain CSS and JavaScript, the Three.js already in `public/vendor`, `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-28-landing-page-design.md`

## Global Constraints

- No database, schema or data changes. No new libraries. No code or assets copied from the NOVA page.
- Only the landing page changes. Participant, speaker and committee pages must look and behave as before. `.tilt` is also used by the committee dashboard, so every new style starts with `.landing`.
- Reduced motion: nothing tilts or moves.
- Do not commit, push or deploy unless the user asks. If they do, work on a branch `landing-page-upgrade`, not `main`.
- Baseline `npm test` before any change: 13 tests, 8 pass, 5 skipped, 0 fail.

## Running it locally

From `C:\Users\USER\Documents\Claude PDCS 2027`: the database is MariaDB on port 3307 (start it only if `http://localhost:3217/healthz` does not answer `{"status":"ok"}`):

```powershell
& "C:\Program Files\MariaDB 13.1\bin\mariadbd.exe" --defaults-file="$PWD\conference\tmp\mariadb\my.ini" --bind-address=127.0.0.1 --port=3307 --console
```

The site is the preview server named `conference` (`.claude/launch.json`). Port 3306 belongs to another project; leave it alone. A blank hero in a preview screenshot can be the tab pausing animations: wait and capture again before treating it as a bug.

## Review Focus

- Fewer than four keynotes, or the programme not published: no script error, no stretched or broken cards.
- Touch-screen laptop: a finger tap must not leave a card stuck at an angle.
- Opening `/#programme` or reloading half-way down: the background shows the right shape at once.
- Window resized, device rotated or programme day switched: shapes still change at the right sections.
- No WebGL, or a graphics error: the still sky stays and the page works.

## Files

| File | Responsibility |
|---|---|
| `src/programme.js` | Certificate sentence |
| `public/main.css` | Layout, sticky day buttons, small details, tilt look |
| `public/conference.js` | Sticky day buttons behaviour |
| `public/tilt.js` (new) | Pointer tilt |
| `public/field.js` (new) | Particle shapes, scroll mix, dot material |
| `public/scene.js` | Drives the field on the landing page |
| `views/main.ejs`, `views/particle-sky.ejs` | Markup and script tags |
| `test/landing.test.js`, `test/field.test.js` (new) | Tests for the pure functions |

---

# Stage 1: tilt cards and fixes

### Task 1: Certificate sentence

**Files:** Modify `src/programme.js` (`summary`). Create `test/landing.test.js`.

**Interfaces:** Produces `planNote` (string) on the object `summary(rows)` returns. Name and shape unchanged.

- [ ] **Step 1: Write the failing test**

```js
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
```

- [ ] **Step 2:** Run `npm test`. Expected: this test FAILS (actual text starts "Need 4+ sessions on").
- [ ] **Step 3:** In `summary`, build `planNote` from the short days (`picked < 5`, missing = `5 - picked`):
  - none short: `Every day has 5+ planned sessions.`
  - all four short by the same number N: `Pick N more on each day.`
  - otherwise: `Still to pick: Day 1 (2), Day 3 (4).`
  - prefix `Keynotes added. ` when at least one day is short and every short day has a keynote.
- [ ] **Step 4:** Run `npm test`. Expected: 14 tests, 9 pass, 5 skipped.

### Task 2: Card layout and small details

**Files:** Modify `public/main.css`.

- [ ] **Step 1:** Keynotes: `.keynote-grid` has 4 equal columns; 2 columns at `max-width:1099px`; 1 column at `max-width:600px`.
- [ ] **Step 2:** Steps: `.join-steps` has 5 equal columns from `min-width:1100px` with a 2px line across each gap; below that, one column with a line down the left side. Draw lines with pseudo-elements on `.step` (the list item), never on `.step-card`, so they do not tilt.
- [ ] **Step 3:** `.landing h1, .landing h2 { text-wrap: balance }`.
- [ ] **Step 4:** `.landing .bio-link` gets padding with matching negative margin so its box is at least 44px tall and the layout does not move.
- [ ] **Step 5:** Hide `.landing .dots` at `max-width:1279px`.
- [ ] **Step 6: Verify** at 375, 1024 and 1440px wide. Expected: keynotes 1, 2, 4 per row; steps 1, 1, 5 per row; `document.querySelector('.bio-link').getBoundingClientRect().height >= 44`; no dots below 1280px; no horizontal scroll.

### Task 3: Day buttons stay visible

**Files:** Modify `public/main.css`, `public/conference.js` (`programme`).

**Interfaces:** Produces CSS variable `--header-h` on `.landing`, the header's height in px.

- [ ] **Step 1:** `.landing .day-tabs`: `position:sticky; top:var(--header-h,76px); z-index:10`, solid `#050e24` background with 8px vertical padding so rows do not show through.
- [ ] **Step 2:** At `max-width:520px`, `.landing .day-tabs` is 4 columns (replaces the 2-column rule) with smaller padding and font; each button stays at least 44px tall and dates do not wrap.
- [ ] **Step 3:** In `programme()`, only when `landing` exists: set `--header-h` from `header.offsetHeight` on load and resize. In the tab `onclick`, if the buttons were stuck (their top was at `--header-h`), scroll so the chosen panel starts just below them. Search and language filters must not scroll the page.
- [ ] **Step 4: Verify** at 375 and 1440px: scroll half-way into the programme, buttons sit under the top bar; choose Day 3, its first row is visible below the buttons; arrow keys still switch days; `/participant/programme` is unchanged.

### Task 4: Tilt

**Files:** Create `public/tilt.js`. Modify `views/main.ejs`, `public/main.css`, `test/landing.test.js`.

**Interfaces:** `tilt.js` is an IIFE that also sets `module.exports` when `module` exists:
- `tiltAngles(x, y, width, height, max) -> { rx, ry, mx, my }`. `x`, `y` are pointer offsets inside the card. `rx`, `ry` in degrees, clamped to ±max; `mx`, `my` in percent.
- `tiltAllowed({ hover, fine, reduced, pointerType }) -> boolean`.

- [ ] **Step 1: Write the failing test** (append to `test/landing.test.js`)

```js
const { tiltAngles, tiltAllowed } = require('../public/tilt')

test('a card faces the pointer and never exceeds its limit', () => {
  assert.deepEqual(tiltAngles(100, 50, 200, 100, 6), { rx: 0, ry: 0, mx: 50, my: 50 })
  assert.deepEqual(tiltAngles(200, 100, 200, 100, 6), { rx: -6, ry: 6, mx: 100, my: 100 })
  assert.deepEqual(tiltAngles(900, -900, 200, 100, 4), { rx: 4, ry: 4, mx: 100, my: 0 })
  assert.deepEqual(tiltAngles(0, 0, 0, 0, 6), { rx: 0, ry: 0, mx: 50, my: 50 })
})

test('only a mouse tilts cards, and never with reduced motion', () => {
  const mouse = { hover: true, fine: true, reduced: false, pointerType: 'mouse' }
  assert.equal(tiltAllowed(mouse), true)
  assert.equal(tiltAllowed({ ...mouse, pointerType: 'touch' }), false)
  assert.equal(tiltAllowed({ ...mouse, reduced: true }), false)
  assert.equal(tiltAllowed({ ...mouse, hover: false }), false)
})
```

Return `0`, not `-0`, or `deepEqual` fails.

- [ ] **Step 2:** Run `npm test`. Expected: FAIL, cannot find `../public/tilt`.
- [ ] **Step 3:** Write the two functions. Then, when `document` exists, bind every `.landing .tilt`: on `pointermove`, if allowed (`(hover: hover)`, `(pointer: fine)`, `(prefers-reduced-motion: reduce)` read at that moment), set `--rx`, `--ry`, `--mx`, `--my` and class `is-tilting`; on `pointerleave` and `pointercancel`, remove the class. Limit comes from `data-tilt`, default 6.
- [ ] **Step 4:** In `main.ejs`: load `tilt.js` with `defer` through `asset()`. Keep `.tilt` on keynote and step cards. Add `tilt` and `data-tilt="4"` to `.plan-summary`. Wrap the certificate in `<div class="certificate-wrap rv">` and change the inner element to `class="certificate tilt" data-tilt="2"`; move its 28px top margin to the wrapper.
- [ ] **Step 5:** In `main.css`: `.landing .tilt` is `position:relative` with `transition:transform .4s ease`; `.is-tilting` applies `perspective(900px) rotateX(var(--rx)) rotateY(var(--ry))` with a `.08s` transition; a `::after` radial light at `--mx --my`, `rgba(159,208,255,.18)` fading to clear at 60%, `pointer-events:none`, visible only while tilting.
- [ ] **Step 6:** Run `npm test`. Expected: 16 tests, 11 pass, 5 skipped.
- [ ] **Step 7: Verify** with the mouse: four card types tilt and settle flat on leave; "View bio" and speaker names still open the dialog; with reduced motion emulated nothing tilts; `/admin` metric cards are unchanged in source (`git diff` shows no admin file).

**Stage 1 checkpoint:** show the user before starting Stage 2.

---

# Stage 2: particle background

### Task 5: Shapes and scroll mix

**Files:** Create `public/field.js`, `test/field.test.js`.

**Interfaces:** IIFE setting `window.PdscField` in the browser and `module.exports` in Node:
- `buildShape(name, count, random = Math.random) -> Float32Array(count * 3)`, name `'sphere' | 'pentagon' | 'wave' | 'ring'`.
- `weightsAt(scrollY, viewport, anchors) -> [sphere, pentagon, wave, ring]`. `anchors = [{ name, top }]` sorted by `top`. Between two anchors, the blend runs linearly from `max(current.top, next.top - viewport)` to `next.top`, so short sections do not make the dots jump.

- [ ] **Step 1: Write the failing test**

```js
const test = require('node:test')
const assert = require('node:assert/strict')
const { buildShape, weightsAt } = require('../public/field')

const points = a => Array.from({ length: a.length / 3 }, (_, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]])

test('shapes have the sizes the page relies on', () => {
  for (const name of ['sphere', 'pentagon', 'wave', 'ring']) {
    const a = buildShape(name, 2000)
    assert.equal(a.length, 6000)
    assert.ok(a.every(Number.isFinite))
  }
  assert.ok(points(buildShape('sphere', 2000)).every(p => Math.hypot(...p) > 2.3 && Math.hypot(...p) < 3.1))
  assert.ok(points(buildShape('ring', 2000)).every(([x, y]) => Math.hypot(x, y) > 2.8))
})

test('the first half of the dots still draws the whole pentagon', () => {
  const half = points(buildShape('pentagon', 4000)).slice(0, 2000)
  const sides = new Set(half.map(([x, y]) => Math.floor(((Math.atan2(y, x) * 180 / Math.PI + 270) % 360) / 72)))
  assert.equal(sides.size, 5)
})

test('scroll position picks and blends shapes', () => {
  const anchors = [{ name: 'sphere', top: 0 }, { name: 'pentagon', top: 1000 },
    { name: 'wave', top: 2000 }, { name: 'ring', top: 5000 }]
  assert.deepEqual(weightsAt(0, 800, anchors), [1, 0, 0, 0])
  assert.deepEqual(weightsAt(600, 800, anchors), [0.5, 0.5, 0, 0])
  assert.deepEqual(weightsAt(3000, 800, anchors), [0, 0, 1, 0])
  assert.deepEqual(weightsAt(9000, 800, anchors), [0, 0, 0, 1])
  assert.deepEqual(weightsAt(100, 800, []), [1, 0, 0, 0])
  assert.deepEqual(weightsAt(250, 800, [{ name: 'sphere', top: 0 }, { name: 'pentagon', top: 500 }]), [0.5, 0.5, 0, 0])
})
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL, cannot find `../public/field`.
- [ ] **Step 3:** Implement. Units match the camera in `scene.js` (z 11, fov 38, half height about 3.8). Sphere radius 2.7 with slight noise. Pentagon circumradius 2.7, one corner at the top, side chosen at random per dot. Wave spans x -9 to 9, gently folded, below centre. Ring radius 3 to 5, denser at the inner edge.
- [ ] **Step 4:** Run `npm test`. Expected: 19 tests, 14 pass, 5 skipped.

### Task 6: Draw the field

**Files:** Modify `public/field.js`, `public/scene.js`, `views/particle-sky.ejs`.

**Interfaces:**
- Consumes `buildShape`, `weightsAt`.
- Produces `window.PdscField.createField(T, count) -> { points, update(seconds, weights, pointer, width), setCount(n) }`. `pointer` is `{ x, y }` in world units or `null`.

- [ ] **Step 1:** `createField`: one `THREE.Points` with a `ShaderMaterial` (additive blending, no depth write), one position attribute per shape and a `uWeights` vec4. Colour runs `#2f8cff` to `#7b4dff` to `#c8102e` with height. Dots near `pointer` move away a little.
- [ ] **Step 2:** Opacity is the weighted mix of sphere .9, pentagon .4, wave .25, ring .45. Width above 900px: sphere and pentagon centred at x 3.3, clear of the headline. At 900px or less: centred, raised, sphere opacity .35. Wave and ring are centred at any width.
- [ ] **Step 3:** In `particle-sky.ejs`, when `hero` is set, load `field.js` with `defer` before `scene.js`.
- [ ] **Step 4:** In `scene.js`: delete `createHero`; when `hasHero`, add the field (20000 dots) and keep the existing dust. Anchors are `#top` sphere, `#about` pentagon, `#keynotes` wave, `#how` ring; skip missing ones; recompute on resize of the canvas and of `.landing-content`. Pointer from mouse `pointermove` only. Keep every current off-switch in `loadScene` as it is.
- [ ] **Step 5:** If the average of the first 90 frame times is over 22ms, halve the count with `setCount` (uses `setDrawRange`), repeating down to 5000.
- [ ] **Step 6: Verify** at 1440 and 1024px: sphere, pentagon, wave, ring appear at their sections; text is readable over each; `/#programme` loads straight into the wave; console has no errors or shader warnings. At 375px and with reduced motion: still sky only. `/login` keeps its current dust.

### Task 7: Final check

- [ ] **Step 1:** Run `npm test`. Expected: 19 tests, 14 pass, 5 skipped, 0 fail.
- [ ] **Step 2:** Screenshot the whole landing page at 375, 1024 and 1440px: no lonely cards, overlaps or unreadable text.
- [ ] **Step 3:** Work through each Review Focus line in the browser.
- [ ] **Step 4:** `git status`: only the files in the table above, plus `docs/`.
