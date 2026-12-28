import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { TexturePass } from 'three/examples/jsm/postprocessing/TexturePass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { readPalette, studio, addLights } from './stage';
import { assemble, link } from './assembly';
import { CHANGES } from './timeline';
import { droneModel, buildFloor, padPart, FLOOR } from './drone';
import { library, softDot } from './materials';
import { clamp01, lerp, smooth, range, seeded, V2, V3, TAU } from './geometry';

const idle = () => new Promise((done) => {
  if (window.requestIdleCallback) window.requestIdleCallback(done, { timeout: 600 });
  else setTimeout(done, 120);
});

/** The bot stands on the real contribution graph; give its data a moment to arrive. */
const contributions = async () => {
  for (let i = 0; i < 25 && !window.contributionLevels; i += 1) await new Promise((done) => { setTimeout(done, 100); });
};

/** Soft studio light behind the machine; follows it around the screen. */
function backdrop() {
  const uniforms = { uAt: { value: V2(0.5, 0.5) }, uAspect: { value: 1.6 }, uPower: { value: 1 }, uSize: { value: 0.6 }, uGlow: { value: new THREE.Color() }, uHeat: { value: 0 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: `
      varying vec2 vUv; uniform vec2 uAt; uniform float uAspect; uniform float uPower; uniform float uSize; uniform vec3 uGlow; uniform float uHeat;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec2 d = (vUv - uAt) * vec2(uAspect, 1.15);
        float r = length(d) / uSize;
        float halo = exp(-r * r * 1.5);
        vec3 base = vec3(0.0022, 0.0045, 0.0125);
        vec3 slate = vec3(0.068, 0.092, 0.142);
        vec3 col = mix(base, slate, halo * uPower);
        col += uGlow * uHeat * exp(-r * r * 4.0) * 0.05;
        col += (hash(gl_FragCoord.xy) - 0.5) * 0.0025;
        gl_FragColor = vec4(max(col, 0.0), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>

      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

/** Sparks thrown off while pieces lock together. */
function sparkField(palette, count) {
  const rnd = seeded(5);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(range(count, () => [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]).flat(), 3));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(range(count, () => [rnd(), rnd()]).flat(), 2));
  const uniforms = { uTime: { value: 0 }, uOn: { value: 0 }, uScale: { value: 1 }, uColor: { value: palette.line.clone() }, uDot: { value: softDot() } };
  const mesh = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec2 aSeed; uniform float uTime; uniform float uOn; uniform float uScale; varying float vA; varying float vHot;
      void main() {
        float life = fract(uTime * (0.35 + aSeed.x * 0.7) + aSeed.y);
        vec3 dir = normalize(position + 1e-3);
        vec3 p = dir * (0.8 + aSeed.x * 1.6) + dir * life * (1.2 + 2.6 * aSeed.y);
        p.y -= life * life * 1.6; p *= vec3(1.25, 0.8, 1.0);
        vA = uOn * (1.0 - life) * smoothstep(0.0, 0.08, life); vHot = step(0.72, aSeed.x);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = uScale * (0.012 + 0.022 * aSeed.y * aSeed.y) * (1.0 - life * 0.6) / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: 'uniform sampler2D uDot; uniform vec3 uColor; varying float vA; varying float vHot; void main() { vec3 c = mix(uColor, vec3(1.0, 0.55, 0.25), vHot); gl_FragColor = vec4(c * 2.2, texture2D(uDot, gl_PointCoord).r * vA);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }));
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

/**
 * One scene for the whole page, drawn on a canvas fixed behind the text.
 * `layout` comes from buildTimeline(); `onChange({ from, to, t, pieces })` reports the running
 * transformation.
 */
export function createWorld(canvas, { getTimeline, onChange }) {
  const lite = window.matchMedia('(pointer: coarse), (max-width: 760px)').matches;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: lite, alpha: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  let palette = readPalette();
  const scene = new THREE.Scene();
  const env = studio(renderer);
  scene.environment = env.texture;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.5, 120);
  const setRim = addLights(scene, palette, { lite });
  const back = backdrop();
  const floor = buildFloor(palette, 15);
  const sparks = sparkField(palette, lite ? 120 : 420);
  const core = new THREE.PointLight(palette.glow, 0, 16, 1.4);
  scene.add(back.mesh, floor.mesh, sparks.mesh, core);
  back.uniforms.uGlow.value.copy(palette.glow);

  /* ── Models ── */
  const models = {};
  const register = (name, make) => {
    const m = make({ palette, lite, reduced });
    m.pose({ e: 0, fold: 0 });
    m.solid = assemble(m.root, palette.glow.clone());
    m.solid.sync();
    m.joints = m.root; // joints live in their own graph; only the effects are drawn from it
    const holder = new THREE.Group();
    holder.add(m.root, m.solid.group);
    holder.visible = false;
    scene.add(holder);
    m.holder = holder;
    m.name = name;
    models[name] = m;
    return m;
  };
  const drone = register('drone', droneModel);
  scene.add(drone.plan);

  const padMaterials = library({ lite });
  padMaterials.padTop = new THREE.MeshStandardMaterial({ color: '#23262d', roughness: 0.78, metalness: 0.1 });
  const padSolid = assemble(padPart(padMaterials), palette.glow.clone());
  padSolid.sync();
  const pad = new THREE.Group();
  pad.add(padSolid.group);
  pad.position.y = FLOOR + 0.02;
  const beacons = range(12, (i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: palette.line, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    s.position.set(Math.cos((i / 12) * TAU) * 2.72, 0.07, Math.sin((i / 12) * TAU) * 2.72);
    s.scale.setScalar(0.42);
    pad.add(s);
    return s;
  });
  scene.add(pad);

  const links = [];
  // Which side of the machine starts to change first, one direction per transformation
  const WAVES = [
    (p) => -Math.hypot(p.x, p.z), (p) => p.y + p.x * 0.3, (p) => p.x + p.z * 0.4, (p) => -p.y + p.x * 0.3,
    (p) => p.x * 0.8 - p.y, (p) => Math.hypot(p.x, p.y, p.z), (p) => p.y + Math.hypot(p.x, p.z) * 0.4,
  ];
  const LAST = CHANGES.length - 1;
  const pairUp = (i) => {
    const [a, b] = CHANGES[i].map((name) => models[name]);
    if (links[i] || !a || !b) return;
    a.pose({ e: 0, fold: 1 });
    b.pose({ e: 0, fold: 1 });
    links[i] = link(a.solid, b.solid, WAVES[i]);
  };

  /* ── Output ── */
  let composer = null;
  let bloom = null;
  let film = null;
  if (!lite) {
    // Only the scene itself is anti-aliased; the passes after it work on the finished picture
    film = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 });
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
    bloom = new UnrealBloomPass(V2(1, 1), 0.42, 0.55, 1.0);
    composer.addPass(new TexturePass(film.texture));
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  let dpr = Math.min(window.devicePixelRatio || 1, lite ? 1.75 : 1.6);
  let W = 0;
  let H = 0;
  const resize = () => {
    W = document.documentElement.clientWidth;
    H = canvas.clientHeight || window.innerHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    if (composer) { composer.setPixelRatio(dpr); composer.setSize(W, H); film.setSize(Math.round(W * dpr), Math.round(H * dpr)); bloom.setSize(W * dpr * 0.5, H * dpr * 0.5); }
    camera.aspect = W / H;
    sparks.uniforms.uScale.value = H * dpr * 2;
    back.uniforms.uAspect.value = W / H;
  };

  /* ── State ── */
  const pointer = { x: 0, y: 0, inside: false };
  const lean = { x: 0, y: 0, roll: 0 };
  const extra = {};
  const toggled = {};
  let elapsed = 0;
  let intro = reduced ? 1 : 0;
  let settle = null;
  let shownT = null;
  let lastScroll = 0;
  let speed = 0;
  let ripple = 1;
  let lastEdge = null;
  let reported = '';

  const raycaster = new THREE.Raycaster();
  const ground = new THREE.Plane(V3(0, 1, 0), -FLOOR);
  const hit = V3(0, 0, 0);
  const rippleAt = (x, z) => { floor.uniforms.uRipple.value.set(x, z, 0); ripple = 0; };

  function update(scroll, dt) {
    const line = getTimeline();
    if (!line || !W) return;
    elapsed += dt;
    const time = elapsed;
    const ease = (rate) => (reduced ? 1 : 1 - Math.exp(-dt * rate));

    // Scroll speed adds a little lean and push to everything
    const v = dt > 0 ? (scroll - lastScroll) / dt / line.vh : 0;
    lastScroll = scroll;
    speed = lerp(speed, reduced ? 0 : Math.max(-3, Math.min(3, v)), ease(6));

    /* Which models, and how far between them */
    const c = line.change(scroll);
    let { t } = c;
    if (reduced) t = t < 0.5 ? 0 : 1;
    if (shownT === null || shownT.i !== c.i) shownT = { i: c.i, t };
    shownT.t = Math.abs(shownT.t - t) < 0.0005 ? t : lerp(shownT.t, t, ease(14));
    t = shownT.t;
    if (!links[c.i]) t = 0; // still loading: the previous machine simply stays
    // Opened far down the page before everything is built: only the empty studio for a moment
    const A = models[c.a];
    if (!A) {
      Object.values(models).forEach((m) => { m.holder.visible = false; });
      drone.plan.visible = false; pad.visible = false; sparks.mesh.visible = false; floor.mesh.visible = false;
      return;
    }
    const B = links[c.i] ? models[c.b] : null;
    const busy = t > 0.001 && t < 0.999;
    const bump = busy ? Math.sin(t * Math.PI) : 0;
    const swap = clamp01((t - 0.14) / 0.72);

    const f = line.frame(scroll);
    const landing = c.i === LAST && t > 0.999;
    if (!landing) settle = null; else settle = settle === null ? 0 : settle + dt;
    const down = landing ? (reduced ? 1 : smooth(0, 2.6, settle)) : 0;

    intro = Math.min(1, intro + dt / 3.4);
    const flying = smooth(0.8, 1, intro);

    Object.values(models).forEach((m) => { m.holder.visible = false; });
    [[A, 0], [B, 1]].forEach(([m, side]) => {
      if (!m || (side ? t < 0.001 : t > 0.999)) return;
      if (side && m === A) return;
      const formed = side ? smooth(0.62, 1, t) : 1 - smooth(0, 0.4, t);
      const on = side ? smooth(0.93, 1, t) : 1 - smooth(0, 0.09, t);
      const stage = side ? c.i + 1 : c.i;
      const auto = stage === LAST + 1 ? 0 : line.open(scroll, stage);
      extra[m.name] = lerp(extra[m.name] || 0, toggled[m.name] ? 1 : 0, ease(3.5));
      const e = clamp01(Math.abs(auto - extra[m.name])) * formed;
      m.open = e;
      m.holder.visible = true;
      m.pose({ e, fold: 1 - formed, dt });
      const power = m.name === 'drone'
        ? lerp(7, 24, 1 - smooth(0.1, 0.5, e)) * flying * formed * (1 - smooth(0.9, 1, down)) : (m.name === 'gpu' ? 9 : 16) * formed;
      m.spin?.(reduced ? 0 : power, dt, time);
      m.tick?.(time, on, e, dt);
      m.effects?.forEach((o) => { o.visible = on > 0.01; });

      if (m.name === 'drone') {
        const air = (1 - e) * formed * flying;
        const hover = stage === LAST + 1 ? (1 - down) * 1.5 * formed : air * 0.28;
        m.root.position.y = hover + (reduced ? 0 : Math.sin(time * 1.3) * 0.05 * air * (1 - down));
        const bank = air * (1 - down);
        m.root.rotation.set((-lean.y * 0.16 + speed * 0.09) * bank, lean.x * 0.25 * formed, (-lean.x * 0.2) * bank);
        m.look(pointer.x, pointer.y);
      } else {
        m.look?.(pointer.x, pointer.y);
        m.root.rotation.set(0, Math.sin(time * 0.3) * 0.05 * formed, 0);
      }
      m.solid.sync();
    });
    if (busy && B) links[c.i](swap, { burst: 1.25, swirl: c.i % 2 ? -1.1 : 1.1 });
    else if (intro < 1 && A === drone) A.solid.arrive(smooth(0.05, 0.95, intro) * 0.6 + clamp01((intro - 0.05) / 0.9) * 0.4);
    else { A?.solid.rest(); B?.solid.rest(); }

    /* Stage dressing */
    const lamp = !busy && models[(B || A).name].lamp;
    core.intensity = lamp ? lamp.power : bump * bump * 9;
    if (lamp) core.position.copy(lamp.at); else core.position.set(0, 0, 0);
    sparks.uniforms.uTime.value = time;
    sparks.uniforms.uOn.value = reduced ? 0 : smooth(0.18, 0.5, t) * (1 - smooth(0.62, 0.95, t));
    sparks.mesh.visible = sparks.uniforms.uOn.value > 0.01;
    const edge = `${c.i}:${t > 0.94 ? 1 : 0}`;
    if (lastEdge && edge !== lastEdge && t > 0.94) rippleAt(0, 0);
    lastEdge = edge;
    if (intro < 1 && intro + dt / 3.4 >= 0.93 && ripple >= 1) rippleAt(0, 0);
    ripple = Math.min(1, ripple + dt * 0.7);
    floor.uniforms.uRipple.value.z = ripple;
    floor.uniforms.uReveal.value = lerp(0, 40, smooth(0, 0.6, intro));
    floor.uniforms.uOn.value = f.floor;
    floor.shadow.material.opacity = 0.5 * f.floor * smooth(0.3, 0.9, intro);
    floor.mesh.visible = f.floor > 0.01;
    const early = c.i === 0 ? 1 - smooth(0, 0.25, t) : 0;
    drone.plan.visible = early > 0.01 && f.floor > 0.01;
    drone.plan.geometry.setDrawRange(0, Math.floor((drone.plan.userData.count * smooth(0, 0.42, intro)) / 2) * 2);
    drone.plan.material.opacity = lerp(0.55, 0.12, smooth(0.5, 1, intro)) * early * f.floor;
    const padUp = c.i === LAST ? smooth(0.86, 1, t) : 0;
    pad.visible = padUp > 0.01;
    pad.scale.setScalar(Math.max(0.001, padUp));
    pad.position.y = FLOOR + 0.02 - (1 - padUp) * 0.4;
    beacons.forEach((b, i) => { b.material.opacity = (0.2 + 0.8 * Math.max(0, Math.cos(time * 2.2 - (i / 12) * TAU)) ** 3) * padUp; });

    /* Camera */
    const k = ease(3.5);
    lean.x = lerp(lean.x, pointer.inside && !reduced ? pointer.x : 0, k);
    lean.y = lerp(lean.y, pointer.inside && !reduced ? pointer.y : 0, k);
    const opening = 1 - smooth(0, 0.92, intro);
    const turned = drone === A && t < 0.001 ? 0.4 : 1;
    const az = f.az + lean.x * 0.14 * turned - opening * 0.75;
    const el = f.el - lean.y * 0.06 * turned + opening * 0.8;
    const pxPerUnit = Math.exp(f.scale) * (1 + bump * 0.1);
    const fov = 28 + bump * 6 + Math.min(4, Math.abs(speed) * 1.4);
    const distance = H / pxPerUnit / 2 / Math.tan((fov * Math.PI) / 360) + opening * 3;
    camera.fov = fov;
    camera.position.set(Math.sin(az) * Math.cos(el) * distance, f.y + Math.sin(el) * distance, Math.cos(az) * Math.cos(el) * distance);
    camera.up.set(Math.sin(speed * 0.02 + bump * 0.05), 1, 0);
    camera.lookAt(0, f.y, 0);
    camera.near = Math.max(0.3, distance - 14);
    camera.far = distance + 60;
    camera.setViewOffset(W, H, W / 2 - f.x, H / 2 - f.py, W, H);

    back.uniforms.uAt.value.set(f.x / W, 1 - f.py / H);
    back.uniforms.uSize.value = Math.max(0.25, (pxPerUnit * 7.4) / H) * (1 - bump * 0.18);
    back.uniforms.uHeat.value = bump;
    canvas.style.opacity = f.dim.toFixed(3);
    // In the background, behind the reading matter, shadows can stand still
    renderer.shadowMap.autoUpdate = f.dim > 0.5;
    if (bloom?.enabled) bloom.strength = 0.38 + bump * 0.12;

    if (pointer.inside && f.floor > 0.3) {
      raycaster.setFromCamera(V2(pointer.x, pointer.y), camera);
      if (raycaster.ray.intersectPlane(ground, hit)) floor.uniforms.uCursor.value.set(hit.x, hit.z);
    }

    const label = t > 0.04 && t < 0.9 && B ? `${c.i}` : '';
    if (label !== reported || label) {
      reported = label;
      onChange?.(label ? { from: c.a, to: c.b, t, pieces: A.solid.count + B.solid.count } : null);
    }
    world.current = t > 0.5 && B ? B.name : A.name;
    world.formed = !busy && intro >= 1;
    world.frame = f;
  }

  // First use of a model compiles shaders and uploads its data; do that before it is seen
  const warm = (m) => {
    const shown = Object.values(models).filter((o) => o.holder.visible);
    shown.forEach((o) => { o.holder.visible = false; });
    m.holder.visible = true;
    const target = composer ? new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType }) : null;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    target?.dispose();
    m.holder.visible = false;
    shown.forEach((o) => { o.holder.visible = true; });
  };

  const render = () => {
    renderer.setRenderTarget(film);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    composer?.render();
  };

  /* ── Quality: drop resolution, then bloom, if the device cannot keep up ── */
  let slow = 0;
  const watch = (dt) => {
    if (dt > 0.2) return;
    slow = dt > 0.0225 ? slow + 1 : Math.max(0, slow - 0.6);
    if (slow < 28) return;
    slow = 0;
    if (dpr > 1) { dpr = Math.max(1, dpr * 0.8); resize(); }
    else if (bloom?.enabled) bloom.enabled = false;
    else if (dpr > 0.8) { dpr = 0.75; resize(); }
  };

  resize();

  const world = {
    current: 'drone', formed: false, frame: null, models, renderer, reduced, lite,
    draw(scroll, dt) { update(scroll, Math.min(dt, 0.1)); render(); if (dt && !reduced) watch(dt); },
    get quality() { return { dpr, bloom: !!bloom?.enabled }; },
    resize,
    pointer(x, y, inside) { pointer.x = (x / W) * 2 - 1; pointer.y = 1 - (y / H) * 2; pointer.inside = inside; },
    press() {
      const m = models[world.current];
      if (m.press) m.press();
      else if (m.name !== 'chip') toggled[m.name] = !toggled[m.name];
      rippleAt(hit.x, hit.z);
    },
    pick: () => (world.current === 'chip' && world.formed ? models.chip.pick(pointer, camera) : -1),
    setActive(i) { models.chip?.setActive(i); },
    /** Builds the other machines one at a time, in idle moments, nearest to the reader first. */
    async load() {
      const steps = [
        ['trophy', () => import('./trophy').then((m) => m.trophyModel)], ['gpu', () => import('./gpu').then((m) => m.gpuModel)],
        ['arm', () => import('./arm').then((m) => m.armModel)], ['laptop', () => import('./laptop').then((m) => m.laptopModel)],
        ['chip', () => import('./chip').then((m) => m.chipModel)], ['bot', async () => { const m = await import('./bot'); await contributions(); return m.botModel; }],
      ];
      while (steps.length) {
        const now = getTimeline()?.change(window.scrollY).i ?? 0;
        const away = ([name]) => { const at = CHANGES.findIndex(([, b]) => b === name); return Math.min(Math.abs(at - now), Math.abs(at + 1 - now)); };
        const [name, get] = steps.splice(steps.reduce((best, s, i) => (away(s) < away(steps[best]) ? i : best), 0), 1)[0];
        const make = await get();
        await idle();
        if (world.disposed) return;
        const m = register(name, make);
        await renderer.compileAsync(m.holder, camera, scene).catch(() => {});
        warm(m);
        await idle();
        if (world.disposed) return;
        CHANGES.forEach((_, i) => pairUp(i));
      }
      world.ready = true;
    },
    recolour() {
      palette = readPalette();
      setRim(palette);
      floor.uniforms.uLine.value.copy(palette.line);
      sparks.uniforms.uColor.value.copy(palette.line);
      back.uniforms.uGlow.value.copy(palette.glow);
      core.color.copy(palette.glow);
      beacons.forEach((b) => b.material.color.copy(palette.line));
      Object.values(models).forEach((m) => { m.setPalette(palette); m.solid.U.uGlow.value.copy(palette.glow); });
    },
    dispose() {
      world.disposed = true;
      scene.traverse((o) => { o.geometry?.dispose(); [].concat(o.material || []).forEach((m) => m.dispose()); });
      env.dispose();
      composer?.dispose();
      film?.dispose();
      renderer.dispose();
    },
  };
  return world;
}
