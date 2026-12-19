'use strict'

{
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const root = document.documentElement
  if (!motion.matches && Element.prototype.animate) {
    root.classList.add('login-splash-enabled', 'login-splash-active')
    document.addEventListener('DOMContentLoaded', startLoginSplash, { once: true })
  }

  function startLoginSplash() {
    const splash = document.querySelector('.login-splash')
    const logo = splash?.querySelector('.brand-lockup')
    const target = document.querySelector('.login-brand > .brand-lockup')
    if (!logo || !target || document.hidden || motion.matches) {
      root.classList.remove('login-splash-active')
      return
    }

    const listeners = new AbortController()
    const options = { signal: listeners.signal }
    let flight
    root.classList.add('login-splash-running')
    const hold = setTimeout(() => {
      const from = logo.getBoundingClientRect()
      const to = target.getBoundingClientRect()
      if (!from.width || !to.width) {
        finish()
        return
      }

      root.classList.add('login-splash-leaving')
      flight = logo.animate([
        { transform: 'none' },
        { transform: `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(${to.width / from.width})` }
      ], { duration: 410, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'forwards' })
      flight.finished.then(finish, finish)
    }, 590)

    function finish() {
      listeners.abort()
      clearTimeout(hold)
      root.classList.remove('login-splash-active', 'login-splash-running', 'login-splash-leaving')
      flight?.cancel()
    }

    document.addEventListener('focusin', finish, options)
    splash.addEventListener('pointerdown', finish, options)
    window.addEventListener('resize', finish, options)
    window.addEventListener('pagehide', finish, options)
    motion.addEventListener('change', finish, options)
  }
}
