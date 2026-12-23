import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  at, box, rbox, cyl, turned, slab, stadium, hole, slot, tube, screws, trussPlate, blades,
  part, range, lerp, smooth, clamp01, V2, V3, TAU,
} from './geometry';
import { library, softDot } from './materials';
import { buildStack } from './board';
import { addLights } from './stage';

/**
 * Piyush's own quadcopter, rebuilt from the CAD renders and footage in /public
 * (quadcopter-isometric.png, videos/quadcopter-demo*.mp4) as live geometry. Every part
 * knows where it goes in the exploded view.
 */
const FLOOR = -2.05;
const REACH = 2.72; // hub to motor
const ARMS = range(4, (i) => Math.PI / 4 + (i * Math.PI) / 2);
const radial = (a, r, y = 0) => V3(Math.cos(a) * r, y, Math.sin(a) * r);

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
      at(slab(lid, 0.03, 0.006, 24), 0, 0.53, 0), turned([[0, 0.6], [0.08, 0.6], [0.11, 0.59], [0.12, 0.56]], 36),
    ]],
    ['gunmetal', [turned([[0, 0.606], [0.045, 0.606], [0.05, 0.6]], 28)]],
    ['steel', [turned([[0.028, 0.56], [0.03, 0.66], [0.018, 0.68], [0.0075, 0.7], [0.006, 1.24], [0.011, 1.25], [0.011, 1.275], [0, 1.285]], 14, 0.2, 0, 0)]],
    ['black', [cyl(0.028, 0.032, 0.09, 16, 0.2, 0.6, 0)]],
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

const rotor = (M, line) => part('rotor', M, line, () => [
  ['weave', blades({ count: 2, radius: 1.2, root: 0.05, chord: 0.25, stations: 26 }), false],
  ['black', [turned([[0.022, 0.05], [0.07, 0.05], [0.078, 0.04], [0.078, -0.035], [0.07, -0.045], [0.022, -0.045]], 32)], true],
  ['steel', [turned([[0.075, 0.05], [0.075, 0.062], [0.055, 0.066], [0.052, 0.1], [0.04, 0.14], [0.022, 0.17], [0.006, 0.185], [0, 0.187]], 28)]],
]);

const leg = (M, line) => part('leg', M, line, () => {
  const knee = V2(0.62, -0.62);
  const a1 = Math.atan2(knee.y, knee.x);
  const a2 = Math.atan2(-1.1, 0.36);
  const segment = (len, w0, w1, cells, angle, x, y) => [
    ...[0.078, -0.078].map((z) => at(at(trussPlate({
      x0: 0, x1: len, cells, rim: 0.024, depth: 0.022, top: (t) => lerp(w0, w1, t / len), bottom: (t) => -lerp(w0, w1, t / len),
    }), 0, 0, z), x, y, 0, 0, 0, angle)),
    ...[1, -1].map((s) => {
      const tilt = Math.atan2(w1 - w0, len) * s;
      return at(at(rbox(len, 0.016, 0.16, len / 2, 0, 0, 0, 0, 0, 0.005), 0, (s * (w0 + w1)) / 2 - (Math.sin(tilt) * len) / 2, 0, 0, 0, tilt), x, y, 0, 0, 0, angle);
    }),
  ];
  const pin = (x, y, r) => turned([[0, 0.105], [r * 0.7, 0.105], [r, 0.095], [r, -0.095], [r * 0.7, -0.105], [0, -0.105]], 24, x, y, 0, Math.PI / 2);
  return [
    ['nylon', [...segment(0.88, 0.13, 0.1, 6, a1, 0, 0), ...segment(1.12, 0.1, 0.042, 8, a2, knee.x, knee.y)], true],
    ['nylon', [rbox(0.34, 0.07, 0.34, -0.02, 0.06, 0, 0, 0, 0, 0.02), rbox(0.1, 0.2, 0.175, knee.x, knee.y, 0, 0, 0, a2 + 0.45, 0.03)]],
    ['steel', [pin(0.03, 0, 0.035), pin(knee.x, knee.y, 0.032)]],
    ['dark', [pin(0.03, 0, 0.016), pin(knee.x, knee.y, 0.014)].map((g) => g.scale(1, 1, 1.02))],
    ['rubber', [rbox(0.16, 0.06, 0.2, knee.x + 0.365, knee.y - 1.11, 0, 0, 0, 0.0, 0.028)]],
  ];
});

/* ── Assembly ──────────────────────────────────────────────────────────── */

export function buildDrone({ palette, clip, lite }) {
  const M = library({ lite, planes: clip ? [clip] : [] });
  M.canopyFlat = M.canopy.clone();
  M.canopyFlat.clippingPlanes = clip ? [clip] : [];
  M.canopyFlat.flatShading = true;
  // Drawing lines: used while the machine is still a blueprint, then they fade out.
  const line = new THREE.LineBasicMaterial({ color: palette.line, transparent: true, opacity: 0.5, depthWrite: false });

  const root = new THREE.Group();
  const moving = [];
  const plan = [];
  const props = [];
  const add = (object, home, blast, order, rotY = 0) => {
    object.position.copy(home);
    object.rotation.y = rotY;
    root.add(object);
    moving.push({ object, home: home.clone(), blast, order });
    if (object.userData.lines) plan.push(object.userData.lines);
    return object;
  };

  add(topPlate(M, line), V3(0, 0.21, 0), V3(0, 0.72, 0), 0.35);
  add(bottomPlate(M, line), V3(0, -0.26, 0), V3(0, -0.45, 0), 0);
  add(computer(M, line), V3(0, -0.2, -0.02), V3(0, 0.02, 0), 0.12);
  add(depthCamera(M, line), V3(0, -0.02, 0.72), V3(0, 0.02, 1.0), 0.2);
  add(battery(M, line), V3(0, -0.06, -0.66), V3(0, 0.02, -0.95), 0.2);

  const stack = buildStack(M, line);
  stack.explode(0);
  stack.root.scale.setScalar(0.17);
  add(stack.root, V3(0, 0.4, 0), V3(0, 1.02, 0), 0.45);
  add(gps(M, line), V3(0, 0.5, 0), V3(0, 1.32, 0), 0.55);
  add(canopy(M, line), V3(0, 0.27, 0), V3(0, 2.0, 0), 0.75);
  add(gimbal(M, line), V3(0, -0.61, 0.08), V3(0, -0.85, 0.1), 0.06);

  const glow = softDot();
  const lamps = [];
  ARMS.forEach((a, i) => {
    const out = radial(a, 1);
    const spread = out.clone().multiplyScalar(0.62);
    add(arm(M, line), V3(0, 0, 0), spread.clone(), 0.3, -a);

    const hub = radial(a, REACH, 0.15);
    add(motorBase(M, line), hub, spread.clone().setY(0.42), 0.5, -a);
    const bell = new THREE.Group();
    const bellPart = motorBell(M, line);
    bell.add(bellPart);
    bell.userData.lines = bellPart.userData.lines;
    add(bell, hub, spread.clone().setY(0.72), 0.55, -a);

    const spinner = new THREE.Group();
    const prop = rotor(M, line);
    if (i % 2) prop.scale.z = -1;
    const disc = new THREE.Mesh(
      new THREE.RingGeometry(0.1, 1.2, 72).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#c9d2e0', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
    );
    spinner.add(prop, disc);
    spinner.userData.lines = prop.userData.lines;
    add(spinner, hub.clone().setY(0.44), spread.clone().setY(1.25), 0.9);
    props.push({ prop, bell: bellPart, disc, dir: i % 2 ? -1 : 1, phase: 0.5 + i * 1.3 });

    // Navigation lights: green at the front pair, red behind
    const front = Math.sin(a) > 0;
    const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: front ? '#46ff94' : '#ff4a30', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, clippingPlanes: clip ? [clip] : [] }));
    lamp.scale.setScalar(0.34);
    lamp.position.set(REACH + 0.27, 0.12, 0);
    const holder = part(front ? 'lamp-g' : 'lamp-r', M, null, () => [[front ? 'ledGreen' : 'ledRed', [rbox(0.03, 0.035, 0.09, REACH + 0.255, 0.12, 0)]]]);
    holder.add(lamp);
    add(holder, V3(0, 0, 0), spread.clone(), 0.3, -a);
    lamps.push(lamp);

    add(leg(M, line), radial(a, 0.95, -0.3), out.clone().multiplyScalar(0.5).setY(-0.5), 0.12, -a);
  });

  // The plan drawing on the floor: the main outlines, flattened, sorted from the centre outwards.
  root.updateMatrixWorld(true);
  const flat = plan.map((l) => l.geometry.clone().applyMatrix4(l.matrixWorld));
  ARMS.forEach((a) => {
    const ring = new THREE.EdgesGeometry(new THREE.CircleGeometry(1.2, 72).rotateX(-Math.PI / 2));
    flat.push(ring.translate(Math.cos(a) * REACH, 0, Math.sin(a) * REACH));
  });
  const src = mergeGeometries(flat).attributes.position.array;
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
  const drawing = new THREE.BufferGeometry();
  drawing.setAttribute('position', new THREE.Float32BufferAttribute(segments.flatMap(([x0, z0, x1, z1]) => [x0, 0, z0, x1, 0, z1]), 3));
  const planLines = new THREE.LineSegments(drawing, new THREE.LineBasicMaterial({ color: palette.line, transparent: true, opacity: 0.3, depthWrite: false }));
  planLines.position.y = FLOOR + 0.006;
  flat.forEach((g) => g.dispose());

  let spin = 0;
  return {
    root, planLines, planCount: segments.length * 2, line,
    /** e: 0 assembled, 1 exploded. Parts leave in order, outermost first. */
    explode(e) {
      moving.forEach(({ object, home, blast, order }) => {
        const start = (1 - order) * 0.35;
        object.position.copy(home).addScaledVector(blast, smooth(start, start + 0.65, e));
      });
      stack.explode(e * 0.8);
    },
    spin(speed, dt) {
      spin += speed * dt;
      props.forEach(({ prop, bell, disc, dir, phase }) => {
        prop.rotation.y = dir * (spin + phase);
        bell.rotation.y = dir * (spin + phase);
        disc.material.opacity = clamp01(speed / 26) * 0.07;
      });
    },
    lights(time) {
      const blink = 0.35 + 0.65 * smooth(0.82, 0.97, Math.sin(time * 2.4) * 0.5 + 0.5);
      lamps.forEach((l) => { l.material.opacity = blink; });
    },
    setLines(opacity) {
      line.opacity = opacity;
      line.visible = opacity > 0.01;
    },
    setPalette(p) {
      line.color.copy(p.line);
      planLines.material.color.copy(p.line);
    },
  };
}

/* ── The studio floor ──────────────────────────────────────────────────── */

const FLOOR_VERTEX = `
  varying vec2 vP;
  void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// The CAD ground plane from the footage: fine and coarse grid, red and green axes, a ripple on click.
const FLOOR_FRAGMENT = `
  varying vec2 vP;
  uniform vec3 uLine; uniform vec2 uCursor; uniform vec3 uRipple; uniform float uReveal; uniform float uFade;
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
    gl_FragColor = vec4(col, a * vis);
  }`;

function buildFloor(palette, fade) {
  const uniforms = {
    uLine: { value: palette.line.clone() },
    uCursor: { value: V2(99, 99) },
    uRipple: { value: V3(0, 0, 1) },
    uReveal: { value: 0 },
    uFade: { value: fade },
  };
  const plane = () => new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(plane(), new THREE.ShaderMaterial({ uniforms, vertexShader: FLOOR_VERTEX, fragmentShader: FLOOR_FRAGMENT, transparent: true, depthWrite: false }));
  mesh.position.y = FLOOR + 0.002;
  const shadow = new THREE.Mesh(plane(), new THREE.ShadowMaterial({ opacity: 0.5, color: '#010307' }));
  shadow.position.y = FLOOR;
  shadow.receiveShadow = true;
  const group = new THREE.Group();
  group.add(shadow, mesh);
  return { mesh: group, uniforms, shadow };
}

const raycaster = new THREE.Raycaster();
const ground = new THREE.Plane(V3(0, 1, 0), -FLOOR);
const hit = V3(0, 0, 0);
const floorPoint = (p, camera) => {
  raycaster.setFromCamera(V2(p.x, p.y), camera);
  return raycaster.ray.intersectPlane(ground, hit);
};

/**
 * Hero: the plan drawing is inked on the floor, the parts rise out of it in exploded
 * view, then the machine closes up and its rotors start.
 */
export function heroView({ scene, camera, palette, reduced, lite }) {
  const clip = new THREE.Plane(V3(0, -1, 0), FLOOR);
  const drone = buildDrone({ palette, clip, lite });
  const floor = buildFloor(palette, 13);
  const lights = addLights(scene, palette, { lite });
  const rig = new THREE.Group();
  rig.add(drone.root);
  scene.add(rig, drone.planLines, floor.mesh);

  let scroll = 0;
  let opened = false;
  let blast = 1;
  let ripple = 1;
  let distance = 13;
  const lean = { x: 0, z: 0, yaw: 0 };

  return {
    resize(w, h) {
      const narrow = w < 900;
      distance = narrow ? (w < 560 ? 24.5 : 17) : 14.2;
      camera.fov = 30;
      // Shift the picture, not the model: right of the text on desktop, above it on phones.
      if (narrow) camera.setViewOffset(w, h, 0, h * (w < 560 ? 0.255 : 0.2), w, h);
      else camera.setViewOffset(w, h, -w * 0.238, h * 0.03, w, h);
    },
    setScroll(v) { scroll = v; },
    press(p) {
      opened = !opened;
      const f = floorPoint(p, camera);
      floor.uniforms.uRipple.value.set(f ? f.x : 0, f ? f.z : 0, 0);
      ripple = reduced ? 1 : 0;
    },
    update(time, dt, pointer) {
      const t = reduced ? 99 : time;
      const closeUp = smooth(1.6, 3.4, t);
      const target = Math.max(1 - closeUp, opened ? 0.92 : 0, smooth(0.08, 0.75, scroll) * 0.95);
      blast = reduced || t < 3.4 ? target : lerp(blast, target, 1 - Math.exp(-dt * 4));
      drone.explode(blast);
      drone.lights(t);

      const solid = smooth(0.55, 2.0, t);
      clip.constant = lerp(FLOOR, 5, solid);
      drone.setLines(lerp(0.5, 0, smooth(1.5, 2.9, t)));
      drone.planLines.geometry.setDrawRange(0, Math.floor((drone.planCount * smooth(0, 1.2, t)) / 2) * 2);
      drone.planLines.material.opacity = lerp(0.5, 0.13, smooth(1.6, 3.6, t));
      floor.uniforms.uReveal.value = lerp(0, 24, smooth(0, 1.8, t));
      floor.shadow.material.opacity = 0.5 * smooth(1.1, 2.4, t);

      const flying = smooth(3.2, 4.8, t) * (1 - smooth(0.05, 0.5, blast));
      drone.spin(flying * 24, dt);

      const k = 1 - Math.exp(-dt * 3.5);
      const px = pointer.inside ? pointer.x : 0;
      const py = pointer.inside ? pointer.y : 0;
      lean.x = lerp(lean.x, -py * 0.1, k);
      lean.z = lerp(lean.z, -px * 0.12, k);
      lean.yaw = lerp(lean.yaw, px * 0.28, k);
      rig.rotation.set(lean.x * flying, lean.yaw * closeUp, lean.z * flying);
      rig.position.y = flying * (0.26 + Math.sin(t * 1.3) * 0.045);

      if (pointer.inside && floorPoint(pointer, camera)) floor.uniforms.uCursor.value.set(hit.x, hit.z);
      ripple = Math.min(1, ripple + dt * 0.75);
      floor.uniforms.uRipple.value.z = ripple;

      // Starts over the drawing board, settles to a three-quarter view.
      const swing = smooth(0.4, 3.2, t);
      const height = lerp(1.35, 0.36, swing);
      const around = lerp(0.1, 0.52, swing);
      const r = distance + blast * 1.6;
      camera.position.set(Math.sin(around) * Math.cos(height) * r, Math.sin(height) * r, Math.cos(around) * Math.cos(height) * r);
      camera.lookAt(0, lerp(-0.9, -0.25 + blast * 0.35, swing), 0);
    },
    setPalette(p) {
      drone.setPalette(p);
      lights(p);
      floor.uniforms.uLine.value.copy(p.line);
    },
  };
}

const padPart = (M) => part('pad', M, null, () => {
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

/** Contact: the same machine comes in and lands on its pad. */
export function landingView({ scene, camera, palette, reduced, lite }) {
  const drone = buildDrone({ palette, lite });
  drone.setLines(0);
  drone.explode(0);
  const floor = buildFloor(palette, 8);
  const lights = addLights(scene, palette, { lite, reach: 4 });
  const padMaterials = library({ lite });
  padMaterials.padTop = new THREE.MeshStandardMaterial({ color: '#23262d', roughness: 0.78, metalness: 0.1 });
  const pad = padPart(padMaterials);
  pad.position.y = FLOOR + 0.02;
  floor.mesh.position.y = -0.28;
  floor.uniforms.uReveal.value = 24;
  const glow = softDot();
  const beacons = range(12, (i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: palette.line, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    s.position.set(Math.cos((i / 12) * TAU) * 2.72, FLOOR + 0.09, Math.sin((i / 12) * TAU) * 2.72);
    s.scale.setScalar(0.42);
    return s;
  });
  const rig = new THREE.Group();
  rig.add(drone.root);
  scene.add(rig, floor.mesh, pad, ...beacons);
  let start = null;

  return {
    resize(w, h) {
      camera.fov = 30;
      camera.position.set(4.6, 3.9, w / h < 1.15 ? 14.5 : 11.5);
      camera.lookAt(0, -0.75, 0);
    },
    begin() { if (start === null) start = 0; },
    press() { if (start !== null && start > 6) start = 0; },
    update(time, dt, pointer) {
      if (start !== null) start += dt;
      const t = reduced ? 99 : start ?? 0;
      const air = (1 - clamp01(t / 3.6)) ** 3;
      rig.position.set(Math.sin(t * 1.1) * 0.25 * air, 0.02 + air * 2.6, 0);
      const yaw = pointer.inside ? pointer.x * 0.15 : 0;
      rig.rotation.set(Math.sin(t * 1.7) * 0.07 * air, lerp(rig.rotation.y, 0.25 + air * 0.9 + yaw, reduced ? 1 : 1 - Math.exp(-dt * 6)), Math.cos(t * 1.3) * 0.07 * air);
      drone.spin(24 * (1 - smooth(3.2, 5.8, t)), dt);
      drone.lights(time);
      beacons.forEach((b, i) => { b.material.opacity = reduced ? 0.8 : 0.22 + 0.78 * Math.max(0, Math.cos(time * 2.2 - (i / 12) * TAU)) ** 3; });
    },
    setPalette(p) {
      drone.setPalette(p);
      lights(p);
      floor.uniforms.uLine.value.copy(p.line);
      beacons.forEach((b) => b.material.color.copy(p.line));
    },
  };
}
