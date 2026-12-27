import * as THREE from 'three';
import { at, rbox, cyl, turned, tube, screws, loft, part, setGrain, range, seeded, lerp, smooth, V3, TAU } from './geometry';
import { library } from './materials';
import { FLOOR } from './drone';

/**
 * JARVIS, the voice assistant project, as a machine: a glowing core behind armour petals,
 * a crown of pistons that moves like a voice on a level meter, and three gimbal rings
 * turning around it in a cradle.
 */
const SCALE = 0.86;
const BARS = 64;
const ring = (n, r, y, phase = 0) => range(n, (k) => [Math.cos((k / n) * TAU + phase) * r, y, Math.sin((k / n) * TAU + phase) * r]);
const around = (n, make) => range(n, (k) => make(k).rotateY((k / n) * TAU));

const heart = (M) => part('core-heart', M, null, () => {
  const ico = new THREE.IcosahedronGeometry(0.56, 1);
  const edges = new THREE.EdgesGeometry(ico, 1).attributes.position;
  const struts = [];
  const nodes = new Map();
  for (let i = 0; i < edges.count; i += 2) {
    const a = V3().fromBufferAttribute(edges, i);
    const b = V3().fromBufferAttribute(edges, i + 1);
    const g = new THREE.CylinderGeometry(0.013, 0.013, a.distanceTo(b), 8);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), b.clone().sub(a).normalize()));
    struts.push(g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2));
    [a, b].forEach((p) => nodes.set(p.toArray().map((v) => v.toFixed(2)).join(), p));
  }
  return [
    ['plasma', [new THREE.IcosahedronGeometry(0.36, 3)]],
    ['steel', struts],
    ['brass', [...nodes.values()].map((p) => new THREE.SphereGeometry(0.028, 12, 8).translate(p.x, p.y, p.z))],
  ];
});

const hub = (M) => part('core-hub', M, null, () => {
  const bolts = screws(0.016, ring(24, 0.84, 0.075));
  const poles = [1, -1].flatMap((s) => {
    const flip = s > 0 ? 0 : Math.PI;
    return [at(turned([[0, 1.42], [0.1, 1.42], [0.13, 1.38], [0.13, 1.3], [0.24, 1.26], [0.3, 1.18], [0.3, 1.12], [0.18, 1.1], [0.14, 0.7], [0, 0.66]], 44), 0, 0, 0, flip)];
  });
  return [
    ['gunmetal', [turned([[0.76, 0.06], [0.9, 0.07], [0.92, 0.05], [0.92, -0.05], [0.9, -0.07], [0.76, -0.06], [0.76, 0.06]], 80), ...poles]],
    ['copper', [1, -1].flatMap((s) => range(7, (i) => at(new THREE.TorusGeometry(0.165, 0.02, 8, 32), 0, s * (0.76 + i * 0.045), 0, Math.PI / 2)))],
    ['neon', [at(new THREE.TorusGeometry(0.755, 0.01, 8, 80), 0, 0, 0, Math.PI / 2)]],
    ['steel', [...bolts.steel, ...bolts.steel.map((g) => at(g.clone(), 0, 0, 0, Math.PI))]], ['dark', bolts.dark],
  ];
});
const piston = (M) => part('core-piston', M, null, () => [
  ['black', [rbox(0.24, 0.1, 0.05, 0.98, 0, 0, 0, 0, 0, 0.01)]],
  ['neon', [rbox(0.018, 0.07, 0.034, 1.107, 0, 0, 0, 0, 0, 0.004)]],
  ['steel', [cyl(0.012, 0.012, 0.16, 8, 0.86, 0, 0, 0, 0, Math.PI / 2)]],
]);

const petal = (M) => part('core-petal', M, null, () => {
  const n = 9;
  const width = (TAU / 8) * 0.94;
  const patch = (r0, r1, t0, t1, w) => loft(range(7, (i) => {
    const phi = lerp(-w / 2, w / 2, i / 6);
    const line = (r) => range(n, (k) => { const t = lerp(t0, t1, k / (n - 1)); return [Math.sin(t) * Math.cos(phi) * r, Math.cos(t) * r, Math.sin(t) * Math.sin(phi) * r]; });
    return [...line(r1), ...line(r0).reverse()];
  }), 0.6);
  const on = (t, phi, r) => [Math.sin(t) * Math.cos(phi) * r, Math.cos(t) * r, Math.sin(t) * Math.sin(phi) * r];
  const vents = range(4, (i) => { const t = 0.72 + i * 0.09; return tube([-0.13, -0.05, 0.05, 0.13].map((p) => on(t, p, 1.312)), 0.014, 12, 6); });
  const rivets = [[0.36, 0.2], [0.36, -0.2], [1.1, 0.3], [1.1, -0.3]].map(([t, p]) => new THREE.SphereGeometry(0.02, 10, 6).translate(...on(t, p, 1.29)));
  return [
    ['armour', [patch(1.2, 1.25, 0.24, 1.19, width)]],
    ['plate', [patch(1.25, 1.3, 0.42, 1.04, width * 0.66)]],
    ['dark', vents], ['steel', rivets],
    ['neon', [tube(range(8, (i) => on(1.13, lerp(-width * 0.4, width * 0.4, i / 7), 1.256)), 0.009, 20, 6)]],
  ];
});

/** A gimbal ring lying flat, with its bearings on the x axis. */
const gimbal = (M, key, r, { w, h, teeth, coils }) => part(`core-ring-${key}`, M, null, () => {
  const bolts = screws(0.018, ring(teeth, r + w / 2, h / 2));
  const lines = range(4, (k) => {
    const a = k * (TAU / 4) + 0.32;
    return tube(range(12, (i) => { const b = a + (i / 11) * 0.92; return [Math.cos(b) * (r + w + 0.004), 0, Math.sin(b) * (r + w + 0.004)]; }), 0.012, 30, 6);
  });
  const bearing = [0, Math.PI].map((a) => cyl(0.075, 0.075, 0.16, 28, r + w + 0.06, 0, 0, 0, 0, Math.PI / 2).rotateY(a));
  const wound = range(coils || 0, (k) => range(9, (i) => at(new THREE.TorusGeometry(0.13, 0.017, 8, 22), r + w / 2, 0, (i - 4) * 0.032).rotateY(((k + 0.5) / coils) * TAU))).flat();
  return [
    [key === 'b' ? 'plate' : 'armour', [turned([[r, h / 2 - 0.015], [r + 0.015, h / 2], [r + w - 0.015, h / 2], [r + w, h / 2 - 0.015], [r + w, -h / 2 + 0.015], [r + w - 0.015, -h / 2], [r + 0.015, -h / 2], [r, -h / 2 + 0.015], [r, h / 2 - 0.015]], 96)]],
    ['gunmetal', [...around(teeth, () => rbox(0.05, h * 0.62, 0.05, r - 0.018, 0, 0, 0, 0, 0, 0.008)), ...bearing]],
    ['neon', lines], ['steel', bolts.steel], ['dark', bolts.dark],
    ['brass', [0, Math.PI].map((a) => at(new THREE.TorusGeometry(0.078, 0.013, 8, 28), r + w + 0.05, 0, 0, 0, Math.PI / 2).rotateY(a))],
    ...(wound.length ? [['copper', wound]] : []),
  ];
});

const cradle = (M) => part('core-cradle', M, null, () => {
  const Y = FLOOR / SCALE;
  const X = 2.36;
  const arm = (s) => loft(range(15, (i) => {
    const t = i / 14;
    const a = lerp(0.42, Math.PI / 2, t);
    // A quarter arc from the plinth up to the bearing, slimmer towards the top
    const x = s * Math.sin(a) * (X + 0.14);
    const y = lerp(Y + 0.12, 0.16, 1 - Math.cos(t * Math.PI * 0.5));
    const w = lerp(0.24, 0.13, t);
    const d = lerp(0.12, 0.07, t);
    const lean = lerp(0.2, 1, t);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [x + u * d * lean, y + u * d * (1 - lean), v * w]);
  }), 0.5);
  const bolts = screws(0.04, ring(16, 1.2, Y + 0.1));
  return [
    ['armour', [turned([[0, 0.14], [0.9, 0.14], [0.98, 0.1], [1.34, 0.1], [1.4, 0.06], [1.4, 0], [0, 0]], 88, 0, Y, 0), arm(1), arm(-1)]],
    ['neon', [at(new THREE.TorusGeometry(0.94, 0.012, 8, 88), 0, Y + 0.128, 0, Math.PI / 2)]],
    ['gunmetal', [1, -1].flatMap((s) => [cyl(0.17, 0.17, 0.16, 40, s * (X + 0.06), 0, 0, 0, 0, Math.PI / 2), cyl(0.1, 0.1, 0.26, 32, s * (X + 0.08), 0, 0, 0, 0, Math.PI / 2)])],
    ['steel', bolts.steel], ['dark', bolts.dark],
    ['rubber', [1, -1].map((s) => tube([[s * (X + 0.14), -0.12, 0.1], [s * (X + 0.1), -0.9, 0.24], [s * 1.95, Y + 0.6, 0.32], [s * 1.2, Y + 0.12, 0.4]], 0.026, 40, 8))],
  ];
});

export function reactorModel({ palette, lite }) {
  setGrain(0.6);
  const M = library({ lite });
  M.armour = M.shell.clone();
  M.armour.color.set('#2b303a');
  M.armour.metalness = 0.75;
  M.armour.roughness = 0.34;
  M.plate = M.shell.clone();
  M.plate.color.set('#a7adb7');
  M.plate.metalness = 0.5;
  M.neon = new THREE.MeshStandardMaterial({ color: '#05080f', emissive: palette.glow.clone(), emissiveIntensity: 2.8 });
  M.plasma = new THREE.MeshStandardMaterial({ color: '#0a1020', emissive: palette.glow.clone(), emissiveIntensity: 2.4, roughness: 0.4 });

  const root = new THREE.Group();
  root.scale.setScalar(SCALE);
  root.add(cradle(M));
  // Rings hang in one another: each turns on the bearings of the next one out
  const outer = new THREE.Group();
  outer.add(gimbal(M, 'c', 2.02, { w: 0.16, h: 0.2, teeth: 48, coils: 8 }));
  root.add(outer);
  const middle = new THREE.Group();
  const seat = new THREE.Group();
  seat.rotation.y = Math.PI / 2;
  middle.add(seat);
  seat.add(gimbal(M, 'b', 1.72, { w: 0.12, h: 0.15, teeth: 40 }));
  outer.add(middle);
  const inner = new THREE.Group();
  inner.add(gimbal(M, 'a', 1.46, { w: 0.1, h: 0.12, teeth: 32 }));
  middle.add(inner);
  const body = new THREE.Group();
  body.add(hub(M));
  root.add(body);
  const centre = heart(M);
  body.add(centre);
  const petals = [1, -1].flatMap((s) => range(8, (k) => {
    const frame = new THREE.Group();
    frame.rotation.set(s > 0 ? 0 : Math.PI, (k / 8) * TAU, 0);
    const p = petal(M);
    frame.add(p);
    body.add(frame);
    return { p, k };
  }));
  const rnd = seeded(3);
  const bars = range(BARS, (k) => {
    const frame = new THREE.Group();
    frame.rotation.y = (k / BARS) * TAU;
    const p = piston(M);
    frame.add(p);
    body.add(frame);
    return { p, k, seed: rnd() };
  });

  const lamp = { at: V3(0, 0, 0), power: 14 };
  let turn = 0;
  let closing = 0;
  return {
    root, M, lamp,
    /** e: petals open and the core shows. fold: rings line up flat, everything shut. */
    pose({ e = 0, fold = 0 }) {
      closing = smooth(0, 0.8, fold);
      petals.forEach(({ p, k }) => {
        const o = smooth((k % 2) * 0.14, 0.86 + (k % 2) * 0.14, e);
        p.position.set(o * 0.3, o * 0.16, 0);
        p.rotation.z = -o * 0.62;
      });
      bars.forEach(({ p }) => { p.position.x = -0.1 * closing; });
      const loose = 1 - closing;
      outer.rotation.x = lerp(0, Math.PI / 2 + Math.sin(turn * 0.35) * 0.5, loose);
      middle.rotation.z = lerp(0, turn * 0.5, loose);
      inner.rotation.x = lerp(0, turn * 0.8, loose);
      body.rotation.y = turn * 0.12;
    },
    tick(time, on, e, dt) {
      turn = (turn + dt * (0.8 + e * 0.5)) % (TAU * 100);
      // A voice: a few slow syllables shaping faster ripples round the crown
      const talk = 0.35 + 0.65 * Math.max(0, Math.sin(time * 1.9) * 0.6 + Math.sin(time * 3.7 + 1) * 0.4);
      bars.forEach(({ p, k, seed }) => {
        const a = (k / BARS) * TAU;
        const level = Math.abs(Math.sin(a * 4 + time * 2.6) * 0.55 + Math.sin(a * 9 - time * 5.2 + seed) * 0.45);
        p.position.x += level * talk * 0.24 * on;
      });
      M.plasma.emissiveIntensity = 1.7 + talk * 1.5;
      lamp.power = 8 + talk * 9 * (0.4 + e * 0.6);
      centre.rotation.set(time * 0.5, time * 0.7, 0);
    },
    setPalette(p) { M.neon.emissive.copy(p.glow); M.plasma.emissive.copy(p.glow); },
  };
}
