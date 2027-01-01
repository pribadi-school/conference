# Landing page upgrade: design

Date: 28 December 2026. Status: approved 28 December 2026. Nothing here is built yet.

## Why

Make the landing page stunning and easier to use before the conference opens on 1 February 2027.

## Goals

- Cards tilt toward the mouse.
- The background gets a particle effect in the spirit of https://smartduke.studio/demo/nova.
- Four usability fixes: certificate wording, card layout, day buttons, small details.

## Not in this work

- No database or schema changes. No data is edited.
- No photos. They need real files from the school; this can follow later.
- No changes to the participant, speaker or committee pages.
- No new libraries. No code or assets copied from the NOVA page.

It has failed if text becomes harder to read, the page stutters on an ordinary laptop, or a card can no longer be clicked.

## Stage 1: tilt cards and fixes

### 1. Tilt

| Card | Tilt at most |
|---|---|
| Keynote speaker cards | 6° |
| Five "How to join" step cards | 6° |
| "Your plan" box | 4° |
| "Conference certificate" panel | 2° (it is very wide) |

- A soft light follows the pointer across the card.
- The card eases back flat when the pointer leaves.
- Mouse or trackpad only. Phones, tablets and visitors with reduced motion see flat cards.
- Flat on purpose: countdown tiles, numbers strip, programme list, FAQ rows.
- Applies to the landing page only. The committee dashboard also uses the class `tilt` and must not change.
- The certificate panel already slides in on scroll. Its tilt goes on an inner or outer wrapper so the two movements do not clash.

### 2. Certificate wording

The "4 / 20 for certificate" number stays. Only the sentence under it changes. A day needs 5 sessions, keynote included.

| Situation | Sentence |
|---|---|
| All four days need the same number | "Keynotes added. Pick 4 more on each day." |
| Only some days are short, or the numbers differ | "Keynotes added. Still to pick: Day 1 (2), Day 3 (4)." |
| Every day has 5 or more | "Every day has 5+ planned sessions." |

If a short day has no keynote yet, leave out "Keynotes added." The sentence is built in `src/programme.js` (`summary`), so it also updates when a visitor adds or removes a session. Add a test for the three cases.

### 3. Card layout

- Keynotes: 4 across on wide screens, 2 × 2 on medium, 1 on phones. Never 3 + 1.
- Steps: 5 across on wide screens (about 1100px and up), joined by a line. Narrower screens show one column with the line down the side. Never 4 + 1.

### 4. Day buttons stay visible

- While the visitor is in the programme, the Day 1 to 4 buttons stick just below the top bar.
- On phones they become one compact row of four instead of 2 × 2, so they cover less of the screen.
- Choosing another day while stuck brings the start of that day's list into view.

### 5. Small details

- Headings balance their lines, so single words such as "want." do not drop alone.
- "View bio" gets a tap area at least 44px tall, with the same look.
- Side dots are hidden below 1280px wide, where they overlap cards. The top menu remains.

## Stage 2: particle background

This is the proposed option. It has not been chosen yet.

A cloud of glowing dots in blue, violet and red replaces the 3D ring and ball. It changes shape as the visitor scrolls:

| Where | Shape |
|---|---|
| Top | Dots loose across the screen; they gather into the conference logo (from `public/logo/pdsc-icon.png`, its own colours), right of the headline, when the mouse comes near that spot or the page scrolls. The logo holds for half a screen, then turns into the pentagon. Changed on 2026-12-28 from a sphere, at the owner's request. |
| About | Pentagon, like the conference ring |
| Keynotes and programme | Slow wave, faint |
| How to join to the end | Ring around a calm centre |

- Dots are dimmed wherever text sits over them.
- The pointer gently pushes nearby dots.
- Phones (600px and narrower), reduced motion and weak devices keep today's still sky.
- If the page runs slowly, it draws fewer dots.
- Only the landing page changes. Other pages keep their current dust.
- Uses the Three.js file already in the project, in `public/scene.js`.

## Approaches considered

**Tilt**

- Own small script (picked): no new dependency, full control of the light and limits.
- A tilt library: faster to add, but one more thing to maintain.
- Hover effect in CSS only: simplest, but cannot follow the pointer.

**Background**

- A. Sphere at the top only: smallest, but the effect ends after the first screen.
- B. Shapes through the whole scroll (proposed): closest to NOVA, most work, heaviest on old laptops.
- C. Recolour today's dust: light, but much less striking.

## How we will know it works

- `npm test` passes, including the new wording test. The database tests need a separate test database and are not part of this check.
- Screenshots at 375, 1024 and 1440px wide show no orphan cards, overlaps or unreadable text.
- Every button on a tilting card still works by mouse and keyboard.
- With reduced motion on, nothing tilts or moves.

## Left to the builder

Exact easing, glow strength, dot count and colour values within the brand blue and red.
