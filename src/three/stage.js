import * as THREE from 'three';

/** Reads the live site palette, so the terminal's theme switcher recolours the scenes too. */
export function readPalette() {
  const css = getComputedStyle(document.body);
  const v = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  return {
    line: new THREE.Color(v('--cyan', '#93c5fd')),
    glow: new THREE.Color(v('--accent', '#60a5fa')),
    deep: new THREE.Color(v('--blue', '#1e3a8a')),
  };
}

/** A product-photography studio: soft boxes in a dark room, baked into the reflections. */
function studio(renderer) {
  const room = new THREE.Scene();
  const panel = (w, h, x, y, z, power, tint = '#ffffff') => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(power), side: THREE.DoubleSide }));
    p.position.set(x, y, z);
    p.lookAt(0, 0, 0);
    room.add(p);
  };
  room.add(new THREE.Mesh(new THREE.SphereGeometry(30, 24, 12), new THREE.MeshBasicMaterial({ color: '#1b2029', side: THREE.BackSide })));
  room.add(new THREE.Mesh(new THREE.CircleGeometry(26, 32).rotateX(-Math.PI / 2).translate(0, -7, 0), new THREE.MeshBasicMaterial({ color: '#2a303b' })));
  panel(20, 16, 1, 12, 1, 0.62);
  panel(7, 3.5, 3, 10, 5, 2.4);
  panel(3, 14, -12, 3, 4, 5, '#dbe8ff');
  panel(2.2, 12, 12, 2, -3, 5.5, '#cfe0ff');
  panel(14, 1.4, 0, 5, -13, 1.7, '#bcd4ff');
  panel(7, 3, 8, 1.5, 11, 1.6);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0.015);
  pmrem.dispose();
  room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return target;
}

/**
 * A small wrapper around one WebGL canvas. It renders only while the canvas is on
 * screen and the tab is visible, and lowers its resolution if the device can't keep up.
 *
 * `build({ scene, camera, palette, reduced, lite })` returns
 * `{ update(time, dt, pointer), resize?(w, h), setPalette?(p), press?(pointer) }`.
 */
export function createStage(canvas, build) {
  const lite = window.matchMedia('(pointer: coarse), (max-width: 760px)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.localClippingEnabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const env = studio(renderer);
  scene.environment = env.texture;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
  const pointer = { x: 0, y: 0, inside: false };
  const view = build({ scene, camera, palette: readPalette(), reduced, lite });

  let dpr = Math.min(window.devicePixelRatio || 1, lite ? 2 : 1.75);
  let raf = 0;
  let onScreen = false;
  let elapsed = 0;
  let last = 0;
  let slowFrames = 0;
  let disposed = false;

  const draw = (dt) => {
    view.update(elapsed, dt, pointer);
    renderer.render(scene, camera);
  };

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    view.resize?.(w, h);
    camera.updateProjectionMatrix();
    if (!raf) draw(0);
  };

  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.5);
    last = now;
    elapsed += dt;
    slowFrames = dt > 0.024 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames > 30) {
      slowFrames = 0;
      if (dpr > 0.9) {
        dpr = Math.max(0.9, dpr * 0.78);
        resize();
      } else if (renderer.shadowMap.autoUpdate) {
        renderer.shadowMap.autoUpdate = false;
      }
    }
    draw(Math.min(dt, 0.1));
  };

  const sync = () => {
    const run = onScreen && !document.hidden && !reduced && !disposed;
    if (run && !raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    } else if (!run && raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
    if (reduced && onScreen) draw(0);
  };

  const io = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    sync();
  }, { rootMargin: '80px' });
  io.observe(canvas);
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  const locate = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -(((e.clientY - r.top) / r.height) * 2 - 1) };
  };
  const onMove = (e) => {
    if (e.pointerType === 'touch') return;
    Object.assign(pointer, locate(e));
    pointer.inside = Math.abs(pointer.x) <= 1 && Math.abs(pointer.y) <= 1;
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('visibilitychange', sync);

  const themeWatcher = new MutationObserver(() => {
    view.setPalette?.(readPalette());
    if (!raf) draw(0);
  });
  themeWatcher.observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });

  resize();

  return {
    view,
    locate,
    redraw: () => { if (!raf) draw(0); },
    press(e) {
      view.press?.(locate(e));
      if (!raf) draw(0);
    },
    dispose() {
      disposed = true;
      sync();
      io.disconnect();
      ro.disconnect();
      themeWatcher.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', sync);
      scene.traverse((o) => {
        o.geometry?.dispose();
        [].concat(o.material || []).forEach((m) => m.dispose());
      });
      env.dispose();
      renderer.dispose();
    },
  };
}

/** Key light with soft shadows, plus cool rims. Returns a palette setter. */
export function addLights(scene, palette, { lite, reach = 5, height = 9 }) {
  const key = new THREE.DirectionalLight('#fff6ea', 2.0);
  key.position.set(3.5, height, 4.5);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(lite ? 1024 : 2048);
  key.shadow.radius = 5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.012;
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 26 });
  const rim = new THREE.DirectionalLight('#cfe0ff', 0.45);
  rim.position.set(-5, 2.5, -7);
  scene.add(key, rim);
  return (p) => rim.color.copy(p.line).lerp(new THREE.Color('#ffffff'), 0.5);
}
