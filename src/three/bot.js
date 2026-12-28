import * as THREE from 'three';
import { at, rbox, cyl, turned, tube, screws, part, setGrain, range, seeded, lerp, smooth, V3, TAU } from './geometry';
import { library, circuitBoard } from './materials';
import { soic } from './board';
import { FLOOR } from './drone';

/**
 * GitHub: a small pilot robot in flying goggles, hovering over a contribution graph. The
 * graph is the real one: it uses the levels GithubChart.jsx has just fetched, and falls
 * back to a neutral pattern when they are not there.
 */
const WEEKS = 24;
const PITCH = 0.25;
const A = 1.16; // half-size of the head
const B = 0.92;
const C = 0.86;
/** Point on the rounded-box head: `u` around from the front, `v` up. */
const face = (u, v, k = 1) => {
  const d = V3(Math.sin(u) * Math.cos(v), Math.sin(v), Math.cos(u) * Math.cos(v));
  const n = 3.6;
  const s = (Math.abs(d.x / A) ** n + Math.abs(d.y / B) ** n + Math.abs(d.z / C) ** n) ** (-1 / n);
  return d.multiplyScalar(s * k);
};
/** Patch of the head between two heights, all the way round. */
const band = (v0, v1, k, rows = 14, cols = 72) => {
  const pos = [];
  const idx = [];
  range(rows + 1, (j) => range(cols, (i) => pos.push(...face((i / cols) * TAU, lerp(v0, v1, j / rows), k).toArray())));
  range(rows, (j) => range(cols, (i) => { const a = j * cols + i; const b = j * cols + ((i + 1) % cols); idx.push(a, b, a + cols, b, b + cols, a + cols); }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};
const oval = (t, uc, vc, ru, rv, k, p = 0.62) => {
  const c = Math.cos(t);
  const s = Math.sin(t);
  return face(uc + Math.sign(c) * Math.abs(c) ** p * ru, vc + Math.sign(s) * Math.abs(s) ** p * rv, k);
};
/** Rounded window on the face, following its curve. */
const pad = (uc, vc, ru, rv, k, bulge = 0) => {
  const rings = 8;
  const seg = 48;
  const pos = [];
  const idx = [];
  range(rings + 1, (j) => range(seg, (i) => { const r = j / rings; pos.push(...oval((i / seg) * TAU, uc, vc, ru * r, rv * r, k + bulge * (1 - r * r)).toArray()); }));
  range(rings, (j) => range(seg, (i) => { const a = j * seg + i; const b = j * seg + ((i + 1) % seg); idx.push(a, a + seg, b, b, a + seg, b + seg); }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};
const outline = (uc, vc, ru, rv, k, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(range(56, (i) => oval((i / 56) * TAU, uc, vc, ru, rv, k)), true), 112, r, 12, true);

const EYE = 0.43;
const LOOK = 0.1;
const skull = (M) => part('bot-skull', M, null, () => {
  const plate = pad(0, -0.02, 0.98, 0.5, 1.012);
  const grille = range(5, (i) => { const p = face(-0.16 + i * 0.08, -0.68, 1.006); return rbox(0.034, 0.1, 0.03, p.x, p.y, p.z, 0.5, 0, 0, 0.012); });
  const rivets = [[-1.25, 0.25], [1.25, 0.25], [-1.25, -0.4], [1.25, -0.4]].map(([u, v]) => new THREE.SphereGeometry(0.026, 12, 8).translate(...face(u, v, 1.0).toArray()));
  return [
    ['shell', [band(-1.52, 0.62, 1)]], ['glass', [plate]], ['gunmetal', [outline(0, -0.02, 0.98, 0.5, 1.01, 0.026)]],
    ['dark', [...grille, tube(range(24, (i) => face((i / 23) * TAU, 0.615, 1.001).toArray()), 0.01, 120, 6)]], ['steel', rivets],
  ];
});
const crown = (M) => part('bot-crown', M, null, () => {
  const fin = [1, -1].map((s) => {
    // Pointed ears
    const shape = [[0.4, 0.0], [0.98, -0.22], [0.92, 0.5]].map(([x, y]) => [s * x, B * 0.86 + y]);
    const s2 = new THREE.Shape();
    const [p, q, r] = shape;
    s2.moveTo(p[0], p[1]); s2.lineTo(q[0], q[1]);
    s2.quadraticCurveTo(lerp(q[0], r[0], 0.5) + s * 0.07, lerp(q[1], r[1], 0.5), r[0], r[1]);
    s2.quadraticCurveTo(lerp(p[0], r[0], 0.5) - s * 0.0, lerp(p[1], r[1], 0.5) + 0.08, p[0], p[1]);
    return new THREE.ExtrudeGeometry(s2, { depth: 0.2, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.05, bevelSegments: 4, curveSegments: 10 }).translate(0, 0, -0.1);
  });
  const stripe = [-0.075, 0.075].map((x) => tube(range(18, (i) => { const a = lerp(0.68, Math.PI - 0.68, i / 17); const p = face(0, a > Math.PI / 2 ? Math.PI - a : a, 1.004); return [x, p.y, a > Math.PI / 2 ? -p.z : p.z]; }), 0.022, 60, 8));
  return [['shell', [band(0.63, 1.5, 1, 12)]], ['accent', [...fin, ...stripe]]];
});
/** Flying goggles: two frames, a bridge and the strap round the back. */
const goggles = (M) => part('bot-goggles', M, null, () => {
  const side = (s) => [outline(s * EYE, LOOK, 0.36, 0.33, 1.075, 0.06)];
  const bolts = [1, -1].flatMap((s) => range(8, (i) => new THREE.SphereGeometry(0.018, 10, 6).translate(...oval((i / 8) * TAU + 0.39, s * EYE, LOOK, 0.36, 0.33, 1.14).toArray())));
  const strap = band(LOOK - 0.1, LOOK + 0.1, 1.03, 4);
  // Keep the strap off the face
  const kept = [];
  const p = strap.attributes.position;
  for (let i = 0; i < strap.index.count; i += 3) {
    const t = [0, 1, 2].map((k) => strap.index.array[i + k]);
    if (t.every((v) => Math.abs(Math.atan2(p.getX(v), p.getZ(v))) > 0.78)) kept.push(...t);
  }
  strap.setIndex(kept);
  return [
    ['accent', [...side(1), ...side(-1)]], ['steel', bolts], ['rubber', [strap]],
    ['gunmetal', [tube([face(-0.1, LOOK + 0.06, 1.09), face(0, LOOK + 0.1, 1.14), face(0.1, LOOK + 0.06, 1.09)].map((v) => v.toArray()), 0.045, 20, 10), ...[1, -1].map((s) => { const v = face(s * 0.86, LOOK, 1.06); return rbox(0.1, 0.24, 0.12, v.x, v.y, v.z, 0, s * 0.86, 0, 0.03); })]],
    ['visor', [pad(EYE, LOOK, 0.34, 0.31, 1.05, 0.04), pad(-EYE, LOOK, 0.34, 0.31, 1.05, 0.04)]],
  ];
});
const eye = (M, s) => part(`bot-eye-${s}`, M, null, () => {
  const c = face(s * EYE, LOOK, 1.1);
  return [['glow', [pad(s * EYE, LOOK, 0.1, 0.185, 1.112, 0.012).translate(-c.x, -c.y, -c.z)]]];
});
const ear = (M) => part('bot-ear', M, null, () => {
  const alongX = (pts) => turned(pts, 48, 0, 0, 0, 0, 0, -Math.PI / 2);
  return [
    ['accent', [alongX([[0.24, 0.02], [0.31, 0.04], [0.33, 0.1], [0.31, 0.16], [0.24, 0.18]])]],
    ['gunmetal', [alongX([[0, 0], [0.26, 0], [0.26, 0.15], [0.2, 0.17], [0, 0.17]])]],
    ['neon', [at(new THREE.TorusGeometry(0.15, 0.014, 8, 40), 0.172, 0, 0, 0, Math.PI / 2)]],
    ['steel', screws(0.02, range(6, (k) => [Math.cos((k / 6) * TAU) * 0.22, 0.165, Math.sin((k / 6) * TAU) * 0.22])).steel.map((g) => at(g, 0, 0, 0, 0, 0, -Math.PI / 2))],
  ];
});
const brain = (M) => part('bot-brain', M, null, () => {
  const bits = [...soic(-0.42, 0.24, 0), ...soic(0.44, 0.22, 0), ...soic(0.4, -0.26, 0)];
  return [
    ['pcbBot', [rbox(1.4, 0.05, 1.0, 0, 0, 0, 0, 0, 0, 0.014)]],
    ['gunmetal', [rbox(0.5, 0.1, 0.5, 0, 0.08, 0), ...range(9, (i) => rbox(0.028, 0.2, 0.48, -0.22 + i * 0.055, 0.22, 0, 0, 0, 0, 0.006))]],
    ['neon', [rbox(0.56, 0.02, 0.56, 0, 0.034, 0, 0, 0, 0, 0.006)]],
    ['copper', [-0.42, 0.42].map((x) => cyl(0.06, 0.06, 0.16, 20, x, 0.1, -0.02))],
    ...bits.map(([k, g]) => [k, [g]]),
  ];
});

const torso = (M) => part('bot-torso', M, null, () => {
  // Branch symbol on the chest
  const z = 0.45;
  const node = (x, y) => at(new THREE.TorusGeometry(0.055, 0.02, 8, 24), x, y, z);
  return [
    ['shell', [turned([[0, 0.42], [0.2, 0.42], [0.4, 0.34], [0.5, 0.14], [0.49, -0.08], [0.38, -0.32], [0.24, -0.42], [0, -0.42]], 56)]],
    ['accent', [turned([[0.495, 0.06], [0.512, 0.04], [0.512, -0.02], [0.495, -0.04]], 56)]],
    ['gunmetal', [cyl(0.15, 0.18, 0.2, 32, 0, 0.5, 0), turned([[0.2, -0.4], [0.27, -0.42], [0.29, -0.5], [0.23, -0.58], [0.15, -0.56]], 48)]],
    ['black', [rbox(0.4, 0.44, 0.05, 0, 0.06, 0.445, 0, 0, 0, 0.022)]],
    ['glow', [node(-0.08, 0.2), node(-0.08, -0.1), node(0.1, 0.12), tube([[-0.08, 0.14, z], [-0.08, 0.05, z], [-0.08, -0.04, z]], 0.016, 8, 6), tube([[0.1, 0.06, z], [0.09, 0.0, z], [0.0, -0.03, z], [-0.05, -0.06, z]], 0.016, 16, 6)].map((g) => g.translate(0, 0, 0.03))],
    ['neon', [at(new THREE.TorusGeometry(0.21, 0.026, 10, 48), 0, -0.56, 0, Math.PI / 2)]],
  ];
});
const upperArm = (M) => part('bot-arm', M, null, () => [
  ['gunmetal', [new THREE.SphereGeometry(0.12, 24, 16)]],
  ['shell', [at(turned([[0, 0.5], [0.09, 0.49], [0.115, 0.42], [0.105, 0.14], [0.07, 0.08], [0, 0.08]], 32), 0, 0, 0, 0, 0, -Math.PI / 2)]],
  ['accent', [at(turned([[0.112, 0.34], [0.122, 0.33], [0.12, 0.28], [0.108, 0.27]], 32), 0, 0, 0, 0, 0, -Math.PI / 2)]],
]);
const hand = (M) => part('bot-hand', M, null, () => [
  ['gunmetal', [new THREE.SphereGeometry(0.085, 20, 14)]],
  ['shell', [at(turned([[0, 0.36], [0.1, 0.35], [0.13, 0.26], [0.1, 0.06], [0, 0.04]], 32), 0, 0, 0, 0, 0, -Math.PI / 2)]],
  ['black', [...[-0.09, 0, 0.09].map((z) => tube([[0.33, 0.02, z], [0.43, 0.04, z * 1.25], [0.52, 0.0, z * 1.3]], 0.036, 14, 10)), tube([[0.2, 0.06, 0.1], [0.3, 0.17, 0.13], [0.38, 0.2, 0.12]], 0.036, 14, 10)]],
]);

const tray = (M) => part('bot-tray', M, null, () => {
  const w = WEEKS * PITCH + 0.24;
  const d = 7 * PITCH + 0.24;
  return [
    ['black', [rbox(w, 0.1, d, 0, 0.05, 0, 0, 0, 0, 0.03)]],
    ['gunmetal', [[1, 0], [-1, 0]].map(([s]) => rbox(0.07, 0.16, d + 0.06, s * (w / 2), 0.08, 0, 0, 0, 0, 0.02)).concat([1, -1].map((s) => rbox(w, 0.16, 0.07, 0, 0.08, s * (d / 2), 0, 0, 0, 0.02)))],
    ['neon', [rbox(w - 0.1, 0.012, 0.012, 0, 0.1, d / 2 + 0.036, 0, 0, 0, 0.004)]],
  ];
});
const HEIGHT = [0.06, 0.18, 0.36, 0.6, 0.92];
const cell = (M, level) => part(`bot-cell-${level}`, M, null, () => [
  [`level${level}`, [rbox(PITCH - 0.045, HEIGHT[level], PITCH - 0.045, 0, HEIGHT[level] / 2 + 0.1, 0, 0, 0, 0, 0.024)]],
]);

/** The history: a main line with a branch that leaves it and is merged again. */
const history = (M) => part('bot-history', M, null, () => {
  const main = (t) => [lerp(-2.75, 2.75, t), 1.35 + Math.sin(t * Math.PI) * 1.05, -0.95 - Math.sin(t * Math.PI) * 0.35];
  const side = (t) => { const m = main(lerp(0.2, 0.8, t)); return [m[0], m[1] + Math.sin(t * Math.PI) ** 0.7 * 0.62, m[2] - 0.05]; };
  const nodes = (f, list, r) => list.map((t) => new THREE.SphereGeometry(r, 20, 14).translate(...f(t)));
  const collars = (f, list, r) => list.map((t) => at(new THREE.TorusGeometry(r, 0.02, 8, 32), ...f(t)));
  return [
    ['neon', [tube(range(24, (i) => main(i / 23)), 0.024, 120, 8), ...nodes(main, [0, 0.2, 0.35, 0.5, 0.65, 0.8, 1], 0.075)]],
    ['glow', [tube(range(20, (i) => side(i / 19)), 0.02, 90, 8), ...nodes(side, [0.24, 0.5, 0.76], 0.07)]],
    ['steel', [...collars(main, [0, 0.2, 0.35, 0.5, 0.65, 0.8, 1], 0.12), ...collars(side, [0.24, 0.5, 0.76], 0.115)]],
  ];
});

export function botModel({ palette, lite, reduced }) {
  setGrain(0.5);
  const M = library({ lite });
  const green = (color, power) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: power, roughness: 0.42 });
  Object.assign(M, {
    level0: new THREE.MeshStandardMaterial({ color: '#1b222d', roughness: 0.6 }), level1: green('#0e4429', 0.35), level2: green('#006d32', 0.4), level3: green('#26a641', 0.45), level4: green('#39d353', 0.55),
    glow: new THREE.MeshStandardMaterial({ color: '#04140a', emissive: '#4dff88', emissiveIntensity: 2.1 }),
    neon: new THREE.MeshStandardMaterial({ color: '#05080f', emissive: palette.glow.clone(), emissiveIntensity: 2.4 }),
    accent: M.canopy.clone(), visor: M.glass.clone(),
    pcbBot: new THREE.MeshStandardMaterial({ map: circuitBoard('bot', { base: '#0d2018', trace: '#1a3d2c', density: 200, seed: 27 }), roughness: 0.42, metalness: 0.2 }),
  });
  M.accent.color.set('#2f6bd8');
  M.visor.color.set('#071a24');
  M.shell.color.set('#dfe3e9');

  const root = new THREE.Group();
  const board = new THREE.Group();
  board.position.set(0, FLOOR, 0.75);
  board.add(tray(M));
  root.add(board);
  const known = window.contributionLevels;
  const rnd = seeded(14);
  const levels = known?.length >= WEEKS * 7 ? known.slice(-WEEKS * 7) : range(WEEKS * 7, () => Math.floor(rnd() * 2.2));
  const cells = levels.map((level, i) => {
    const w = Math.floor(i / 7);
    const c = cell(M, Math.min(4, Math.max(0, level)));
    c.position.set((w - (WEEKS - 1) / 2) * PITCH, 0, ((i % 7) - 3) * PITCH);
    board.add(c);
    return { c, w, d: i % 7, level };
  });
  const line = history(M);
  line.position.y = FLOOR + 0.55;
  root.add(line);

  const bot = new THREE.Group();
  root.add(bot);
  const body = torso(M);
  body.position.y = -1.42;
  bot.add(body);
  const head = new THREE.Group();
  bot.add(head);
  const top = crown(M);
  const lenses = goggles(M);
  const mind = brain(M);
  head.add(skull(M), top, lenses, mind);
  const eyes = [1, -1].map((s) => { const e = eye(M, s); head.add(e); return { e, home: face(s * EYE, LOOK, 1.1) }; });
  const pods = [1, -1].map((s) => { const p = ear(M); p.rotation.y = s > 0 ? 0 : Math.PI; p.position.set(s * (A - 0.04), -0.04, 0); head.add(p); return { p, s }; });
  const arms = [1, -1].map((s) => {
    const seat = new THREE.Group();
    seat.rotation.y = s > 0 ? 0 : Math.PI;
    seat.position.set(s * 0.56, -1.28, 0);
    bot.add(seat);
    const shoulder = new THREE.Group();
    seat.add(shoulder);
    shoulder.add(upperArm(M));
    const elbow = new THREE.Group();
    elbow.position.x = 0.54;
    shoulder.add(elbow);
    elbow.add(hand(M));
    return { shoulder, elbow, s };
  });

  const gaze = { x: 0, y: 0 };
  const aim = { x: 0, y: 0 };
  let shut = 0;
  let lift = 0;
  return {
    root, M,
    /** e: the helmet lifts off its electronics. fold: arms in, bot down on the graph. */
    pose({ e = 0, fold = 0 }) {
      shut = smooth(0, 0.8, fold);
      lift = smooth(0, 0.85, e);
      bot.position.set(0, 0.72 - shut * 0.5, -0.1);
      top.position.y = lift * 0.62;
      mind.position.y = 0.42 + lift * 0.34;
      lenses.position.set(0, 0, lift * 0.26);
      pods.forEach(({ p, s }) => { p.position.x = s * (A - 0.04 + lift * 0.2); });
      eyes.forEach(({ e: o, home }) => { o.position.copy(home); o.position.z += lift * 0.26; o.scale.setScalar(1); });
      arms.forEach(({ shoulder, elbow, s }) => {
        const wave = s > 0 ? 1 : 0;
        shoulder.rotation.z = lerp(lerp(-0.75, 0.5, wave), -1.5, shut);
        elbow.rotation.z = lerp(lerp(0.45, 0.85, wave), 0.1, shut);
        elbow.rotation.x = 0;
      });
      cells.forEach(({ c }) => { c.position.y = -shut * 0.02; });
      line.scale.setScalar(1);
      head.rotation.set(0, 0, 0);
      body.rotation.set(0, 0, 0);
    },
    look(x, y) { gaze.x = x; gaze.y = y; },
    tick(time, on, e, dt) {
      const k = reduced ? 1 : 1 - Math.exp(-dt * 5);
      aim.x = lerp(aim.x, gaze.x, k);
      aim.y = lerp(aim.y, gaze.y, k);
      bot.position.y += Math.sin(time * 1.6) * 0.07 * on;
      head.rotation.set(-aim.y * 0.22 * on, (aim.x * 0.5 + Math.sin(time * 0.7) * 0.08) * on, Math.sin(time * 0.9) * 0.05 * on);
      body.rotation.y = head.rotation.y * 0.35;
      arms[0].elbow.rotation.z += Math.sin(time * 5.5) * 0.32 * on * smooth(-0.2, 0.4, Math.sin(time * 0.8));
      arms[1].shoulder.rotation.z += Math.sin(time * 1.6 + 1) * 0.08 * on;
      // Blink every few seconds
      const blink = time % 3.7;
      if (on > 0.5 && blink < 0.16) eyes.forEach(({ e: o }) => o.scale.setScalar(0.25 + 0.75 * Math.abs(blink - 0.08) / 0.08));
      // A ripple runs through the year
      cells.forEach(({ c, w, d, level }) => { c.position.y += Math.max(0, Math.sin(time * 1.7 - w * 0.42 - d * 0.18)) ** 6 * (0.05 + level * 0.03) * on; });
    },
    setPalette(p) { M.neon.emissive.copy(p.glow); },
  };
}
