'use strict'

{
  const host = document.querySelector('.portal-pet')
  const cat = host.querySelector('.pet-cat')
  const drawing = cat.querySelector('.pet-drawing')
  const workspace = document.querySelector('.workspace')
  const bubble = host.querySelector('.pet-bubble')
  const status = host.querySelector('.pet-status')
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const desktop = matchMedia('(min-width: 961px)')
  let x = innerWidth - 92, y = innerHeight - 115
  let move, drag, beat, messageTimer, lastPet = 0, stamps, revision = 0, audio
  let skipClick = false, previousPose, poseFade

  function place(nextX, nextY) {
    const area = desktop.matches ? workspace.getBoundingClientRect() : null
    const left = area ? area.left + 10 : 0
    const top = area ? area.top + 23 : 25
    const right = area ? area.right - 86 : document.documentElement.clientWidth - 76
    const bottom = area ? area.bottom - 73 : innerHeight - 74
    x = Math.max(left, Math.min(nextX, right))
    y = Math.max(top, Math.min(nextY, bottom))
    cat.style.transform = `translate3d(${x}px,${y}px,0)`
  }

  function stopMove() {
    if (!move) return
    const position = cat.getBoundingClientRect()
    move.cancel()
    move = null
    place(position.left, position.top)
  }

  function say(text) {
    bubble.textContent = text
    status.textContent = text
    clearTimeout(messageTimer)
    messageTimer = setTimeout(() => { bubble.textContent = '' }, 1600)
  }

  function pose(state, duration) {
    if (drag) return
    stopMove()
    clearTimeout(beat)
    changePose(state)
    beat = setTimeout(roam, duration)
  }

  function changePose(state) {
    if (cat.dataset.state === state) return
    const current = getComputedStyle(drawing)
    const frame = current.backgroundPosition
    const transform = current.transform
    const oldState = cat.dataset.state
    poseFade?.cancel()
    previousPose?.remove()
    cat.dataset.state = state
    if (!oldState || state === 'carried' || motion.matches) return

    const snapshot = document.createElement('span')
    snapshot.className = 'pet-previous'
    snapshot.style.backgroundPosition = frame
    snapshot.style.transform = transform
    drawing.after(snapshot)
    previousPose = snapshot
    const timing = { duration: 220, easing: 'ease-in-out' }
    poseFade = drawing.animate([{ opacity: 0 }, { opacity: 1 }], timing)
    const fadeOut = snapshot.animate([{ opacity: 1 }, { opacity: 0 }], timing)
    fadeOut.onfinish = () => snapshot.remove()
  }

  function roam() {
    if (document.hidden || motion.matches || drag) return
    if (getComputedStyle(host).visibility === 'hidden' || host.matches(':focus-within')) {
      beat = setTimeout(roam, 2400)
      return
    }
    const choice = Math.random()
    const happiness = Math.min((stamps || 0) / 8, 1)
    if (choice < .38) {
      const napChance = .15 - happiness * .08
      const state = choice < napChance ? 'nap' : choice < napChance + .11 ? 'roll' : stamps > 0 ? 'happy' : 'idle'
      pose(state, state === 'nap' ? 6200 : 3300)
      if (state === 'nap') say('Zzz')
      return
    }

    const targets = [...document.querySelectorAll('main.portal h1, main.portal .metric, .sidebar-nav [aria-current=page], .sidebar-nav .nav:hover')]
      .map(element => element.getBoundingClientRect())
      .filter(rect => rect.width && rect.top > 40 && rect.top < innerHeight - 150)
    const target = targets[Math.floor(Math.random() * targets.length)]
    const from = cat.style.transform
    const startX = x, startY = y
    place(target ? target.right + 7 : innerWidth * (.25 + Math.random() * .64),
      target ? target.top - 12 : innerHeight - 114)
    cat.style.setProperty('--pet-facing', x >= startX ? 1 : -1)
    changePose('walk')
    const duration = Math.max(540, Math.hypot(x - startX, y - startY) * 8.2)
    move = cat.animate([{ transform: from }, { transform: cat.style.transform }],
      { duration, easing: 'cubic-bezier(.3,.18,.72,.9)' })
    move.onfinish = () => {
      move = null
      pose(stamps > 0 && Math.random() < .2 + happiness * .65 ? 'happy' : 'idle', 3800)
    }
  }

  async function refreshStamps() {
    const current = ++revision
    try {
      const response = await fetch('/daily/stamps')
      if (!response.ok) return
      const { total } = await response.json()
      if (current !== revision || !Number.isSafeInteger(total)) return
      if (stamps !== undefined && total > stamps) {
        pose('happy', 1700)
        say(total - stamps === 1 ? 'A stamp! ฅ' : 'More stamps! ฅ')
      }
      stamps = total
    } catch {}
  }

  async function meow() {
    const Audio = window.AudioContext || window.webkitAudioContext
    if (!Audio) return
    try {
      audio ||= new Audio()
      await audio.resume()
      const now = audio.currentTime
      const voice = audio.createOscillator()
      const mouth = audio.createBiquadFilter()
      const volume = audio.createGain()
      voice.type = 'triangle'
      voice.frequency.setValueAtTime(370, now)
      voice.frequency.exponentialRampToValueAtTime(690, now + .13)
      voice.frequency.exponentialRampToValueAtTime(410, now + .36)
      mouth.type = 'bandpass'
      mouth.frequency.setValueAtTime(1100, now)
      mouth.frequency.exponentialRampToValueAtTime(520, now + .35)
      volume.gain.setValueAtTime(.001, now)
      volume.gain.exponentialRampToValueAtTime(.07, now + .1)
      volume.gain.exponentialRampToValueAtTime(.001, now + .4)
      voice.connect(mouth).connect(volume).connect(audio.destination)
      voice.start(now)
      voice.stop(now + .42)
    } catch {}
  }

  cat.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return
    stopMove()
    clearTimeout(beat)
    skipClick = false
    drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, x, y, moved: false }
    cat.setPointerCapture(event.pointerId)
  })
  cat.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return
    const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY
    if (Math.hypot(dx, dy) < 5 && !drag.moved) return
    drag.moved = true
    changePose('carried')
    place(drag.x + dx, drag.y + dy)
  })
  function putDown(event) {
    if (drag?.id !== event.pointerId) return
    skipClick = drag.moved
    drag = null
    pose('idle', 4800)
  }
  cat.addEventListener('pointerup', putDown)
  cat.addEventListener('pointercancel', putDown)
  cat.addEventListener('lostpointercapture', putDown)
  cat.addEventListener('click', event => {
    if (skipClick && event.detail) {
      skipClick = false
      return
    }
    pose(stamps > 0 ? 'happy' : 'pet', 2800)
    say('Meow!')
    void meow()
  })
  cat.addEventListener('keydown', event => {
    const offset = { ArrowLeft: [-22, 0], ArrowRight: [22, 0], ArrowUp: [0, -22], ArrowDown: [0, 22] }[event.key]
    if (!offset) return
    event.preventDefault()
    pose('idle', 4800)
    place(x + offset[0], y + offset[1])
  })
  document.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || drag || document.hidden || motion.matches) return
    const now = performance.now()
    if (now - lastPet < 2700 || getComputedStyle(host).visibility === 'hidden') return
    if (Math.hypot(event.clientX - x - 38, event.clientY - y - 30) < 64) {
      lastPet = now
      pose('pet', 2900)
      say('♥')
    }
  }, { passive: true })
  document.addEventListener('portal:page', event => {
    stopMove()
    pose('idle', 2300)
    if (event.detail === 'daily') void refreshStamps()
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(beat)
      stopMove()
    } else {
      pose('idle', 2000)
      void refreshStamps()
    }
  })
  motion.addEventListener('change', () => pose('idle', 1800))
  window.addEventListener('resize', () => { stopMove(); place(x, y) })
  place(x, y)
  cat.hidden = false
  pose('idle', 4600)
  void refreshStamps()
}
