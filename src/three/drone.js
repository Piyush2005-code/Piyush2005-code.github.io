import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  at, box, rbox, cyl, turned, slab, stadium, hole, slot, tube, screws, trussPlate, loft, blades, mirrorZ,
  part, setGrain, range, lerp, smooth, clamp01, V2, V3, TAU,
} from './geometry';
import { library } from './materials';
import { buildStack } from './board';

/**
 * Piyush's own quadcopter, rebuilt from the CAD renders and footage in /public
 * (quadcopter-isometric.png, videos/quadcopter-demo*.mp4) as live geometry. Every part
 * knows where it goes in the exploded view, and every limb hangs on a real hinge so the
 * machine can fold itself up.
 */
export const FLOOR = -2.05;
const REACH = 2.72; // hub to motor
const ARMS = range(4, (i) => Math.PI / 4 + (i * Math.PI) / 2);

/* ── Parts ─────────────────────────────────────────────────────────────── */

function framePlate(window) {
  const pts = ARMS.flatMap((a) => {
    const d = V2(Math.cos(a), Math.sin(a));
    const s = V2(-d.y, d.x);
    const p = (r, w) => V2(d.x * r + s.x * w, d.y * r + s.y * w);
    return [p(0.74, -0.34), p(1.2, -0.3), p(1.28, -0.2), p(1.28, 0.2), p(1.2, 0.3), p(0.74, 0.34)];
  });
  const shape = new THREE.Shape(pts);
  ARMS.forEach((a) => [[1.12, 0.17], [1.12, -0.17], [0.86, 0.2], [0.86, -0.2]].forEach(([r, w]) => {
    shape.holes.push(hole(Math.cos(a) * r - Math.sin(a) * w, Math.sin(a) * r + Math.cos(a) * w, 0.026));
  }));
  if (window) shape.holes.push(new THREE.Path([V2(-0.44, -0.36), V2(-0.44, 0.36), V2(0.44, 0.36), V2(0.44, -0.36)]));
  else range(7, (i) => shape.holes.push(slot(-0.36 + i * 0.12, 0, 0.2, 0.026, Math.PI / 2)));
  return slab(shape, 0.045, 0.006);
}

const plateBolts = (y) => ARMS.flatMap((a) => [[1.12, 0.17], [1.12, -0.17], [0.86, 0.2], [0.86, -0.2]]
  .map(([r, w]) => [Math.cos(a) * r - Math.sin(a) * w, y, -(Math.sin(a) * r + Math.cos(a) * w)]));

const topPlate = (M, line) => part('top-plate', M, line, () => {
  const bolts = screws(0.036, plateBolts(0.045));
  const tray = new THREE.Shape([V2(-0.42, -0.34), V2(0.42, -0.34), V2(0.42, 0.34), V2(-0.42, 0.34)]);
  range(5, (i) => tray.holes.push(slot(-0.28 + i * 0.14, 0, 0.17, 0.035, Math.PI / 2 + 0.12)));
  const posts = ARMS.flatMap((a) => [0.22, -0.22].map((w) => {
    const p = [Math.cos(a) * 0.68 - Math.sin(a) * w, Math.sin(a) * 0.68 + Math.cos(a) * w];
    return cyl(0.03, 0.03, 0.42, 6, p[0], -0.21, p[1]);
  }));
  return [
    ['weave', [framePlate(true)], true], ['nylon', [at(slab(tray, 0.03, 0.004), 0, -0.03, 0)], true],
    ['steel', bolts.steel], ['dark', bolts.dark], ['brass', posts],
  ];
});

const bottomPlate = (M, line) => part('bottom-plate', M, line, () => {
  const bolts = screws(0.03, plateBolts(0.045));
  return [['weave', [framePlate(false)], true], ['steel', bolts.steel], ['dark', bolts.dark]];
});

/** The onboard computer: carrier board, module and the gold heatsink from the CAD model. */
const computer = (M, line) => part('computer', M, line, () => {
  const fins = range(9, (i) => rbox(0.5, 0.17, 0.02, 0, 0.23, -0.2 + i * 0.05, 0, 0, 0, 0.004));
  const ports = [
    ['steel', [rbox(0.16, 0.13, 0.13, -0.32, 0.09, 0.36), rbox(0.16, 0.13, 0.13, -0.14, 0.09, 0.36), rbox(0.13, 0.05, 0.1, 0.04, 0.05, 0.37)]],
    ['dark', [box(0.12, 0.035, 0.01, -0.32, 0.12, 0.426), box(0.12, 0.035, 0.01, -0.32, 0.06, 0.426), box(0.12, 0.035, 0.01, -0.14, 0.12, 0.426), box(0.12, 0.035, 0.01, -0.14, 0.06, 0.426), box(0.09, 0.02, 0.01, 0.04, 0.05, 0.421)]],
    ['black', [rbox(0.13, 0.12, 0.13, 0.2, 0.08, 0.36), rbox(0.5, 0.07, 0.07, 0, 0.055, -0.38)]],
    ['gold', range(20, (i) => box(0.012, 0.07, 0.012, -0.22 + (i % 10) * 0.049, 0.11, -0.395 + Math.floor(i / 10) * 0.03))],
  ];
  const caps = range(6, (i) => turned([[0, 0.09], [0.03, 0.09], [0.034, 0.08], [0.034, 0]], 16, 0.36, 0.02, -0.28 + i * 0.1));
  return [
    ['pcbBlack', [rbox(0.86, 0.028, 0.84, 0, 0.005, 0, 0, 0, 0, 0.006), rbox(0.56, 0.022, 0.5, 0, 0.08, 0, 0, 0, 0, 0.005)], true],
    ['brass', [rbox(0.54, 0.05, 0.46, 0, 0.12, 0, 0, 0, 0, 0.006), ...fins], true], ...ports, ['alu', caps],
  ];
});

/** Stereo depth camera in its vented holder, as modelled in the footage. */
const depthCamera = (M, line) => part('depth-camera', M, line, () => {
  const vents = range(16, (i) => box(0.017, 0.006, 0.09, -0.3 + i * 0.04, 0.156, -0.01, 0, 0.35));
  const body = at(new THREE.ExtrudeGeometry(stadium(0.31, 0.135), { depth: 0.16, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 4, curveSegments: 14 }), 0, 0, -0.1);
  const face = at(new THREE.ExtrudeGeometry(stadium(0.3, 0.108), { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1, curveSegments: 14 }), 0, 0, 0.078);
  const ring = stadium(0.32, 0.19);
  ring.holes.push(new THREE.Path(stadium(0.31, 0.158).getPoints(14).reverse()));
  const holder = at(new THREE.ExtrudeGeometry(ring, { depth: 0.2, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 14 }), 0, 0, -0.12);
  const lugs = [-1, 1].flatMap((s) => range(4, (i) => turned([[0.024, 0.03], [0.05, 0.03], [0.055, 0.02], [0.055, -0.02], [0.05, -0.03], [0.024, -0.03]], 20, -0.27 + i * 0.18, s * 0.225, -0.02, Math.PI / 2)));
  const eyes = [-0.27, -0.06, 0.27];
  return [
    ['shell', [body], true], ['glass', [face]], ['nylon', [holder, ...lugs, rbox(0.5, 0.3, 0.03, 0, 0, -0.17)], true],
    ['dark', [...vents, ...range(14, (i) => box(0.016, 0.006, 0.12, -0.28 + (i % 7) * 0.092, i < 7 ? 0.2 : -0.2, -0.02, 0, 0.3))]],
    ['black', eyes.map((x) => turned([[0.044, 0], [0.056, 0.004], [0.062, 0.01], [0.062, 0]], 28, x, 0, 0.092, Math.PI / 2))],
    ['lens', eyes.map((x) => at(new THREE.SphereGeometry(0.052, 24, 10, 0, TAU, 0, 0.9), x, 0, 0.062, Math.PI / 2))],
    ['ledRed', [cyl(0.012, 0.012, 0.004, 14, 0.1, 0, 0.098, Math.PI / 2)]],
  ];
});

const battery = (M, line) => part('battery', M, line, () => [
  ['black', [rbox(0.78, 0.26, 0.34, 0, 0, 0, 0, 0, 0, 0.03)], true],
  ['orange', [rbox(0.4, 0.266, 0.345, -0.08, 0, 0, 0, 0, 0, 0.03)]],
  ['rubber', [rbox(0.07, 0.285, 0.365, 0.22, 0, 0, 0, 0, 0, 0.02), rbox(0.07, 0.285, 0.365, -0.32, 0, 0, 0, 0, 0, 0.02)]],
  ['wireRed', [tube([[0.39, 0.05, 0.06], [0.52, 0.08, 0.08], [0.6, 0.2, 0.1], [0.5, 0.3, 0.12]], 0.021)]],
  ['wireBlack', [tube([[0.39, 0.05, 0.0], [0.5, 0.07, 0.0], [0.56, 0.2, 0.04], [0.46, 0.29, 0.06]], 0.021)]],
  ['yellow', [rbox(0.11, 0.08, 0.15, 0.45, 0.3, 0.09, 0, 0, 0.35, 0.02)]],
]);

const gps = (M, line) => part('gps', M, line, () => [
  ['black', [rbox(0.56, 0.07, 0.4, 0, 0, 0, 0, 0, 0, 0.012)], true],
  ['dark', range(8, (i) => box(0.03, 0.004, 0.09, -0.21 + (i % 4) * 0.14, 0.036, i < 4 ? 0.13 : -0.13))],
  ['orange', [rbox(0.3, 0.17, 0.28, 0, 0.12, 0, 0, 0, 0, 0.03), rbox(0.22, 0.03, 0.2, 0, 0.21, 0, 0, 0, 0, 0.014)], true],
  ['steel', [cyl(0.006, 0.006, 0.42, 8, 0.2, 0.22, -0.1)]],
]);

const CANOPY_SIDES = 10;
const canopy = (M, line) => part('canopy', M, line, () => {
  // Faceted shell: ten petals, each dipping to a screw tab at its rib.
  const shell = (offset) => {
    const pos = [];
    const p = (a, r, y) => [Math.cos(a) * (r - offset), y - offset * 0.6, Math.sin(a) * (r - offset)];
    range(CANOPY_SIDES, (i) => {
      const a0 = (i / CANOPY_SIDES) * TAU + Math.PI / 4;
      const a1 = a0 + TAU / CANOPY_SIDES;
      const am = (a0 + a1) / 2;
      const c = Math.cos(TAU / CANOPY_SIDES / 2);
      const T0 = p(a0, 0.43, 0.5); const T1 = p(a1, 0.43, 0.5);
      const S0 = p(a0, 1.04, 0.16); const S1 = p(a1, 1.04, 0.16);
      const L0 = p(a0, 1.09, 0.02); const L1 = p(a1, 1.09, 0.02);
      const Lm = p(am, 1.082 * c, 0.055);
      const Sm = [0, 1, 2].map((k) => (S0[k] + S1[k]) / 2);
      pos.push(...T0, ...T1, ...S0, ...S0, ...T1, ...S1);
      pos.push(...S0, ...Sm, ...L0, ...Sm, ...Lm, ...L0, ...S1, ...L1, ...Sm, ...Sm, ...L1, ...Lm);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.computeVertexNormals();
    return g;
  };
  const ribs = range(CANOPY_SIDES, (i) => {
    const a = (i / CANOPY_SIDES) * TAU + Math.PI / 4;
    return tube([[Math.cos(a) * 0.43, 0.503, Math.sin(a) * 0.43], [Math.cos(a) * 0.74, 0.331, Math.sin(a) * 0.74], [Math.cos(a) * 1.04, 0.163, Math.sin(a) * 1.04]], 0.0065, 6, 6);
  });
  const tabs = screws(0.024, range(CANOPY_SIDES, (i) => {
    const a = (i / CANOPY_SIDES) * TAU + Math.PI / 4;
    return [Math.cos(a) * 0.5, 0.468, Math.sin(a) * 0.5];
  }));
  const lid = new THREE.Shape();
  lid.absarc(0, 0, 0.375, 0, TAU);
  range(12, (i) => lid.holes.push(slot(Math.cos((i / 12) * TAU) * 0.25, Math.sin((i / 12) * TAU) * 0.25, 0.06, 0.02, (i / 12) * TAU)));
  return [
    ['canopyFlat', [shell(0)], true], ['canopyFlat', [shell(0.018)]], ['canopy', ribs],
    ['steel', tabs.steel], ['dark', [...tabs.dark, cyl(0.36, 0.36, 0.01, 40, 0, 0.5, 0)]],
    ['black', [
      turned([[0.36, 0.5], [0.45, 0.49], [0.462, 0.505], [0.455, 0.545], [0.43, 0.565], [0.385, 0.57], [0.375, 0.555]], 60),
      at(slab(lid, 0.03, 0.006, 24), 0, 0.53, 0), 
    ]],
  ];
});

const gimbal = (M, line) => part('gimbal', M, line, () => {
  const dampers = [[-0.18, -0.13], [0.18, -0.13], [-0.18, 0.13], [0.18, 0.13]];
  const yoke = tube([[0, 0.12, -0.08], [0.2, 0.1, -0.09], [0.33, 0.02, -0.06], [0.345, -0.1, 0]], 0.04, 24, 10);
  const yoke2 = tube([[0, 0.12, -0.08], [-0.2, 0.1, -0.09], [-0.33, 0.02, -0.06], [-0.345, -0.1, 0]], 0.04, 24, 10);
  const barrel = [
    turned([[0.12, 0], [0.165, 0.02], [0.17, 0.1], [0.155, 0.11], [0.155, 0.16], [0.165, 0.17], [0.165, 0.21], [0.15, 0.22], [0.125, 0.215], [0.115, 0.17], [0.1, 0.165]], 48, 0, -0.12, 0.13, Math.PI / 2),
  ];
  const knurl = range(36, (i) => {
    const a = (i / 36) * TAU;
    return box(0.012, 0.008, 0.06, Math.cos(a) * 0.17, -0.12 + Math.sin(a) * 0.17, 0.19, 0, 0, a);
  });
  return [
    ['weave', [rbox(0.52, 0.022, 0.38, 0, 0.34, 0), rbox(0.48, 0.022, 0.34, 0, 0.24, 0)], true],
    ['rubber', dampers.map(([x, z]) => turned([[0, 0.05], [0.028, 0.05], [0.045, 0.025], [0.05, 0], [0.045, -0.025], [0.028, -0.05], [0, -0.05]], 18, x, 0.29, z))],
    ['gunmetal', [cyl(0.095, 0.095, 0.08, 36, 0, 0.19, -0.02), ...[-1, 1].map((s) => turned([[0, 0.03], [0.085, 0.03], [0.095, 0.02], [0.095, -0.04], [0, -0.04]], 32, s * 0.355, -0.12, 0, 0, 0, -s * Math.PI / 2))]],
    ['black', [yoke, yoke2, cyl(0.06, 0.07, 0.06, 24, 0, 0.13, -0.05)]],
    ['nylon', [rbox(0.46, 0.34, 0.32, 0, -0.12, 0, 0, 0, 0, 0.07)], true],
    ['black', [...barrel, ...knurl]],
    ['alu', [turned([[0.156, 0.112], [0.172, 0.114], [0.172, 0.12], [0.156, 0.122]], 48, 0, -0.12, 0.13, Math.PI / 2)]],
    ['lens', [at(new THREE.SphereGeometry(0.17, 36, 12, 0, TAU, 0, 0.72), 0, -0.12, 0.16, Math.PI / 2)]],
    ['ledGreen', [cyl(0.01, 0.01, 0.01, 12, 0.18, 0.0, 0.16, Math.PI / 2)]],
    ['wireBlack', [tube([[0.1, 0.22, -0.1], [0.24, 0.16, -0.2], [0.3, 0, -0.2], [0.2, -0.08, -0.17]], 0.012)]],
  ];
});

const arm = (M, line) => part('arm', M, line, () => {
  const u = (x) => (x - 1.05) / (2.5 - 1.05);
  const top = (x) => lerp(0.175, 0.135, u(x));
  const bottom = (x) => lerp(-0.18, 0.055, Math.pow(clamp01(u(x)), 0.62));
  const half = (x) => lerp(0.135, 0.095, u(x));
  const sides = [1, -1].map((s) => at(trussPlate({ x0: 1.05, x1: 2.52, top, bottom, cells: 11, rim: 0.026, depth: 0.026 }), 0, 0, 0)
    .applyMatrix4(new THREE.Matrix4().makeTranslation(-1.05, 0, 0)).applyMatrix4(new THREE.Matrix4().makeRotationY(s * 0.028))
    .applyMatrix4(new THREE.Matrix4().makeTranslation(1.05, 0, s * 0.128)));
  // Cross-rods between the two side trusses
  const rods = range(15, (i) => {
    const x = 1.12 + i * 0.097;
    return cyl(0.011, 0.011, half(x) * 2, 8, x, (i % 2 ? top(x) : bottom(x)) + (i % 2 ? -0.014 : 0.014), 0, Math.PI / 2);
  });
  const skin = new THREE.Shape([V2(1.02, -0.15), V2(2.55, -0.105), V2(2.55, 0.105), V2(1.02, 0.15)]);
  range(6, (i) => skin.holes.push(slot(1.2 + i * 0.235, 0, 0.065, lerp(0.075, 0.05, i / 5))));
  // Root bracket: flanges top and bottom, web with an oval window
  const flange = new THREE.Shape([V2(0.72, -0.27), V2(1.0, -0.27), V2(1.18, -0.15), V2(1.18, 0.15), V2(1.0, 0.27), V2(0.72, 0.27)]);
  const web = new THREE.Shape([V2(0.78, -0.19), V2(1.14, -0.19), V2(1.08, 0), V2(1.14, 0.17), V2(0.78, 0.17)]);
  web.holes.push(slot(0.93, -0.01, 0.055, 0.045, Math.PI / 2));
  const webs = [0.13, -0.17].map((z) => at(new THREE.ExtrudeGeometry(web, { depth: 0.032, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 8 }), 0, 0, z));
  // Motor mount: ring with four curved windows
  const mount = new THREE.Shape();
  mount.absarc(REACH, 0, 0.255, 0, TAU);
  range(4, (k) => {
    const a = (k * Math.PI) / 2 + 0.25;
    const p = new THREE.Path();
    p.absarc(REACH, 0, 0.2, a, a + 1.05, false);
    p.absarc(REACH, 0, 0.115, a + 1.05, a, true);
    mount.holes.push(new THREE.Path(p.getPoints(8).reverse()));
  });
  mount.holes.push(hole(REACH, 0, 0.05));
  const bolts = screws(0.022, [...range(4, (k) => [REACH + Math.cos(k * 1.571 + 0.05) * 0.158, 0.152, Math.sin(k * 1.571 + 0.05) * 0.158]), [0.8, 0.205, 0.2], [0.8, 0.205, -0.2], [0.98, 0.205, 0.2], [0.98, 0.205, -0.2]]);
  const leads = [-0.034, 0, 0.034].map((z, i) => tube([[0.86, 0.05, z * 2], [1.12, 0.215, z], [1.5, 0.198 + (i % 2) * 0.006, z * 1.1], [2.05, 0.186, z], [2.44, 0.176, z * 0.9], [2.58, 0.2, z * 1.4]], 0.0135, 40, 7));
  return [
    ['nylon', [...sides, at(slab(skin, 0.02, 0.004), 0, 0.15, 0, 0, 0, -0.026).translate(0, 0.024, 0), at(slab(flange, 0.035, 0.006), 0, 0.17, 0), at(slab(flange, 0.035, 0.006), 0, -0.205, 0), ...webs, at(slab(mount, 0.045, 0.006, 20), 0, 0.107, 0)], true],
    ['nylon', [...rods, turned([[0.235, 0.107], [0.252, 0.09], [0.24, 0.06], [0.2, 0.05], [0.19, 0.107]], 44, REACH, 0, 0)]],
    ['steel', bolts.steel], ['dark', bolts.dark],
    ['wireRed', [leads[0]]], ['wireBlack', [leads[1]]], ['yellow', [leads[2]]],
    ['rubber', range(4, (i) => rbox(0.03, 0.03, 0.12, 1.35 + i * 0.32, 0.196 - i * 0.004, 0, 0, 0, 0, 0.012))],
    ['black', [rbox(0.34, 0.05, 0.15, 0.93, 0.02, 0, 0, 0, 0, 0.012)]],
  ];
});

const motorBase = (M, line) => part('motor-base', M, line, () => {
  const coils = range(12, (k) => {
    const a = (k / 12) * TAU;
    return at(new THREE.TorusGeometry(0.027, 0.0155, 8, 14), Math.cos(a) * 0.118, 0.105, Math.sin(a) * 0.118, 0, -a + Math.PI / 2, 0).scale(1, 1, 1);
  });
  const layers = coils.flatMap((c) => [c, c.clone().translate(0, 0.017, 0), c.clone().translate(0, -0.017, 0)]);
  const feet = range(4, (k) => rbox(0.1, 0.022, 0.06, Math.cos(k * 1.571 + 0.05) * 0.15, 0.012, Math.sin(k * 1.571 + 0.05) * 0.15, 0, -(k * 1.571 + 0.05), 0, 0.01));
  return [
    ['black', [turned([[0, 0.05], [0.12, 0.05], [0.15, 0.035], [0.15, 0.01], [0, 0]], 40), ...feet], true],
    ['gunmetal', [cyl(0.085, 0.085, 0.11, 28, 0, 0.1, 0), ...range(12, (k) => rbox(0.035, 0.085, 0.03, Math.cos((k / 12) * TAU) * 0.142, 0.105, Math.sin((k / 12) * TAU) * 0.142, 0, -(k / 12) * TAU, 0, 0.004))]],
    ['copper', layers],
  ];
});

const motorBell = (M, line) => part('motor-bell', M, line, () => {
  const wall = turned([[0.165, 0.045], [0.183, 0.045], [0.186, 0.052], [0.186, 0.168], [0.18, 0.18], [0.165, 0.18], [0.165, 0.045]], 56);
  const magnets = range(14, (k) => rbox(0.012, 0.11, 0.055, Math.cos((k / 14) * TAU) * 0.163, 0.108, Math.sin((k / 14) * TAU) * 0.163, 0, -(k / 14) * TAU, 0, 0.003));
  const spokes = range(6, (k) => rbox(0.13, 0.022, 0.05, Math.cos((k / 6) * TAU) * 0.115, 0.196, Math.sin((k / 6) * TAU) * 0.115, 0, -(k / 6) * TAU, -0.28, 0.008));
  return [
    ['black', [wall, ...spokes, turned([[0.03, 0.235], [0.058, 0.235], [0.068, 0.225], [0.07, 0.195], [0.03, 0.19]], 32)], true],
    ['alu', magnets],
    ['brass', [turned([[0.1865, 0.148], [0.1885, 0.15], [0.1885, 0.158], [0.1865, 0.16]], 56)]],
    ['steel', [cyl(0.02, 0.02, 0.24, 14, 0, 0.32, 0)]],
  ];
});

const rotor = (M, line, mirrored) => part(`rotor-${mirrored ? 'l' : 'r'}`, M, line, () => {
  const set = blades({ count: 3, radius: 1.17, root: 0.05, chord: 0.23, pitch: [0.68, 0.2], sweep: 0.09, stations: 26 });
  return [
    ['weave', mirrored ? set.map(mirrorZ) : set],
    ['black', [turned([[0.022, 0.05], [0.07, 0.05], [0.078, 0.04], [0.078, -0.035], [0.07, -0.045], [0.022, -0.045]], 32)], true],
    ['steel', [turned([[0.075, 0.05], [0.075, 0.062], [0.055, 0.066], [0.052, 0.1], [0.04, 0.14], [0.022, 0.17], [0.006, 0.185], [0, 0.187]], 28)]],
    ['steel', range(3, (k) => rbox(0.1, 0.02, 0.05, Math.cos((k / 3) * TAU) * 0.1, 0.045, -Math.sin((k / 3) * TAU) * 0.1, 0, (k / 3) * TAU, 0, 0.006))],
  ];
});

/* ── The upgrade: second rotors, struts, lidar, armour ──────────── */

const escPack = (M, line) => part('esc-pack', M, line, () => [
  ['black', [rbox(0.46, 0.06, 0.17, 1.62, 0.235, 0, 0, 0, -0.026, 0.014)]],
  ['brass', range(13, (i) => rbox(0.012, 0.075, 0.15, 1.42 + i * 0.033, 0.295 - i * 0.0009, 0, 0, 0, 0, 0.003))],
  ['neon', [0.15, -0.15].map((z) => rbox(0.86, 0.012, 0.012, 1.78, 0.02, z * 0.86, 0, z > 0 ? 0.028 : -0.028, 0.05, 0.004))],
  ['gunmetal', [turned([[0, 0.05], [0.03, 0.05], [0.034, 0.04], [0.034, 0]], 16, 2.0, 0.215, 0.045), turned([[0, 0.05], [0.03, 0.05], [0.034, 0.04], [0.034, 0]], 16, 2.0, 0.215, -0.045)]],
]);

/** Hydraulic strut: the sleeve hangs on the body, the rod on the arm, and they slide. */
const sleeve = (M, line) => part('strut-sleeve', M, line, () => [
  ['gunmetal', [turned([[0, 0], [0.034, 0], [0.04, 0.02], [0.04, 0.36], [0.046, 0.37], [0.046, 0.42], [0.024, 0.43]], 20)]],
  ['black', [turned([[0.041, 0.1], [0.044, 0.105], [0.044, 0.15], [0.041, 0.155]], 20), at(new THREE.TorusGeometry(0.036, 0.018, 8, 18), 0, -0.02, 0)]],
  ['brass', [cyl(0.012, 0.012, 0.06, 8, 0.046, 0.3, 0, 0, 0, Math.PI / 2)]],
]);
const rod = (M, line) => part('strut-rod', M, line, () => [
  ['steel', [cyl(0.02, 0.02, 0.5, 16, 0, -0.25, 0), at(new THREE.TorusGeometry(0.032, 0.016, 8, 18), 0, 0.02, 0)]],
]);

const lidar = (M, line) => part('lidar', M, line, () => [
  ['gunmetal', [turned([[0, 0], [0.2, 0], [0.215, 0.02], [0.215, 0.05], [0.19, 0.06], [0, 0.06]], 44), turned([[0, 0.235], [0.17, 0.235], [0.19, 0.225], [0.195, 0.2], [0.18, 0.19]], 44)]],
  ['glass', [turned([[0.178, 0.06], [0.184, 0.07], [0.184, 0.185], [0.178, 0.195]], 44)]],
  ['alu', range(24, (k) => rbox(0.012, 0.02, 0.03, Math.cos((k / 24) * TAU) * 0.2, 0.215, Math.sin((k / 24) * TAU) * 0.2, 0, -(k / 24) * TAU, 0, 0.003))],
  ['lens', [cyl(0.02, 0.02, 0.03, 16, 0, 0.125, 0.176, Math.PI / 2), cyl(0.014, 0.014, 0.03, 16, 0.05, 0.125, 0.169, Math.PI / 2, 0, 0)]],
  ['neon', [at(new THREE.TorusGeometry(0.187, 0.005, 6, 48), 0, 0.075, 0, Math.PI / 2)]],
]);

/** Shoulder armour over each arm root, with a louvred intake. */
const armour = (M, line) => part('armour', M, line, () => {
  const plate = (pts, t, x, y, z, rx, ry, rz) => at(at(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => V2(a, b))), { depth: t, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 }), 0, 0, 0, -Math.PI / 2), x, y, z, rx, ry, rz);
  return [
    ['canopy', [
      plate([[0, -0.3], [0.36, -0.22], [0.5, -0.1], [0.5, 0.1], [0.36, 0.22], [0, 0.3], [0.09, 0]], 0.028, 0.93, 0.315, 0, 0, 0, -0.13),
      ...[1, -1].map((s) => plate([[0, 0], [0.34, 0.02], [0.26, 0.12], [0.02, 0.15]], 0.02, 0.96, 0.29, s * 0.27, s * 1.15, 0, -0.1)),
    ]],
    ['dark', range(5, (i) => rbox(0.018, 0.012, 0.17 - i * 0.012, 1.09 + i * 0.05, 0.342 - i * 0.0065, 0, 0, 0, -0.5, 0.003))],
    ['white', [rbox(0.012, 0.004, 0.24, 1.355, 0.2985, 0, 0, 0, -0.13, 0.001)]],
    ['steel', screws(0.016, [[0.99, 0.35, 0.21], [0.99, 0.35, -0.21], [1.3, 0.31, 0.13], [1.3, 0.31, -0.13]]).steel],
    ['nylon', [[0.99, 0.2], [0.99, -0.2]].map(([x, z]) => cyl(0.022, 0.022, 0.12, 10, x, 0.27, z))],
  ];
});

const mast = (M, line) => part('mast', M, line, () => [
  ['black', [cyl(0.028, 0.034, 0.07, 14, 0, 0.03, 0), cyl(0.014, 0.017, 0.5, 10, 0, 0.3, 0), turned([[0, 0.6], [0.02, 0.59], [0.026, 0.55], [0.017, 0.5]], 14)]],
  ['steel', [turned([[0.018, 0.09], [0.024, 0.09], [0.024, 0.07], [0.018, 0.07]], 14)]],
]);

/**
 * Landing leg: one carbon arch from the hip to the ground, slotted for weight, with a
 * damper across the inside of the curve and a foot on a ball joint. Same frame as before:
 * the hip pivot is the origin, x points outwards, and the sole sits on the floor.
 */
const ARCH = new THREE.CubicBezierCurve(V2(-0.02, 0), V2(0.6, -0.1), V2(0.92, -0.74), V2(1.02, -1.6));
const archHalf = (t) => lerp(0.125, 0.046, t ** 0.85); // half depth of the leg
const archWide = (t) => lerp(0.085, 0.042, t); // half width
/** Point on the arch, `d` half depths towards the outside of the curve. */
const onArch = (t, d) => {
  const p = ARCH.getPoint(t);
  const g = ARCH.getTangent(t);
  const h = archHalf(t) * d;
  return V2(p.x - g.y * h, p.y + g.x * h);
};
const leg = (M, line) => part('leg', M, line, () => {
  const edge = (d, from = 0, to = 1, n = 30) => range(n + 1, (i) => onArch(lerp(from, to, i / n), d));
  const side = (s) => {
    const shape = new THREE.Shape([...edge(1), ...edge(-1).reverse()]);
    // Round-ended slots that shrink towards the foot
    let t = 0.17;
    range(7, (k) => {
      const len = lerp(0.1, 0.066, k / 6);
      const ends = (from, sign) => range(7, (i) => { const u = (i / 6) * Math.PI; return onArch(from + sign * Math.sin(u) * 0.016, Math.cos(u) * 0.56 * sign); });
      shape.holes.push(new THREE.Path([...ends(t + 0.016, -1), ...ends(t + len - 0.016, 1)].reverse()));
      t += len + 0.026;
    });
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.016, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 });
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i += 1) p.setZ(i, p.getZ(i) - 0.008 + s * (archWide(clamp01(-p.getY(i) / 1.6)) - 0.012));
    return g;
  };
  // Carbon caps along the outer and inner edges close the box
  const cap = (d, thick) => loft(range(31, (i) => {
    const t = i / 30;
    const w = archWide(t) + 0.006;
    const lo = onArch(t, d);
    const hi = onArch(t, d + (Math.sign(d) * thick) / archHalf(t));
    const mid = lo.clone().lerp(hi, 0.55);
    return [[lo.x, lo.y, -w], [mid.x, mid.y, -w], [hi.x, hi.y, -w * 0.72], [hi.x, hi.y, w * 0.72], [mid.x, mid.y, w], [lo.x, lo.y, w]];
  }), 0.6);
  const acrossZ = (pts, x, y, seg = 28) => turned(pts, seg, x, y, 0, Math.PI / 2);
  const pin = (x, y, r, w) => acrossZ([[0, w], [r * 0.75, w], [r, w - 0.01], [r, 0.01 - w], [r * 0.75, -w], [0, -w]], x, y);

  // Damper: body, spring and rod between a lug on the hip and one inside the arch
  const p0 = V2(0.0, -0.2);
  const p1 = onArch(0.6, -1.35);
  const span = p0.distanceTo(p1);
  const lean = Math.atan2(p1.y - p0.y, p1.x - p0.x) - Math.PI / 2;
  const along = (g) => at(g, p0.x, p0.y, 0, 0, 0, lean);
  const y = (k) => span * k;
  const coil = tube(range(100, (i) => { const u = i / 99; const a = u * TAU * 9; return [Math.cos(a) * 0.047, lerp(y(0.4), y(0.84), u), Math.sin(a) * 0.047]; }), 0.0085, 200, 6);
  const lug = onArch(0.6, -1.1);
  const hip = (s) => {
    const h = new THREE.Shape([V2(-0.17, 0.09), V2(0.15, 0.09), V2(0.15, 0.0), V2(0.09, -0.1), V2(0.05, -0.23), V2(0.0, -0.255), V2(-0.05, -0.23), V2(-0.17, -0.02)]);
    h.holes.push(hole(-0.085, 0.02, 0.026));
    return at(new THREE.ExtrudeGeometry(h, { depth: 0.022, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }), 0, 0, s * 0.112 - 0.011);
  };
  const FOOT = V2(1.02, -1.75);
  return [
    ['nylon', [side(1), side(-1)]],
    ['weave', [cap(1, 0.018), cap(-1, 0.014)]],
    ['gunmetal', [hip(1), hip(-1), rbox(0.36, 0.05, 0.3, -0.01, 0.088, 0, 0, 0, 0, 0.018), acrossZ([[0, 0.03], [0.04, 0.03], [0.04, -0.03], [0, -0.03]], lug.x, lug.y),
      along(turned([[0, y(0.07)], [0.03, y(0.07)], [0.034, y(0.1)], [0.034, y(0.56)], [0.03, y(0.58)], [0, y(0.58)]], 24)),
      ...[0.385, 0.845].map((k) => along(turned([[0, y(k) - 0.011], [0.058, y(k) - 0.011], [0.062, y(k)], [0.058, y(k) + 0.011], [0, y(k) + 0.011]], 28)))]],
    ['orange', [coil].map(along)],
    ['steel', [pin(0.045, 0, 0.036, 0.142), pin(p0.x, p0.y, 0.022, 0.14), pin(p1.x, p1.y, 0.018, 0.06), along(cyl(0.016, 0.016, y(0.44), 16, 0, y(0.77), 0)), new THREE.SphereGeometry(0.044, 20, 14).translate(FOOT.x, FOOT.y + 0.115, 0)]],
    ['dark', [pin(0.045, 0, 0.017, 0.144)]],
    ['alu', [acrossZ([[0.045, 0.104], [0.06, 0.104], [0.06, 0.092], [0.045, 0.092]], 0.045, 0),
      turned([[0, 0.2], [0.034, 0.2], [0.052, 0.185], [0.056, 0.13], [0.046, 0.12], [0, 0.12]], 28, FOOT.x, FOOT.y, 0),
      turned([[0, 0.092], [0.05, 0.094], [0.066, 0.086], [0.13, 0.052], [0.142, 0.04], [0.142, 0.03], [0, 0.03]], 40, FOOT.x, FOOT.y, 0)]],
    ['rubber', [turned([[0, 0.034], [0.15, 0.034], [0.158, 0.026], [0.156, 0.01], [0.144, 0], [0, 0]], 40, FOOT.x, FOOT.y, 0)]],
  ];
});

/* ── Assembly ──────────────────────────────────────────────────────────── */

const HINGE = 0.98;
const KNEE = V3(0.95, -0.3, 0);

/** Drawing for the opening: the main outlines, flattened, from the centre outwards. */
function planDrawing(root, palette) {
  root.updateMatrixWorld(true);
  const flat = [];
  root.traverse((o) => { if (o.userData.lines) flat.push(o.userData.lines.clone().applyMatrix4(o.matrixWorld)); });
  const src = mergeGeometries(flat).attributes.position.array;
  flat.forEach((g) => g.dispose());
  const seen = new Set();
  const segments = [];
  for (let i = 0; i < src.length; i += 6) {
    const s = [src[i], src[i + 2], src[i + 3], src[i + 5]];
    if (Math.hypot(s[0] - s[2], s[1] - s[3]) < 0.045) continue;
    const key = s.map((v) => Math.round(v * 60)).join();
    if (seen.has(key)) continue;
    seen.add(key);
    segments.push(s);
  }
  segments.sort((p, q) => Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1]));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(segments.flatMap(([x0, z0, x1, z1]) => [x0, 0, z0, x1, 0, z1]), 3));
  const lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: palette.line, transparent: true, opacity: 0.3, depthWrite: false }));
  lines.position.y = FLOOR + 0.006;
  lines.userData.count = segments.length * 2;
  return lines;
}

export function droneModel({ palette, lite }) {
  setGrain(0.75);
  const M = library({ lite });
  M.canopyFlat = M.canopy.clone();
  M.canopyFlat.flatShading = true;
  M.neon = new THREE.MeshStandardMaterial({ color: '#05080f', emissive: palette.glow.clone(), emissiveIntensity: 3.2 });

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const L = true; // outlines, for the opening drawing
  const moving = [];
  const add = (parent, object, home, blast, order, rotY = 0) => {
    object.position.copy(home);
    object.rotation.y = rotY;
    parent.add(object);
    moving.push({ object, home: home.clone(), blast, order });
    return object;
  };

  add(body, topPlate(M, L), V3(0, 0.21, 0), V3(0, 0.72, 0), 0.35);
  add(body, bottomPlate(M, L), V3(0, -0.26, 0), V3(0, -0.45, 0), 0);
  add(body, computer(M, L), V3(0, -0.2, -0.02), V3(0, 0.02, 0), 0.12);
  add(body, depthCamera(M, L), V3(0, -0.02, 0.72), V3(0, 0.02, 1.0), 0.2);
  add(body, battery(M, L), V3(0, -0.06, -0.66), V3(0, 0.02, -0.95), 0.2);
  const stack = buildStack(M, L);
  stack.explode(0);
  stack.root.scale.setScalar(0.17);
  add(body, stack.root, V3(0, 0.4, 0), V3(0, 1.02, 0), 0.45);
  add(body, gps(M, L), V3(0, 0.5, 0), V3(0, 1.32, 0), 0.55);
  add(body, canopy(M, L), V3(0, 0.27, 0), V3(0, 2.0, 0), 0.75);
  const scanner = add(body, lidar(M, L), V3(0, 0.83, 0), V3(0, 2.4, 0), 0.85);
  const masts = [[-0.62, -0.42, 0.3], [0.62, -0.42, -0.3]].map(([x, z, tilt]) => {
    const m = add(body, mast(M, L), V3(x, 0.62, z), V3(x * 0.4, 2.0, z * 0.4), 0.75);
    m.rotation.set(-0.25, 0, tilt);
    return m;
  });
  const eye = add(body, gimbal(M, L), V3(0, -0.61, 0.08), V3(0, -0.85, 0.1), 0.06);

  const props = [];
  const arms = ARMS.map((a, i) => {
    // Everything on an arm lives in the arm's own frame: x points outwards.
    const frame = new THREE.Group();
    frame.rotation.y = -a;
    body.add(frame);
    const hinge = new THREE.Group();
    hinge.position.set(HINGE, 0, 0);
    frame.add(hinge);
    const limb = new THREE.Group();
    limb.position.set(-HINGE, 0, 0);
    hinge.add(limb);
    const O = V3(0, 0, 0);
    const out = (y) => V3(0.62, y, 0);
    add(limb, arm(M, L), O, out(0), 0.3);
    add(limb, escPack(M, L), O, out(0.3), 0.4);
    add(limb, armour(M, L), O, out(0.62), 0.6);
    const spin = (y, blastY, order, under) => {
      const seat = add(limb, new THREE.Group(), V3(REACH, y, 0), out(blastY), order);
      if (under) seat.rotation.x = Math.PI;
      return seat;
    };
    const base = spin(0.15, 0.42, 0.5);
    base.add(motorBase(M, L));
    const bell = motorBell(M, L);
    spin(0.15, 0.8, 0.55).add(bell);
    const base2 = spin(0.1, -0.5, 0.5, true);
    base2.add(motorBase(M, L));
    const bell2 = motorBell(M, L);
    spin(0.1, -0.85, 0.55, true).add(bell2);
    const dir = i % 2 ? -1 : 1;
    const top = rotor(M, L, dir < 0);
    spin(0.44, 1.35, 0.9).add(top);
    const low = rotor(M, L, dir < 0);
    spin(-0.2, -1.3, 0.9, true).add(low);
    props.push({ part: top, bell, dir, phase: 0.5 + i * 1.3 }, { part: low, bell: bell2, dir, phase: 1.1 + i });
    const lampColour = Math.sin(a) > 0 ? 'ledGreen' : 'ledRed';
    // Navigation light on the tip of the motor mount
    const lamp = part(lampColour, M, null, () => [
      [lampColour, [rbox(0.03, 0.045, 0.13, REACH + 0.285, 0.105, 0, 0, 0, 0, 0.008)]],
      ['black', [rbox(0.05, 0.07, 0.17, REACH + 0.258, 0.105, 0, 0, 0, 0, 0.01)]],
    ]);
    add(limb, lamp, O, out(0), 0.3);

    const legSeat = new THREE.Group();
    legSeat.position.copy(KNEE);
    frame.add(legSeat);
    add(legSeat, leg(M, L), O, V3(0.5, -0.5, 0), 0.12);

    const struts = [0.17, -0.17].map((z) => {
      const s = sleeve(M, L);
      const r = rod(M, L);
      frame.add(s, r);
      return { s, r, z };
    });
    return { hinge, legSeat, struts, limb };
  });

  const UP = V3(0, 1, 0);
  const from = V3(0, 0, 0);
  const to = V3(0, 0, 0);
  const dir = V3(0, 0, 0);
  const aim = () => arms.forEach(({ hinge, struts }) => struts.forEach(({ s, r, z }) => {
    from.set(0.98, -0.31, z);
    to.set(1.52 - HINGE, -0.02, z * 0.62).applyQuaternion(hinge.quaternion).add(hinge.position);
    dir.copy(to).sub(from).normalize();
    s.position.copy(from);
    s.quaternion.setFromUnitVectors(UP, dir);
    r.position.copy(to);
    r.quaternion.copy(s.quaternion);
  }));
  aim();

  const plan = planDrawing(root, palette);
  let spin = 0;
  return {
    root, plan, M,
    /** e: 0 assembled, 1 exploded. fold: 0 flying, 1 arms and legs closed up. */
    pose({ e = 0, fold = 0 }) {
      moving.forEach(({ object, home, blast, order }) => {
        const start = (1 - order) * 0.35;
        object.position.copy(home).addScaledVector(blast, smooth(start, start + 0.65, e));
      });
      stack.explode(e * 0.8);
      arms.forEach(({ hinge, legSeat, struts }, i) => {
        const f = smooth(i * 0.1, 0.7 + i * 0.1, fold);
        hinge.rotation.z = f * 1.28;
        hinge.position.x = HINGE - f * 0.16;
        legSeat.rotation.z = smooth(0.05 + i * 0.08, 0.6 + i * 0.08, fold) * 1.45;
        const far = V3(e * 0.35, e * -0.1, 0);
        struts.forEach(({ s, r }) => { s.scale.setScalar(1); r.scale.setScalar(1); s.userData.far = far; });
      });
      masts.forEach((m) => { m.rotation.x = -0.25 - fold * 1.3; });
      eye.position.y = lerp(eye.position.y, -0.3, fold * 0.8);
      aim();
      arms.forEach(({ struts }) => struts.forEach(({ s, r }) => { s.position.add(s.userData.far); r.position.addScaledVector(s.userData.far, 1.6); }));
    },
    spin(speed, dt, time) {
      spin += speed * dt;
      props.forEach(({ part: p, bell, dir: d, phase }) => {
        p.rotation.y = d * (spin + phase);
        bell.rotation.y = d * (spin + phase);
      });
      scanner.rotation.y = time * 5;
    },
    look(x, y) { eye.rotation.y = x * 0.7; eye.rotation.x = -y * 0.3; },
    setPalette(p) { plan.material.color.copy(p.line); M.neon.emissive.copy(p.glow); },
  };
}

/* ── The studio floor ──────────────────────────────────────────────────── */

const FLOOR_VERTEX = `
  varying vec2 vP;
  void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// The CAD ground plane from the footage: fine and coarse grid, red and green axes, a ripple on click.
const FLOOR_FRAGMENT = `
  varying vec2 vP;
  uniform vec3 uLine; uniform vec2 uCursor; uniform vec3 uRipple; uniform float uReveal; uniform float uFade; uniform float uOn;
  float grid(vec2 p, float s) {
    vec2 g = abs(fract(p / s - 0.5) - 0.5) / fwidth(p / s);
    return 1.0 - min(min(g.x, g.y), 1.0);
  }
  float axis(float v) { return 1.0 - min(abs(v) / (fwidth(v) * 1.3), 1.0); }
  void main() {
    float d = length(vP);
    float vis = (1.0 - smoothstep(uFade * 0.2, uFade, d)) * smoothstep(d - 1.0, d + 0.2, uReveal);
    float lines = grid(vP, 0.5) * 0.07 + grid(vP, 2.5) * 0.15;
    float cursor = exp(-dot(vP - uCursor, vP - uCursor) * 0.35);
    float ring = length(vP - uRipple.xy) - uRipple.z * 7.0;
    float wave = exp(-ring * ring * 6.0) * (1.0 - uRipple.z);
    vec3 col = uLine;
    float a = lines * (1.0 + cursor * 1.6 + wave * 6.0) + wave * 0.05;
    float ax = axis(vP.y); float az = axis(vP.x);
    col = mix(col, vec3(0.86, 0.27, 0.24), ax);
    col = mix(col, vec3(0.3, 0.72, 0.42), az * (1.0 - ax));
    a = max(a, max(ax, az) * 0.34);
    gl_FragColor = vec4(col, a * vis * uOn);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>

  }`;

export function buildFloor(palette, fade) {
  const uniforms = {
    uLine: { value: palette.line.clone() },
    uCursor: { value: V2(99, 99) },
    uRipple: { value: V3(0, 0, 1) },
    uReveal: { value: 0 },
    uFade: { value: fade },
    uOn: { value: 1 },
  };
  const plane = () => new THREE.PlaneGeometry(70, 70).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(plane(), new THREE.ShaderMaterial({ uniforms, vertexShader: FLOOR_VERTEX, fragmentShader: FLOOR_FRAGMENT, transparent: true, depthWrite: false }));
  mesh.position.y = FLOOR + 0.002;
  const shadow = new THREE.Mesh(plane(), new THREE.ShadowMaterial({ opacity: 0.5, color: '#010307' }));
  shadow.position.y = FLOOR;
  shadow.receiveShadow = true;
  const group = new THREE.Group();
  group.add(shadow, mesh);
  return { mesh: group, uniforms, shadow };
}

/** The landing pad. It rises out of the floor before touchdown. */
export const padPart = (M) => part('pad', M, null, () => {
  const ring = (r0, r1, seg) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, r1, 0, TAU);
    s.holes.push(hole(0, 0, r0));
    return slab(s, 0.012, 0, seg);
  };
  const lamps = range(12, (i) => (i / 12) * TAU);
  return [
    ['padTop', [cyl(2.96, 2.96, 0.02, 96, 0, -0.01, 0)]], ['gunmetal', [turned([[2.95, 0.012], [2.99, 0.012], [3.02, -0.02], [3.05, -0.16], [2.9, -0.3]], 96)]],
    ['white', [at(ring(2.36, 2.44, 48), 0, 0, 0), at(ring(1.28, 1.32, 40), 0, 0, 0), ...range(4, (i) => rbox(0.5, 0.012, 0.05, Math.cos(i * 1.571) * 1.84, 0.006, Math.sin(i * 1.571) * 1.84, 0, -i * 1.571, 0, 0.004))]],
    ['black', lamps.map((a) => turned([[0, 0.05], [0.05, 0.05], [0.075, 0.02], [0.08, 0]], 20, Math.cos(a) * 2.72, 0, Math.sin(a) * 2.72))],
    ['steel', range(24, (i) => cyl(0.022, 0.022, 0.012, 6, Math.cos((i / 24) * TAU + 0.13) * 2.72, 0.006, Math.sin((i / 24) * TAU + 0.13) * 2.72))],
  ];
});
