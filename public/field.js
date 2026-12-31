'use strict'
// Landing page particle field: one cloud of dots that takes a new shape at each section.
// World units match the camera in scene.js (z 11, fov 38).
;(() => {
  const HALF_HEIGHT = 11 * Math.tan(19 * Math.PI / 180)
  const RADIUS = 2.7
  const ORDER = ['logo', 'pentagon', 'wave', 'ring']
  // The first value is the gathered logo; loose dots sit behind the text, so they are fainter.
  const OPACITY = [0.95, 0.1, 0.25, 0.45]
  const LOOSE = 0.5
  const clamp = value => Math.max(0, Math.min(1, value))

  const shapes = {
    // Where a dot waits before the logo gathers, as a share of half the screen.
    scatter(random) {
      return [random() * 2 - 1, random() * 2 - 1, random() - 0.5]
    },
    // The conference mark: five sides, one corner at the top.
    pentagon(random) {
      const side = Math.floor(random() * 5)
      const along = random()
      const corner = n => {
        const angle = Math.PI / 2 + n * Math.PI * 2 / 5
        return [RADIUS * Math.cos(angle), RADIUS * Math.sin(angle)]
      }
      const [ax, ay] = corner(side)
      const [bx, by] = corner(side + 1)
      return [ax + (bx - ax) * along + (random() - 0.5) * 0.6,
        ay + (by - ay) * along + (random() - 0.5) * 0.6, (random() - 0.5) * 0.5]
    },
    wave(random) {
      const x = random() * 18 - 9
      const z = (random() - 0.5) * 6
      return [x, -1.5 + Math.sin(x * 0.7 + z * 0.5) * 0.7 + (random() - 0.5) * 0.25, z]
    },
    ring(random) {
      const around = random() * Math.PI * 2
      const radius = 3 + 2 * random() ** 2
      return [radius * Math.cos(around), radius * Math.sin(around), (random() - 0.5) * 0.6]
    }
  }

  // Every dot is placed at random, so drawing only the first part keeps the whole shape.
  function buildShape(name, count, random = Math.random) {
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) positions.set(shapes[name](random), i * 3)
    return positions
  }

  // A shape holds until the next section is close, then blends into the next shape.
  function weightsAt(scrollY, viewport, anchors) {
    const weights = [0, 0, 0, 0]
    if (!anchors.length) return [1, 0, 0, 0]
    let i = 0
    while (i + 1 < anchors.length && scrollY >= anchors[i + 1].top) i++
    const current = anchors[i]
    const next = anchors[i + 1]
    let mix = 0
    if (next) {
      let start = Math.max(current.top, next.top - viewport)
      // The logo stays whole for a while after the scroll that gathers it.
      if (current.name === 'logo') {
        start = Math.max(start, current.top + Math.min(viewport * 0.5, (next.top - current.top) / 2))
      }
      if (scrollY > start) mix = (scrollY - start) / (next.top - start)
      weights[ORDER.indexOf(next.name)] += mix
    }
    weights[ORDER.indexOf(current.name)] += 1 - mix
    return weights
  }

  // How far the loose dots have gathered: the cursor near the logo, or the page scrolling.
  function gatherTarget(pointer, place, scrollY, viewport) {
    const byScroll = viewport > 0 ? clamp(scrollY / (viewport * 0.3)) : 0
    if (!pointer) return byScroll
    const radius = RADIUS * place.scale
    const away = Math.hypot(pointer.x - place.x, pointer.y - place.y)
    return Math.max(byScroll, clamp((1.7 * radius - away) / (0.7 * radius)))
  }

  // Dots on the solid parts of a picture, centred, in its own colours.
  function logoDots(pixels, width, height, count, random = Math.random) {
    const solid = []
    for (let i = 0; i < width * height; i++) if (pixels[i * 4 + 3] > 200) solid.push(i)
    if (!solid.length) return null
    const unit = 2 * RADIUS * 1.05 / Math.max(width, height)
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const at = solid[Math.floor(random() * solid.length)]
      const x = at % width + random()
      const y = Math.floor(at / width) + random()
      positions.set([(x - width / 2) * unit, (height / 2 - y) * unit, (random() - 0.5) * 0.2], i * 3)
      colors.set([pixels[at * 4] / 255, pixels[at * 4 + 1] / 255, pixels[at * 4 + 2] / 255], i * 3)
    }
    return { positions, colors }
  }

  // Put the logo in the space right of the headline, shrinking it before it covers text.
  function heroPlacement(width, height, textRight) {
    if (width <= 900) return { wide: false, x: 0, y: 1.2, scale: 0.8 }
    const perPixel = 2 * HALF_HEIGHT / height
    const full = RADIUS / perPixel
    const free = width - textRight - 24
    // The logo is a little wider than the radius, so leave a tenth spare.
    const radius = Math.min(full, Math.max(full * 0.55, free / 2.2))
    const centre = textRight + 24 + Math.max(radius, free / 2)
    return { wide: true, x: (centre - width / 2) * perPixel, y: 0, scale: radius / full }
  }

  const nextCount = (count, averageMs) => averageMs > 22 ? Math.max(5000, Math.floor(count / 2)) : count

  // Colours are raw sRGB values: a ShaderMaterial writes them out unchanged.
  const VERTEX = `
    attribute vec3 aLogo; attribute vec3 aLogoColor; attribute vec3 aPentagon; attribute vec3 aWave; attribute vec3 aRing; attribute float aSeed;
    uniform vec4 uWeights; uniform vec3 uHero; uniform float uHeroScale; uniform float uTime;
    uniform vec2 uPointer; uniform float uPointerOn; uniform float uSize;
    uniform float uGather; uniform vec2 uView;
    varying vec3 vColor;
    vec3 turn(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x); }
    void main() {
      vec3 loose = vec3(position.xy * uView, position.z);
      loose.xy += 0.2 * vec2(sin(uTime * 0.5 + aSeed * 40.0), cos(uTime * 0.4 + aSeed * 60.0));
      // Each dot sets off at its own moment.
      float k = smoothstep(0.0, 1.0, clamp(uGather * 1.5 - aSeed * 0.5, 0.0, 1.0));
      vec3 logo = mix(loose, aLogo * uHeroScale + uHero, k);
      vec3 pentagon = turn(aPentagon, sin(uTime * 0.25) * 0.5) * uHeroScale + uHero;
      vec3 wave = aWave; wave.y += sin(aWave.x * 0.8 + uTime * 0.6) * 0.25;
      float spin = uTime * 0.04, c = cos(spin), s = sin(spin);
      vec3 ring = vec3(c * aRing.x - s * aRing.y, s * aRing.x + c * aRing.y, aRing.z);
      vec3 p = logo * uWeights.x + pentagon * uWeights.y + wave * uWeights.z + ring * uWeights.w;
      p.xy += 0.04 * (1.0 - 0.7 * k * uWeights.x) * vec2(sin(uTime + aSeed * 40.0), cos(uTime * 0.8 + aSeed * 60.0));
      vec2 away = p.xy - uPointer;
      p.xy += normalize(away + 0.0001) * uPointerOn * (1.0 - smoothstep(0.0, mix(1.4, 0.6, uWeights.x), length(away))) * mix(0.6, 0.3, uWeights.x);
      float height = clamp(p.y / 5.4 + 0.5, 0.0, 1.0);
      vec3 blue = vec3(0.184, 0.549, 1.0), violet = vec3(0.482, 0.302, 1.0), red = vec3(0.784, 0.063, 0.180);
      vec3 shade = height < 0.5 ? mix(blue, violet, height * 2.0) : mix(violet, red, height * 2.0 - 1.0);
      vColor = mix(shade, aLogoColor, uWeights.x);
      vec4 seen = modelViewMatrix * vec4(p, 1.0);
      // Gathered dots grow so the logo reads as solid shapes.
      gl_PointSize = uSize * (0.6 + aSeed * 0.9) * (1.0 + 0.4 * k * uWeights.x) * (11.0 / -seen.z);
      gl_Position = projectionMatrix * seen;
    }`
  const FRAGMENT = `
    uniform float uOpacity; varying vec3 vColor;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      if (d > 0.5) discard;
      gl_FragColor = vec4(vColor, uOpacity * (1.0 - smoothstep(0.1, 0.5, d)));
    }`

  function createField(T, count, pixelRatio = 1) {
    const geometry = new T.BufferGeometry()
    const attribute = (name, shape) => geometry.setAttribute(name, new T.BufferAttribute(buildShape(shape, count), 3))
    attribute('position', 'scatter')
    for (const name of ['aLogo', 'aLogoColor']) {
      geometry.setAttribute(name, new T.BufferAttribute(new Float32Array(count * 3), 3))
    }
    attribute('aPentagon', 'pentagon')
    attribute('aWave', 'wave')
    attribute('aRing', 'ring')
    geometry.setAttribute('aSeed', new T.BufferAttribute(Float32Array.from({ length: count }, Math.random), 1))

    const uniforms = {
      uGather: { value: 0 }, uView: { value: new T.Vector2(1, 1) },
      uWeights: { value: new T.Vector4(1, 0, 0, 0) }, uHero: { value: new T.Vector3() },
      uHeroScale: { value: 1 }, uTime: { value: 0 }, uOpacity: { value: LOOSE },
      uPointer: { value: new T.Vector2() }, uPointerOn: { value: 0 }, uSize: { value: 3 * pixelRatio }
    }
    const material = new T.ShaderMaterial({
      uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending
    })
    const dots = new T.Points(geometry, material)
    dots.frustumCulled = false

    let hasLogo = false
    function setLogo(logo) {
      if (!logo) return
      for (const [name, values] of [['aLogo', logo.positions], ['aLogoColor', logo.colors]]) {
        const target = geometry.getAttribute(name)
        target.array.set(values)
        target.needsUpdate = true
      }
      hasLogo = true
    }

    function update(seconds, weights, pointer, place, gather = 0) {
      // Without the picture there is nothing to gather into.
      const gathered = hasLogo ? gather : 0
      uniforms.uGather.value = gathered
      uniforms.uTime.value = seconds
      uniforms.uWeights.value.set(...weights)
      uniforms.uHero.value.set(place.x, place.y, 0)
      uniforms.uHeroScale.value = place.scale
      // Text sits over the logo on narrow screens, so it is dimmed there.
      const first = place.wide ? LOOSE + (OPACITY[0] - LOOSE) * gathered : 0.35
      const opacity = [first, ...OPACITY.slice(1)]
      // Added light would wash the logo's colours out to white.
      material.blending = weights[0] > 0.5 ? T.NormalBlending : T.AdditiveBlending
      uniforms.uOpacity.value = weights.reduce((sum, weight, i) => sum + weight * opacity[i], 0)
      uniforms.uPointerOn.value = pointer ? 1 : 0
      if (pointer) uniforms.uPointer.value.set(pointer.x, pointer.y)
    }

    const setView = (x, y) => uniforms.uView.value.set(x, y)
    return { points: dots, update, setLogo, setView, setCount: n => geometry.setDrawRange(0, n) }
  }

  const api = { buildShape, weightsAt, heroPlacement, nextCount, createField, logoDots, gatherTarget }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  else window.PdscField = api
})()
