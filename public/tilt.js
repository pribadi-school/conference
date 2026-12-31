'use strict'
// Landing page cards lean toward the mouse. Touch and reduced motion stay flat.
;(() => {
  const clamp = value => Math.max(-1, Math.min(1, value))

  function tiltAngles(x, y, width, height, max) {
    const nx = width ? clamp(x / width * 2 - 1) : 0
    const ny = height ? clamp(y / height * 2 - 1) : 0
    // The edge under the pointer rises, so it never slips out from under it.
    return { rx: ny * max, ry: 0 - nx * max, mx: (nx + 1) * 50, my: (ny + 1) * 50 }
  }

  // A wide card swings much further at the same angle.
  const tiltLimit = (max, width) => width > 600 ? Math.min(max, 2) : max

  function tiltAllowed({ hover, fine, reduced, pointerType }) {
    return Boolean(hover && fine && !reduced && pointerType === 'mouse')
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { tiltAngles, tiltAllowed, tiltLimit }
  if (typeof document === 'undefined') return

  const hover = matchMedia('(hover: hover)')
  const fine = matchMedia('(pointer: fine)')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')

  for (const card of document.querySelectorAll('.landing .tilt')) {
    const max = Number(card.dataset.tilt) || 6
    const rest = () => card.classList.remove('is-tilting')
    card.addEventListener('pointermove', event => {
      const allowed = tiltAllowed({
        hover: hover.matches, fine: fine.matches, reduced: reduced.matches, pointerType: event.pointerType
      })
      if (!allowed) return rest()
      const box = card.getBoundingClientRect()
      const { rx, ry, mx, my } = tiltAngles(event.clientX - box.left, event.clientY - box.top, box.width, box.height, tiltLimit(max, card.offsetWidth))
      card.style.setProperty('--rx', rx + 'deg')
      card.style.setProperty('--ry', ry + 'deg')
      card.style.setProperty('--mx', mx + '%')
      card.style.setProperty('--my', my + '%')
      card.classList.add('is-tilting')
    })
    card.addEventListener('pointerleave', rest)
    card.addEventListener('pointercancel', rest)
  }
})()
