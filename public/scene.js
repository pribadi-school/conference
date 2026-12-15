function initThree(canvas) {
    const T = window.THREE;

    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 0, 11);
    const g = new T.Group(); scene.add(g);
    const ringMat = new T.MeshPhysicalMaterial({ color: 0x2f7fe0, metalness: 0.35, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.1, emissive: 0x0a2a6a, emissiveIntensity: 0.6, transparent: true });
    const ring = new T.Mesh(new T.TorusGeometry(2.7, 0.34, 32, 5), ringMat); ring.rotation.z = Math.PI / 2; g.add(ring);
    const haloMat = new T.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.45 });
    const halo = new T.Mesh(new T.TorusGeometry(3.7, 0.018, 8, 5), haloMat); halo.rotation.z = Math.PI / 2; g.add(halo);
    const halo2Mat = haloMat.clone(); halo2Mat.opacity = 0.18;
    const halo2 = new T.Mesh(halo.geometry, halo2Mat); halo2.rotation.z = Math.PI / 2; halo2.scale.setScalar(1.32); g.add(halo2);
    const ballMat = new T.MeshPhysicalMaterial({ color: 0xc8102e, roughness: 0.2, clearcoat: 1, emissive: 0x3a0008, emissiveIntensity: 0.5, transparent: true });
    const ball = new T.Mesh(new T.SphereGeometry(0.62, 64, 64), ballMat); g.add(ball);
    const N = 2400, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { const r = 4 + Math.random() * 13, a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1);
      pos[i*3] = r * Math.sin(b) * Math.cos(a); pos[i*3+1] = r * Math.sin(b) * Math.sin(a); pos[i*3+2] = r * Math.cos(b) - 4; }
    const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(pos, 3));
    const dust = new T.Points(pg, new T.PointsMaterial({ color: 0x9fd0ff, size: 0.045, transparent: true, opacity: 0.75, depthWrite: false }));
    scene.add(dust);
    scene.add(new T.AmbientLight(0x6688cc, 0.7));
    const key = new T.DirectionalLight(0xffffff, 1.6); key.position.set(5, 6, 8); scene.add(key);
    const rim = new T.PointLight(0x5bb4ff, 60, 30); rim.position.set(-5, -3, 4); scene.add(rim);
    const warm = new T.PointLight(0xff5a6e, 12, 12); warm.position.set(2, 3, 3); scene.add(warm);
    const m = { x: 0, y: 0 };
    const move = (e) => { m.x = e.clientX / window.innerWidth - 0.5; m.y = e.clientY / window.innerHeight - 0.5; };
    window.addEventListener('pointermove', move);
    const lay = { x: 3.3, y: 0, s: 1, o: 1 };
    const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
      if (w > 900) Object.assign(lay, { x: 3.3, y: 0, s: 1, o: 1 });
      else if (w > 600) Object.assign(lay, { x: 1.6, y: 1.4, s: 0.7, o: 0.6 });
      else Object.assign(lay, { x: 0.9, y: 2.3, s: 0.48, o: 0.45 }); };
    const ro = new ResizeObserver(size); ro.observe(canvas); size();
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let frame;
    const t0 = performance.now();
    const loop = () => {
      const t = (performance.now() - t0) / 1000;
      const p = Math.min(1, window.scrollY / Math.max(1, window.innerHeight * 0.85));
      const vis = lay.o * (1 - p);
      g.visible = vis > 0.01;
      g.position.set(lay.x, lay.y + p * 2.5, 0); g.scale.setScalar(lay.s * (1 - p * 0.25));
      ringMat.opacity = vis; ballMat.opacity = vis; haloMat.opacity = 0.45 * vis; halo2Mat.opacity = 0.18 * vis;
      g.rotation.y += ((m.x * 0.6 + Math.sin(t * 0.25) * 0.5) - g.rotation.y) * 0.03;
      g.rotation.x += ((m.y * 0.4 + Math.sin(t * 0.18) * 0.12) - g.rotation.x) * 0.03;
      ring.rotation.x = Math.sin(t * 0.3) * 0.15; halo.rotation.y = t * 0.12; halo2.rotation.x = t * 0.08;
      ball.position.set(Math.sin(t * 0.5) * 0.25, 0.15 + Math.sin(t * 0.8) * 0.25, Math.cos(t * 0.5) * 0.4);
      dust.rotation.y = t * 0.02 + window.scrollY * 0.00015; dust.rotation.x = Math.sin(t * 0.05) * 0.1;
      renderer.render(scene, camera);
      if (!motion.matches) frame = requestAnimationFrame(loop);
    };
    motion.addEventListener('change', () => { cancelAnimationFrame(frame); if (!motion.matches) loop() })
    loop();
  }
function initDust(canvas) {
    const T = window.THREE;
    const r = new T.WebGLRenderer({ canvas, alpha: true, antialias: true }); r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, 0.1, 100); cam.position.z = 10;
    const N = 1600, pos = new Float32Array(N * 3);
    for (let i = 0; i < N * 3; i += 3) { const R = 4 + Math.random() * 12, a = Math.random() * 6.283, b = Math.acos(2 * Math.random() - 1);
      pos[i] = R * Math.sin(b) * Math.cos(a); pos[i + 1] = R * Math.sin(b) * Math.sin(a); pos[i + 2] = R * Math.cos(b) - 4; }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    const dust = new T.Points(geo, new T.PointsMaterial({ color: 0x9fd0ff, size: 0.045, transparent: true, opacity: 0.6, depthWrite: false })); scene.add(dust);
    const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
    const ro = new ResizeObserver(size); ro.observe(canvas); size();
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let frame;
    const t0 = performance.now();
    const loop = () => { const t = (performance.now() - t0) / 1000; dust.rotation.y = t * 0.025; dust.rotation.x = Math.sin(t * 0.05) * 0.1; r.render(scene, cam); if (!motion.matches) frame = requestAnimationFrame(loop); };
    motion.addEventListener('change', () => { cancelAnimationFrame(frame); if (!motion.matches) loop() })
    loop();
  }

const canvas = document.querySelector('#setCanvas')
if (window.THREE && canvas) {
  try {
    if (document.querySelector('.landing')) initThree(canvas)
    else initDust(canvas)
  } catch {
    canvas.hidden = true
  }
}
