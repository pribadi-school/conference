'use strict'

// Landing page: the section where each shape of the particle field takes over.
const SHAPES = [['#top', 'logo'], ['#about', 'pentagon'], ['#keynotes', 'wave'], ['#how', 'ring']]

function createLandingField(T, scene, pixelRatio, logoUrl) {
  const { createField, weightsAt, heroPlacement, nextCount, logoDots, gatherTarget } = window.PdscField
  const total = 20000
  let count = total
  const field = createField(T, count, pixelRatio)
  scene.add(field.points)
  loadLogo()
  let held = 0, drawn = 0
  let anchors = []
  let place = { wide: true, x: 3.3, y: 0, scale: 1 }
  let pointer = null
  let width = 0, height = 0
  let last = 0, spent = 0, frames = 0, settled = false

  window.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || !height) return
    const perPixel = 22 * Math.tan(19 * Math.PI / 180) / height
    pointer = { x: (event.clientX - width / 2) * perPixel, y: (height / 2 - event.clientY) * perPixel }
  }, { passive: true })
  document.documentElement.addEventListener('pointerleave', () => { pointer = null })

  // The dots copy the logo's shape and colours from the picture itself.
  function loadLogo() {
    const image = new Image()
    image.onload = () => {
      const picture = document.createElement('canvas')
      picture.width = 261
      picture.height = Math.round(261 * image.naturalHeight / image.naturalWidth)
      const context = picture.getContext('2d', { willReadFrequently: true })
      context.drawImage(image, 0, 0, picture.width, picture.height)
      const { data } = context.getImageData(0, 0, picture.width, picture.height)
      field.setLogo(logoDots(data, picture.width, picture.height, total))
    }
    image.src = logoUrl
  }

  function measure(nextWidth, nextHeight) {
    width = nextWidth
    height = nextHeight
    anchors = SHAPES.flatMap(([selector, name]) => {
      const section = document.querySelector(selector)
      return section ? [{ name, top: section.getBoundingClientRect().top + window.scrollY }] : []
    })
    let textRight = 0
    for (const element of document.querySelectorAll('.hero-heading, .countdown-note')) {
      const range = document.createRange()
      range.selectNodeContents(element)
      textRight = Math.max(textRight, range.getBoundingClientRect().right)
    }
    place = heroPlacement(width, height, textRight)
    const halfHeight = 11 * Math.tan(19 * Math.PI / 180)
    field.setView(halfHeight * width / height, halfHeight)
  }

  // A slow machine draws fewer dots. Long gaps are a hidden or paused tab, not slowness.
  function pace(now) {
    const delta = now - last
    last = now
    if (settled || delta <= 0 || delta > 500) return
    spent += delta
    if (++frames < 90) return
    const next = nextCount(count, spent / frames)
    settled = next === count
    count = next
    field.setCount(count)
    spent = frames = 0
  }

  function update(seconds, scrollY) {
    const target = gatherTarget(pointer, place, scrollY, height)
    held += (target - held) * (1 - Math.exp(-Math.max(0, seconds - drawn) * 4))
    drawn = seconds
    field.update(seconds, weightsAt(scrollY, height, anchors), pointer, place, held)
  }
  return { measure, pace, update }
}

function createDust(T, count) {
  const positions = new Float32Array(count * 3)
  for (let i = 0; i < positions.length; i += 3) {
    const radius = 4 + Math.random() * 13
    const azimuth = Math.random() * Math.PI * 2
    const polar = Math.acos(2 * Math.random() - 1)
    positions[i] = radius * Math.sin(polar) * Math.cos(azimuth)
    positions[i + 1] = radius * Math.sin(polar) * Math.sin(azimuth)
    positions[i + 2] = radius * Math.cos(polar) - 4
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  return new T.Points(geometry, new T.PointsMaterial({
    color: 0x9fd0ff, size: 0.045, transparent: true, opacity: 0.75, depthWrite: false
  }))
}

function initScene(canvas, motion) {
  const T = window.THREE
  const hasHero = canvas.hasAttribute('data-hero')
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, hasHero ? 2 : 1.5))

  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(38, 1, 0.1, 100)
  camera.position.z = 11
  const dust = createDust(T, hasHero ? 2400 : 1600)
  scene.add(dust)
  const field = hasHero && window.PdscField ? createLandingField(T, scene, renderer.getPixelRatio(), canvas.dataset.logo) : null

  const start = performance.now()
  let frame
  let contextLost = false
  let width, height

  function render(now) {
    const seconds = (now - start) / 1000
    const scroll = Math.max(0, window.scrollY)
    dust.rotation.y = seconds * 0.02 + (hasHero ? scroll * 0.00015 : 0)
    dust.rotation.x = Math.sin(seconds * 0.05) * 0.1
    field?.update(seconds, scroll)
    renderer.render(scene, camera)
  }

  function animate(now) {
    field?.pace(now)
    render(now)
    frame = requestAnimationFrame(animate)
  }

  function updateMotion() {
    cancelAnimationFrame(frame)
    const enabled = !motion.matches && !contextLost
    canvas.classList.toggle('has-particles', enabled)
    if (enabled && !document.hidden) frame = requestAnimationFrame(animate)
  }

  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (!width || !height || contextLost) return
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    field?.measure(width, height)
    render(performance.now())
  }

  canvas.addEventListener('webglcontextlost', () => {
    contextLost = true
    updateMotion()
  })
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false
    updateMotion()
    resize()
  })
  motion.addEventListener('change', updateMotion)
  document.addEventListener('visibilitychange', updateMotion)
  new ResizeObserver(resize).observe(canvas)
  if (field) {
    // Fonts and day switches move the sections without resizing the canvas.
    const content = document.querySelector('.landing-content')
    if (content) new ResizeObserver(() => { field.measure(width, height) }).observe(content)
    document.fonts?.ready.then(resize)
  }
  resize()
  updateMotion()
}

function loadScene() {
  const canvas = document.querySelector('#setCanvas')
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  if (!canvas || motion.matches || matchMedia('(max-width: 600px)').matches ||
      navigator.connection?.saveData || navigator.hardwareConcurrency <= 2 || navigator.deviceMemory <= 2) return

  function loadThree() {
    const script = document.createElement('script')
    script.src = canvas.dataset.three
    script.onload = () => {
      try { initScene(canvas, motion) }
      catch { canvas.hidden = true }
    }
    document.head.appendChild(script)
  }

  if (window.requestIdleCallback) requestIdleCallback(loadThree, { timeout: 1200 })
  else setTimeout(loadThree, 200)
}

loadScene()
