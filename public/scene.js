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
    scene.add(new T.AmbientLight(0x6688cc, 0.7));
    const key = new T.DirectionalLight(0xffffff, 1.6); key.position.set(5, 6, 8); scene.add(key);
    const rim = new T.PointLight(0x5bb4ff, 60, 30); rim.position.set(-5, -3, 4); scene.add(rim);
    const warm = new T.PointLight(0xff5a6e, 12, 12); warm.position.set(2, 3, 3); scene.add(warm);
    g.rotation.set(-0.08, 0.1, 0);
    ring.rotation.x = 0.06;
    halo.rotation.y = 0.12;
    halo2.rotation.x = 0.08;
    ball.position.set(0.12, 0.15, 0.12);

    const resize = () => {
      const width = canvas.clientWidth, height = canvas.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (width > 900) {
        g.position.set(3.3, 0, 0);
        g.scale.setScalar(1);
      } else {
        g.position.set(1.6, 1.4, 0);
        g.scale.setScalar(0.7);
      }
      renderer.render(scene, camera);
    };
    new ResizeObserver(resize).observe(canvas);
    resize();

    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const start = performance.now();
    let frame;
    let heroVisible = true;
    const animate = now => {
      const seconds = (now - start) / 1000;
      g.rotation.y = Math.sin(seconds * 0.25) * 0.5;
      g.rotation.x = -0.08 + Math.sin(seconds * 0.18) * 0.12;
      ring.rotation.x = Math.sin(seconds * 0.3) * 0.15;
      halo.rotation.y = seconds * 0.12;
      halo2.rotation.x = seconds * 0.08;
      ball.position.set(Math.sin(seconds * 0.5) * 0.25, 0.15 + Math.sin(seconds * 0.8) * 0.25,
        Math.cos(seconds * 0.5) * 0.4);
      renderer.render(scene, camera);
      frame = requestAnimationFrame(animate);
    };
    const updateMotion = () => {
      cancelAnimationFrame(frame);
      if (heroVisible && !motion.matches) frame = requestAnimationFrame(animate);
    };
    motion.addEventListener('change', updateMotion);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => {
        heroVisible = entry.isIntersecting;
        updateMotion();
      }).observe(canvas);
    }
    updateMotion();
}

const canvas = document.querySelector('#setCanvas')
if (window.THREE && canvas) {
  try { initThree(canvas) }
  catch { canvas.hidden = true }
}
