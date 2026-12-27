import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { at, rbox, cyl, turned, tube, screws, loft, airfoil, blades, part, setGrain, range, lerp, smooth, V2, V3, TAU } from './geometry';
import { library } from './materials';

/**
 * A turbofan that opens its cowls and slides apart into its modules: fan, compressor,
 * combustor, turbines and exhaust. Built around y with the intake at the top, then laid
 * on its side; local +x is up once it lies down.
 */
const row = ({ n, r0, r1, y, chord, pitch, twist = 0.35, thick = 0.12 }) => {
  const foil = airfoil(thick, 0.06, 5);
  const one = loft(range(4, (i) => {
    const t = i / 3;
    const a = pitch - twist * t;
    return foil.map(([u, v]) => {
      const c = (u - 0.45) * chord;
      const h = v * chord;
      return [lerp(r0, r1, t), y - c * Math.sin(a) + h * Math.cos(a), c * Math.cos(a) + h * Math.sin(a)];
    });
  }), 0.9);
  return range(n, (k) => one.clone().rotateY((k / n) * TAU));
};
const half = (points, side, seg = 40) => toCreasedNormals(new THREE.LatheGeometry(points.map(([r, y]) => V2(r, y)), seg, side > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI), 0.5);
const ring = (n, r, y, phase = 0) => range(n, (k) => [Math.cos((k / n) * TAU + phase) * r, y, Math.sin((k / n) * TAU + phase) * r]);
const hoop = (r, y, w, h = 0.03) => turned([[r, y + w / 2], [r + h, y + w / 2], [r + h, y - w / 2], [r, y - w / 2], [r, y + w / 2]], 64);
/** Arc around the engine on one side of the split line. */
const arc = (r, y, side, a0, a1, tubeR, rise = 0) => tube(range(12, (i) => {
  const a = lerp(a0, a1, i / 11);
  return [Math.cos(a) * r, y + rise * (i / 11), side * Math.sin(a) * r];
}), tubeR, 36, 8);

const fan = (M) => part('jet-fan', M, null, () => {
  const bolts = screws(0.018, ring(18, 0.34, 1.66));
  const spiral = tube(range(40, (i) => {
    const t = i / 39;
    const y = lerp(2.18, 1.76, t);
    const r = 0.335 * Math.sqrt(Math.max(0, (2.24 - y) / 0.52)) * 0.97 + 0.012;
    return [Math.cos(t * 7.5) * r, y, Math.sin(t * 7.5) * r];
  }), 0.014, 90, 6);
  return [
    ['blade', blades({ count: 20, radius: 1.37, root: 0.3, chord: 0.5, pitch: [1.05, 0.5], sweep: 0.1, stations: 12, thickness: 0.07 }).map((g) => at(g, 0, 1.52, 0))],
    ['black', [turned([[0, 2.24], [0.06, 2.225], [0.15, 2.14], [0.25, 1.98], [0.32, 1.8], [0.345, 1.7], [0.35, 1.66]], 56)]],
    ['white', [spiral]],
    ['gunmetal', [turned([[0.35, 1.66], [0.38, 1.65], [0.4, 1.4], [0.36, 1.3], [0, 1.3]], 56), cyl(0.13, 0.13, 0.5, 28, 0, 1.1, 0)]],
    ['steel', bolts.steel], ['dark', bolts.dark],
  ];
});

const intake = (M) => part('jet-intake', M, null, () => [
  ['chrome', [turned([[1.44, 2.02], [1.44, 2.12], [1.48, 2.22], [1.55, 2.27], [1.62, 2.24], [1.67, 2.14], [1.69, 2.02], [1.44, 2.02]], 96)]],
  ['black', [turned([[1.44, 2.02], [1.42, 1.9], [1.42, 1.78], [1.46, 1.78], [1.46, 2.02]], 96)]],
  ['dark', range(48, (k) => cyl(0.011, 0.011, 0.006, 8, 1.683, 2.07, 0, 0, 0, Math.PI / 2).rotateY((k / 48) * TAU))],
]);

const cowl = (M, side) => part(`jet-cowl-${side}`, M, null, () => {
  const outer = [[1.69, 2.01], [1.73, 1.7], [1.74, 1.3], [1.71, 0.7], [1.62, 0.1], [1.47, -0.45], [1.36, -0.75]];
  const inner = [[1.33, -0.74], [1.4, -0.4], [1.5, 0.1], [1.54, 0.7], [1.53, 1.3], [1.5, 1.75], [1.48, 2.01]];
  const outerAt = (y) => { const i = Math.max(1, outer.findIndex((p) => p[1] <= y)); const [a, b] = [outer[i - 1], outer[i]]; return lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1])); };
  const seam = (y) => arc(outerAt(y) + 0.002, y, side, 0.03, Math.PI - 0.03, 0.005);
  const latches = range(4, (i) => rbox(0.03, 0.14, 0.05, -(outerAt(1.6 - i * 0.55) + 0.004), 1.6 - i * 0.55, side * 0.06, 0, 0, 0, 0.01));
  const louvres = range(9, (i) => {
    const a = 1.15 + i * 0.09;
    const r = outerAt(0.42) + 0.004;
    return rbox(0.014, 0.34, 0.05, Math.cos(a) * r, 0.42, side * Math.sin(a) * r, 0, -side * a, 0.12, 0.004);
  });
  const chevrons = range(9, (i) => {
    const a0 = 0.02 + (i / 9) * (Math.PI - 0.04);
    const a1 = 0.02 + ((i + 1) / 9) * (Math.PI - 0.04);
    const p = (a, r, y) => [Math.cos(a) * r, y, side * Math.sin(a) * r];
    const mid = (a0 + a1) / 2;
    return loft([[a0, a1, -0.73], [lerp(a0, mid, 0.5), lerp(a1, mid, 0.5), -0.84], [mid - 0.02, mid + 0.02, -0.93]]
      .map(([u, v, y], k) => { const r = 1.36 - k * 0.03; return [p(u, r, y), p((u + v) / 2, r, y), p(v, r, y), p(v, r - 0.025, y), p((u + v) / 2, r - 0.025, y), p(u, r - 0.025, y)]; }), 0.6);
  });
  return [
    ['cowl', [half([...outer, ...inner, outer[0]], side, 48)]],
    ['stripe', [half([[1.7405, 1.42], [1.746, 1.4], [1.745, 1.3], [1.7385, 1.28]], side, 48)]],
    ['dark', [seam(1.72), seam(0.95), seam(0.12), ...louvres]],
    ['gunmetal', [...chevrons, ...latches]],
    ['steel', range(30, (k) => { const a = 0.08 + (k / 29) * (Math.PI - 0.16); const r = outerAt(0.88) + 0.002; return cyl(0.009, 0.009, 0.006, 7, Math.cos(a) * r, 0.88, side * Math.sin(a) * r, 0, -side * a, Math.PI / 2); })],
  ];
});

const guide = (M) => part('jet-guide', M, null, () => {
  const bolts = screws(0.016, ring(36, 1.44, 1.03));
  return [
    ['alu', row({ n: 40, r0: 0.96, r1: 1.4, y: 0.82, chord: 0.24, pitch: 1.35, twist: 0.1 })],
    ['gunmetal', [turned([[1.4, 1.02], [1.47, 1.02], [1.47, 0.98], [1.44, 0.95], [1.44, 0.7], [1.47, 0.67], [1.47, 0.62], [1.4, 0.62], [1.4, 1.02]], 80), turned([[0.94, 0.98], [0.97, 0.98], [0.97, 0.66], [0.94, 0.66], [0.94, 0.98]], 64)]],
    ['steel', bolts.steel], ['dark', bolts.dark],
  ];
});

const lowCompressor = (M) => part('jet-lpc', M, null, () => [
  ['alu', range(3, (i) => row({ n: 38, r0: 0.6 - i * 0.02, r1: 0.88 - i * 0.05, y: 0.74 - i * 0.2, chord: 0.15, pitch: 0.95 })).flat()],
  ['gunmetal', [turned([[0, 0.86], [0.56, 0.86], [0.61, 0.82], [0.57, 0.24], [0.5, 0.2], [0, 0.2]], 56), ...range(3, (i) => hoop(0.595 - i * 0.018, 0.64 - i * 0.2, 0.03, 0.014))]],
  ['brass', [hoop(0.61, 0.835, 0.018, 0.008)]],
]);
const highCompressor = (M) => part('jet-hpc', M, null, () => [
  ['steel', range(6, (i) => row({ n: 40, r0: 0.38 + i * 0.012, r1: 0.62 - i * 0.022, y: 0.08 - i * 0.125, chord: 0.1, pitch: 0.9, twist: 0.25 })).flat()],
  ['gunmetal', [turned([[0, 0.16], [0.34, 0.16], [0.38, 0.12], [0.45, -0.6], [0.42, -0.64], [0, -0.64]], 56)]],
  ['copper', range(5, (i) => hoop(0.392 + i * 0.012, 0.015 - i * 0.125, 0.022, 0.012))],
]);
const combustor = (M) => part('jet-combustor', M, null, () => {
  const nozzles = range(18, (k) => at(turned([[0, 0.1], [0.028, 0.1], [0.034, 0.06], [0.05, 0.04], [0.05, 0], [0.03, -0.02]], 16), 0.56, -0.7, 0).rotateY((k / 18) * TAU));
  const cans = range(18, (k) => at(turned([[0, 0.14], [0.05, 0.13], [0.075, 0.08], [0.08, -0.12], [0.06, -0.17], [0, -0.17]], 18), 0.56, -0.9, 0).rotateY((k / 18) * TAU));
  const feeds = range(18, (k) => tube([[0.76, -0.62, 0], [0.7, -0.58, 0], [0.6, -0.58, 0], [0.56, -0.64, 0]], 0.012, 14, 6).rotateY((k / 18) * TAU));
  return [
    ['heat', cans], ['brass', nozzles], ['steel', [...feeds, at(new THREE.TorusGeometry(0.77, 0.02, 10, 72), 0, -0.62, 0, Math.PI / 2)]],
    ['gunmetal', [hoop(0.66, -0.69, 0.05), hoop(0.64, -1.08, 0.05), cyl(0.38, 0.38, 0.44, 48, 0, -0.88, 0)]],
  ];
});
const turbine = (M) => part('jet-turbine', M, null, () => [
  ['hot', range(5, (i) => row({ n: 44, r0: 0.42, r1: 0.62 + i * 0.055, y: -1.2 - i * 0.17, chord: 0.13, pitch: -0.95, twist: -0.3, thick: 0.16 })).flat()],
  ['gunmetal', [turned([[0, -1.1], [0.4, -1.1], [0.43, -1.13], [0.43, -1.96], [0.38, -2.0], [0, -2.0]], 56)]],
  ['steel', [...range(4, (i) => hoop(0.43, -1.285 - i * 0.17, 0.03, 0.02)), ...screws(0.016, ring(20, 0.3, 0)).steel.map((g) => at(g, 0, -2.0, 0, Math.PI))]],
]);
const exhaust = (M) => part('jet-exhaust', M, null, () => [
  ['hot', [turned([[0.93, -2.0], [0.96, -2.0], [0.9, -2.3], [0.78, -2.62], [0.75, -2.62], [0.87, -2.3], [0.93, -2.0]], 72)]],
  ['gunmetal', [hoop(0.94, -2.03, 0.05), ...range(12, (k) => rbox(0.5, 0.2, 0.022, 0.66, -2.1, 0, 0, 0, 0, 0.008).rotateY((k / 12) * TAU))]],
  ['steel', screws(0.014, ring(28, 0.952, -2.005)).steel],
]);
const plug = (M) => part('jet-plug', M, null, () => [
  ['hot', [turned([[0, -2.02], [0.42, -2.04], [0.43, -2.12], [0.37, -2.4], [0.24, -2.75], [0.1, -3.0], [0, -3.04]], 56)]],
  ['gunmetal', [hoop(0.425, -2.1, 0.03, 0.012), hoop(0.3, -2.6, 0.016, 0.012)]],
]);

/** Core casing: one half of the split shell with its plumbing. */
const casing = (M, side) => part(`jet-casing-${side}`, M, null, () => {
  const o = [[0.97, 0.9], [0.95, 0.3], [0.74, 0.12], [0.68, -0.55], [0.84, -0.66], [0.84, -1.08], [0.76, -1.16], [0.82, -1.45], [0.96, -1.98]];
  const wall = [...o, ...[...o].reverse().map(([r, y]) => [r - 0.028, y]), o[0]];
  const flange = (r, y) => half([[r, y + 0.024], [r + 0.045, y + 0.024], [r + 0.045, y - 0.024], [r, y - 0.024]], side);
  const studs = (r, y, n) => range(n, (k) => { const a = ((k + 0.5) / n) * Math.PI; return cyl(0.012, 0.012, 0.075, 6, Math.cos(a) * (r + 0.025), y, side * Math.sin(a) * (r + 0.025)); });
  const run = (a, r0, r1, y0, y1) => tube([[r0, y0], [lerp(r0, r1, 0.3), lerp(y0, y1, 0.3)], [lerp(r0, r1, 0.7), lerp(y0, y1, 0.7)], [r1, y1]].map(([r, y], i) => {
    const b = a + (i > 1 ? 0.12 : 0);
    return [Math.cos(b) * r, y, side * Math.sin(b) * r];
  }), 0.017, 26, 7);
  return [
    ['alu', [half(wall, side, 40)]],
    ['gunmetal', [flange(0.95, 0.32), flange(0.74, 0.1), flange(0.68, -0.56), flange(0.84, -1.07), flange(0.95, -1.95),
      rbox(0.2, 0.5, 0.34, -0.92, -0.2, side * 0.2, 0, 0, 0, 0.04)]],
    ['steel', [...studs(0.95, 0.32, 14), ...studs(0.74, 0.1, 12), ...studs(0.84, -1.07, 12), arc(0.8, -0.1, side, 0.3, 2.5, 0.02), arc(0.77, -0.28, side, 0.5, 2.6, 0.016, 0.08)]],
    ['copper', [arc(0.89, -0.76, side, 0.15, 2.95, 0.02), arc(0.89, -0.98, side, 0.15, 2.95, 0.016), ...[0.6, 1.2, 1.9].map((a) => run(a, 0.79, 0.88, 0.02, -0.72))]],
    ['black', [run(2.3, 0.99, 0.92, 0.6, -1.6), run(0.9, 0.99, 0.94, 0.7, -1.4), cyl(0.09, 0.09, 0.3, 24, -0.98, 0.16, side * 0.2)]],
    ['brass', range(9, (k) => { const a = ((k + 0.5) / 9) * Math.PI; return cyl(0.022, 0.028, 0.06, 6, Math.cos(a) * 0.86, -0.87, side * Math.sin(a) * 0.86, 0, -side * a, -Math.PI / 2); })],
  ];
});

export function engineModel({ lite }) {
  setGrain(0.62);
  const M = library({ lite });
  const from = (base, color, roughness, metalness) => { const m = M[base].clone(); m.color.set(color); m.roughness = roughness; m.metalness = metalness; return m; };
  M.cowl = from('shell', '#aeb4bd', 0.34, 0.25);
  M.stripe = from('canopy', '#a3140f', 0.45, 0);
  M.blade = from('gunmetal', '#5b616c', 0.3, 1);
  M.chrome = from('steel', '#d3d7de', 0.13, 1);
  M.hot = from('copper', '#8d6a55', 0.36, 1);
  M.heat = new THREE.MeshStandardMaterial({ color: '#2a0d04', emissive: '#ff6a1f', emissiveIntensity: 1.5, roughness: 0.6 });

  const engine = new THREE.Group();
  const modules = [];
  const add = (object, slide, order = 0) => { engine.add(object); modules.push({ object, slide, order }); return object; };
  const spinning = new THREE.Group();
  spinning.add(fan(M));
  add(spinning, 1.05, 0.2);
  add(intake(M), 1.55, 0);
  add(guide(M), 0.62, 0.3);
  const spool = new THREE.Group();
  spool.add(lowCompressor(M));
  add(spool, 0.12, 0.35);
  const spool2 = new THREE.Group();
  spool2.add(highCompressor(M));
  add(spool2, -0.12, 0.4);
  add(combustor(M), -0.36, 0.35);
  const spool3 = new THREE.Group();
  spool3.add(turbine(M));
  add(spool3, -0.66, 0.3);
  add(exhaust(M), -1.05, 0.1);
  add(plug(M), -1.35, 0);
  const doors = [[1, cowl, 1.72], [-1, cowl, 1.72], [1, casing, 0.9], [-1, casing, 0.9]].map(([side, make, r], i) => {
    const hinge = new THREE.Group();
    hinge.position.x = r;
    const shell = make(M, side);
    shell.position.x = -r;
    hinge.add(shell);
    engine.add(hinge);
    return { hinge, side, outer: i < 2 };
  });
  engine.rotation.z = Math.PI / 2;
  engine.position.x = -0.2;
  const root = new THREE.Group();
  root.scale.setScalar(0.86);
  root.add(engine);

  let turn = 0;
  let heat = 0;
  return {
    root, M,
    /** e: cowls spread like wings, modules apart. fold: cowls half raised, modules pressed together. */
    pose({ e = 0, fold = 0 }) {
      modules.forEach(({ object, slide, order }) => { object.position.y = slide * smooth(0.25 + order * 0.3, 0.75 + order * 0.6, e) - slide * 0.12 * smooth(0.2, 1, fold); });
      doors.forEach(({ hinge, side, outer }) => {
        const open = outer ? smooth(0, 0.7, e) * 2.2 : smooth(0.16, 0.8, e) * 1.95;
        hinge.rotation.y = side * Math.max(open, smooth(0, 0.8, fold) * (outer ? 0.75 : 0.35));
      });
      heat = e;
    },
    spin(speed, dt) {
      turn += speed * dt;
      spinning.rotation.y = turn * 0.45;
      spool.rotation.y = turn * 0.45;
      spool2.rotation.y = -turn * 0.8;
      spool3.rotation.y = turn * 0.6;
    },
    tick(time) { M.heat.emissiveIntensity = 1.1 + heat * 1.2 + Math.sin(time * 9) * 0.12 + Math.sin(time * 23) * 0.08; },
    setPalette() {},
  };
}
