'use strict'

function createHero(T, scene) {
  const group = new T.Group()
  scene.add(group)

  const ringMaterial = new T.MeshPhysicalMaterial({
    color: 0x2f7fe0, metalness: 0.35, roughness: 0.18, clearcoat: 1,
    clearcoatRoughness: 0.1, emissive: 0x0a2a6a, emissiveIntensity: 0.6, transparent: true
  })
  const ring = new T.Mesh(new T.TorusGeometry(2.7, 0.34, 32, 5), ringMaterial)
  ring.rotation.z = Math.PI / 2
  group.add(ring)

  const haloMaterial = new T.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.45 })
  const halo = new T.Mesh(new T.TorusGeometry(3.7, 0.018, 8, 5), haloMaterial)
  const outerHalo = new T.Mesh(halo.geometry, haloMaterial.clone())
  halo.rotation.z = outerHalo.rotation.z = Math.PI / 2
  outerHalo.scale.setScalar(1.32)
  group.add(halo, outerHalo)

  const ballMaterial = new T.MeshPhysicalMaterial({
    color: 0xc8102e, roughness: 0.2, clearcoat: 1, emissive: 0x3a0008,
    emissiveIntensity: 0.5, transparent: true
  })
  const ball = new T.Mesh(new T.SphereGeometry(0.62, 64, 64), ballMaterial)
  group.add(ball)

  scene.add(new T.AmbientLight(0x6688cc, 0.7))
  const key = new T.DirectionalLight(0xffffff, 1.6)
  const rim = new T.PointLight(0x5bb4ff, 60, 30)
  const warm = new T.PointLight(0xff5a6e, 12, 12)
  key.position.set(5, 6, 8)
  rim.position.set(-5, -3, 4)
  warm.position.set(2, 3, 3)
  scene.add(key, rim, warm)

  return (seconds, scroll, wide) => {
    const opacity = 1 - scroll
    group.visible = opacity > 0.01
    if (!group.visible) return

    group.position.set(wide ? 3.3 : 1.6, (wide ? 0 : 1.4) + scroll * 2.5, 0)
    group.scale.setScalar((wide ? 1 : 0.7) * (1 - scroll * 0.25))
    ringMaterial.opacity = ballMaterial.opacity = opacity
    haloMaterial.opacity = opacity * 0.45
    outerHalo.material.opacity = opacity * 0.18
    group.rotation.y = Math.sin(seconds * 0.25) * 0.5
    group.rotation.x = -0.08 + Math.sin(seconds * 0.18) * 0.12
    ring.rotation.x = Math.sin(seconds * 0.3) * 0.15
    halo.rotation.y = seconds * 0.12
    outerHalo.rotation.x = seconds * 0.08
    ball.position.set(Math.sin(seconds * 0.5) * 0.25, 0.15 + Math.sin(seconds * 0.8) * 0.25,
      Math.cos(seconds * 0.5) * 0.4)
  }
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
  const renderer = new T.WebGLRenderer({ canvas, antialias: hasHero, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, hasHero ? 2 : 1.5))

  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(38, 1, 0.1, 100)
  camera.position.z = 11
  const dust = createDust(T, hasHero ? 2400 : 1600)
  scene.add(dust)
  const updateHero = hasHero ? createHero(T, scene) : null

  const start = performance.now()
  let frame
  let contextLost = false
  let width, height

  function render(now) {
    const seconds = (now - start) / 1000
    const scroll = Math.max(0, window.scrollY)
    dust.rotation.y = seconds * 0.02 + (hasHero ? scroll * 0.00015 : 0)
    dust.rotation.x = Math.sin(seconds * 0.05) * 0.1
    updateHero?.(seconds, Math.min(1, scroll / Math.max(1, height * 0.85)), width > 900)
    renderer.render(scene, camera)
  }

  function animate(now) {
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
