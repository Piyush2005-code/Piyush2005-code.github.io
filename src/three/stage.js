import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Reads the live site palette, so the terminal's theme switcher recolours the models too. */
export function readPalette() {
  const css = getComputedStyle(document.body);
  const v = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  return {
    line: new THREE.Color(v('--cyan', '#93c5fd')),
    glow: new THREE.Color(v('--accent', '#60a5fa')),
    deep: new THREE.Color(v('--blue', '#1e3a8a')),
    signal: new THREE.Color(v('--signal', '#f4594b')),
  };
}

/**
 * A small wrapper around one WebGL canvas. It renders only while the canvas is on
 * screen and the tab is visible, and lowers its resolution if the device can't keep up.
 *
 * `build({ scene, camera, palette, reduced })` returns
 * `{ update(time, dt, pointer), resize?(w, h), setPalette?(p), press?(pointer), isSettled?() }`.
 */
export function createStage(canvas, build) {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, alpha: true, powerPreference: 'high-performance',
  });
  renderer.localClippingEnabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.5;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
  const reduced = prefersReducedMotion();
  const pointer = { x: 0, y: 0, inside: false };
  const view = build({ scene, camera, palette: readPalette(), reduced });

  let dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  let raf = 0;
  let onScreen = false;
  let elapsed = 0;
  let last = 0;
  let slowFrames = 0;
  let disposed = false;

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

  const draw = (dt) => {
    view.update(elapsed, dt, pointer);
    renderer.render(scene, camera);
  };

  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.5);
    last = now;
    elapsed += dt;

    slowFrames = dt > 0.028 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames > 45 && dpr > 0.8) {
      dpr = Math.max(0.8, dpr * 0.8);
      slowFrames = 0;
      resize();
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

  const onMove = (e) => {
    if (e.pointerType === 'touch') return;
    const r = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    pointer.inside = Math.abs(pointer.x) <= 1 && Math.abs(pointer.y) <= 1;
  };
  window.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('visibilitychange', sync);

  const themeWatcher = new MutationObserver(() => {
    view.setPalette?.(readPalette());
    if (!raf) draw(0);
  });
  themeWatcher.observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });

  renderer.compile(scene, camera);
  resize();

  return {
    view,
    redraw: () => { if (!raf) draw(0); },
    press(e) {
      const r = canvas.getBoundingClientRect();
      view.press?.({
        x: ((e.clientX - r.left) / r.width) * 2 - 1,
        y: -(((e.clientY - r.top) / r.height) * 2 - 1),
      });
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
      envTarget.dispose();
      renderer.dispose();
    },
  };
}
