'use strict'

{
  const root = document.documentElement
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  if (!motion.matches && Element.prototype.animate) {
    root.classList.add('portal-entry-enabled', 'portal-entry-active')
    document.addEventListener('DOMContentLoaded', openDashboard, { once: true })
  }

  function openDashboard() {
    const shell = document.querySelector('.workspace')
    const sidebar = shell.querySelector('.sidebar')
    const content = shell.querySelector('.content-column')
    const splash = document.querySelector('.portal-entry-screen')
    if (document.hidden || motion.matches) {
      root.classList.remove('portal-entry-active')
      return
    }

    const desktop = sidebar.getClientRects().length > 0
    const menu = desktop ? sidebar.cloneNode(true) : null
    if (menu) {
      menu.classList.remove('side')
      menu.classList.add('portal-entry-menu')
      menu.inert = true
      menu.setAttribute('aria-hidden', 'true')
      shell.append(menu)
    }

    const controller = new AbortController()
    const options = { signal: controller.signal }
    const animations = []
    const easing = 'cubic-bezier(.22,.78,.25,1)'
    root.classList.add('portal-entry-running')
    const hold = setTimeout(run, 260)
    const timeout = setTimeout(finish, 2800)

    function finish() {
      if (controller.signal.aborted) return
      controller.abort()
      clearTimeout(hold)
      clearTimeout(timeout)
      root.classList.remove('portal-entry-active', 'portal-entry-running', 'portal-entry-flipping',
        'portal-entry-opening', 'portal-entry-open')
      menu?.remove()
      for (const animation of animations) animation.cancel()
    }

    function animate(element, keyframes, duration, delay = 0) {
      const animation = element.animate(keyframes, { duration, delay, easing, fill: 'both' })
      animations.push(animation)
      return animation.finished
    }

    async function run() {
      try {
        root.classList.add('portal-entry-flipping')
        if (menu) await animate(menu, [
          { opacity: 0, transform: 'translateX(-50%) perspective(1000px) rotateX(-35deg) translateY(16px)' },
          { opacity: 1, transform: 'translateX(-50%) perspective(1000px) rotateX(0)' }
        ], 610)

        root.classList.add('portal-entry-opening')
        const opening = [animate(content, [
          { clipPath: desktop ? 'inset(0 100% 0 0)' : 'inset(0 0 100% 0)', opacity: 0 },
          { clipPath: 'inset(0 0% 0 0)', opacity: 1 }
        ], 790)]
        if (menu) opening.push(animate(menu, [
          { left: '50%', transform: 'translateX(-50%)', opacity: 1 },
          { left: '0%', transform: 'translateX(0%)', opacity: 1 }
        ], 790))
        const blocks = [...content.querySelector('main.portal').children]
          .flatMap(block => block.matches('.metrics, .admin-charts') ? [...block.children] : [block]).slice(0, 8)
        const reveal = blocks.map((block, index) => animate(block, [
          { opacity: 0, transform: 'translateY(7px)' },
          { opacity: 1, transform: 'translateY(0)' }
        ], 270, 480 + index * 55))

        await Promise.all(opening)
        root.classList.add('portal-entry-open')
        if (menu) menu.hidden = true
        const brand = shell.querySelector(desktop ? '.sidebar-brand' : '.mobile-brand')
        await Promise.all([...reveal, animate(brand, [{ opacity: 0 }, { opacity: 1 }], 230)])
      } catch {
        // A skipped intro cancels any animations that are still running.
      } finally {
        finish()
      }
    }

    document.addEventListener('pointerdown', finish, options)
    document.addEventListener('focusin', finish, options)
    window.addEventListener('resize', finish, options)
    window.addEventListener('pagehide', finish, options)
    motion.addEventListener('change', finish, options)
  }
}
