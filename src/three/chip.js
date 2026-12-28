import * as THREE from 'three';
import { at, box, rbox, cyl, turned, tube, slab, hole, screws, part, setGrain, range, lerp, smooth, V2, V3 } from './geometry';
import { library, circuitBoard, dieFloorplan } from './materials';
import { soic, chipCap, group } from './board';

/**
 * Skills: an accelerator module pulled apart. Each of the six skill cards owns one
 * layer (same order as the cards), and picking a card slides its layer out.
 */
// Stack position of each card's layer, bottom (0) to top (5).
const LEVEL = [2, 4, 1, 3, 0, 5];
const grid = (nx, nz, sx, sz, make) => range(nx * nz, (n) => {
  const i = n % nx;
  const j = Math.floor(n / nx);
  return make((i - (nx - 1) / 2) * sx, (j - (nz - 1) / 2) * sz, i, j);
});
const planarUv = (g, w, d) => {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) g.attributes.uv.setXY(i, p.getX(i) / w + 0.5, 0.5 - p.getZ(i) / d);
  return g;
};
const plate = (w, d, c, holes = []) => {
  const x = w / 2;
  const y = d / 2;
  const s = new THREE.Shape([[-x + c, -y], [x - c, -y], [x, -y + c], [x, y - c], [x - c, y], [-x + c, y], [-x, y - c], [-x, -y + c]].map(([a, b]) => V2(a, b)));
  holes.forEach(([a, b, r]) => s.holes.push(hole(a, b, r)));
  return s;
};

const LAYERS = [
  // Systems & OS: silicon interposer with four memory stacks
  (M) => part('chip-memory', M, null, () => {
    const sites = [-1.06, 1.06].flatMap((x) => [-0.62, 0.62].map((z) => [x, z]));
    return [
      ['silicon', [rbox(2.95, 0.04, 2.6, 0, 0, 0, 0, 0, 0, 0.008)]],
      ['black', sites.flatMap(([x, z]) => range(8, (k) => rbox(0.6, 0.034, 0.98, x, 0.045 + k * 0.042, z, 0, 0, 0, 0.004)))],
      ['silicon', sites.map(([x, z]) => rbox(0.6, 0.05, 0.98, x, 0.39, z, 0, 0, 0, 0.006))],
      ['copper', sites.flatMap(([x, z]) => range(7, (k) => grid(12, 1, 0.046, 1, (a) => box(0.018, 0.009, 0.96, x + a, 0.066 + k * 0.042, z))).flat())],
      ['gold', [...grid(44, 2, 0.064, 2.48, (x, z) => box(0.03, 0.006, 0.07, x, 0.022, z)), ...grid(14, 20, 0.07, 0.09, (x, z) => cyl(0.016, 0.016, 0.014, 8, x, 0.026, z))]],
    ];
  }),
  // Programming & Algorithms: the copper interconnect, four crossing metal levels
  (M) => part('chip-routing', M, null, () => {
    const wires = range(4, (lvl) => {
      const n = [30, 22, 15, 9][lvl];
      const w = [0.018, 0.026, 0.04, 0.07][lvl];
      return range(n, (i) => {
        const o = ((i - (n - 1) / 2) / n) * 1.75;
        const len = 1.35 + ((i * 7) % 5) * 0.09;
        const shift = (((i * 5) % 7) - 3) * 0.035;
        return lvl % 2 ? rbox(w, 0.03, len, o, lvl * 0.085, shift, 0, 0, 0, 0.004) : rbox(len, 0.03, w, shift, lvl * 0.085, o, 0, 0, 0, 0.004);
      });
    });
    return [
      ['copper', [...wires[0], ...wires[1]]], ['gold', [...wires[2], ...wires[3]]],
      ['steel', grid(12, 12, 0.13, 0.13, (x, z, i, j) => cyl(0.009, 0.009, 0.075, 6, x, 0.04 + ((i + j) % 3) * 0.085, z))],
    ];
  }),
  // Backend & Infrastructure: the package substrate on its ball grid
  (M) => part('chip-substrate', M, null, () => [
    ['substrate', [planarUv(slab(plate(3.6, 3.3, 0.09), 0.1, 0.008), 3.6, 3.3)]],
    ['solder', grid(24, 22, 0.142, 0.142, (x, z) => at(new THREE.SphereGeometry(0.045, 8, 6), x, -0.035, z))],
    ...group([
      ...grid(17, 2, 0.19, 2.98, (x, z) => chipCap(x, z, Math.PI / 2, 1.1, 'tan')).flat(),
      ...grid(2, 13, 3.26, 0.19, (x, z) => chipCap(x, z, 0, 1.1, 'tan')).flat(),
    ].map(([k, g]) => [k, at(g, 0, 0.1, 0)])),
    ['gold', [at(new THREE.CircleGeometry(0.06, 3), -1.62, 0.106, 1.46, -Math.PI / 2)]],
    ['alu', [(() => { const s = plate(3.1, 2.76, 0.1); s.holes.push(new THREE.Path([V2(-1.45, -1.28), V2(-1.45, 1.28), V2(1.45, 1.28), V2(1.45, -1.28)])); return slab(s, 0.05, 0.008).translate(0, 0.1, 0); })()]],
  ]),
  // Computer Architecture: the compute die
  (M) => part('chip-die', M, null, () => [
    ['silicon', [rbox(1.82, 0.07, 2.02, 0, 0, 0, 0, 0, 0, 0.006)]],
    ['die', [planarUv(at(new THREE.PlaneGeometry(1.76, 1.96), 0, 0.0365, 0, -Math.PI / 2), 1.76, 1.96)]],
    ['gold', grid(26, 28, 0.066, 0.068, (x, z) => cyl(0.012, 0.012, 0.03, 6, x, -0.045, z))],
  ]),
  // Robotics & Simulation: the carrier board, its power stage and connectors
  (M) => part('chip-carrier', M, null, () => {
    const T = 0.08;
    const bolts = screws(0.09, [[1.98, T, 1.78], [-1.98, T, 1.78], [1.98, T, -1.78], [-1.98, T, -1.78]]);
    const chokes = range(8, (i) => [i < 4 ? -1.98 : 1.98, -1.16 + (i % 4) * 0.4]);
    const top = [
      ...chokes.flatMap(([x, z]) => [['gunmetal', rbox(0.3, 0.19, 0.3, x, 0.1, z, 0, 0, 0, 0.04)], ['dark', cyl(0.1, 0.1, 0.006, 24, x, 0.197, z)]]),
      ...chokes.map(([x, z]) => ['black', rbox(0.2, 0.06, 0.24, x - Math.sign(x) * 0.0, 0.03, z + 0.0)]),
      ...range(9, (i) => ['alu', turned([[0, 0.26], [0.075, 0.26], [0.09, 0.24], [0.09, 0.02], [0.08, 0]], 24, -0.86 + i * 0.215, 0, -1.84)]),
      ['black', rbox(1.7, 0.19, 0.2, 0.55, 0.095, 1.86)],
      ...grid(20, 2, 0.08, 0.075, (x, z) => ['gold', box(0.02, 0.2, 0.02, x + 0.55, 0.2, z + 1.86)]),
      ['steel', rbox(0.36, 0.24, 0.42, -1.3, 0.12, 1.84, 0, 0, 0, 0.02)], ['dark', box(0.27, 0.13, 0.01, -1.3, 0.13, 2.052)],
      ['steel', rbox(0.28, 0.1, 0.34, -0.8, 0.05, 1.88, 0, 0, 0, 0.04)], ['dark', rbox(0.2, 0.05, 0.01, -0.8, 0.05, 2.052)],
      ...soic(-2.0, 0.75, 0, 5), ...soic(2.0, 0.75, 0, 5), ...soic(-2.0, 1.3, 0, 3),
      ['ledGreen', rbox(0.08, 0.04, 0.05, 1.7, 0.02, 1.86)], ['ledRed', rbox(0.08, 0.04, 0.05, 1.7, 0.02, 1.74)],
      ...range(26, (i) => chipCap(-1.6 + (i % 13) * 0.27, i < 13 ? 1.55 : -1.6, i % 2 ? 0 : Math.PI / 2, 1.0, i % 3 ? 'tan' : 'black')).flat(),
    ].map(([k, g]) => [k, at(g, 0, T, 0)]);
    return [
      ['carrier', [planarUv(slab(plate(4.5, 4.2, 0.16, [[1.98, 1.78, 0.06], [-1.98, 1.78, 0.06], [1.98, -1.78, 0.06], [-1.98, -1.78, 0.06]]), T, 0.008), 4.5, 4.2)]],
      ['gold', [...[1, -1].flatMap((x) => [1, -1].map((z) => turned([[0.06, T + 0.004], [0.15, T + 0.004], [0.155, T]], 32, x * 1.98, 0, z * 1.78))), ...range(26, (i) => rbox(0.07, 0.006, 0.22, -1.62 + i * 0.13, T + 0.002, -2.0, 0, 0, 0, 0.002))]],
      ['steel', bolts.steel], ['dark', bolts.dark], ...group(top),
    ];
  }),
  // ML Infrastructure: cold plate, heat pipes and fin stack
  (M) => part('chip-cooler', M, null, () => {
    const pipes = [-0.72, -0.24, 0.24, 0.72].map((z, i) => tube([
      [-0.9, 0.05, z], [0.9, 0.05, z], [1.42, 0.08, z], [1.62, 0.32, z], [1.42, 0.56, z], [0.8, 0.58, z], [-1.3, 0.58, z],
    ].map(([x, y, q]) => [i % 2 ? -x : x, y, q]), 0.052, 80, 14));
    return [
      ['copper', [rbox(2.1, 0.1, 2.1, 0, 0, 0, 0, 0, 0, 0.014), ...pipes]],
      ['alu', [...range(38, (i) => rbox(0.012, 0.62, 2.3, -1.2 + i * 0.0649, 0.48, 0, 0, 0, 0, 0.003)), rbox(2.6, 0.02, 0.1, 0, 0.8, 1.12), rbox(2.6, 0.02, 0.1, 0, 0.8, -1.12)]],
      ['gunmetal', [rbox(3.2, 0.05, 0.3, 0, 0.0, 1.24), rbox(3.2, 0.05, 0.3, 0, 0.0, -1.24)]],
      ['steel', [1, -1].flatMap((x) => [1, -1].flatMap((z) => [
        turned([[0, 0.24], [0.07, 0.24], [0.08, 0.22], [0.08, 0.17], [0.045, 0.165], [0.045, -0.16], [0, -0.16]], 24, x * 1.45, 0, z * 1.24),
        tube(range(40, (k) => [x * 1.45 + Math.cos(k * 0.78) * 0.065, 0.03 + k * 0.0034, z * 1.24 + Math.sin(k * 0.78) * 0.065]), 0.009, 90, 5),
      ]))],
    ];
  }),
];

export function chipModel({ palette, lite, reduced }) {
  setGrain(0.7);
  const M = library({ lite });
  const Physical = lite ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial;
  Object.assign(M, {
    silicon: new THREE.MeshStandardMaterial({ color: '#4c5260', metalness: 0.9, roughness: 0.24 }),
    die: new Physical({ map: dieFloorplan(), metalness: 0.75, roughness: 0.34, ...(lite ? {} : { iridescence: 0.6, iridescenceIOR: 1.5, clearcoat: 0.4, clearcoatRoughness: 0.05 }) }),
    substrate: new THREE.MeshStandardMaterial({ map: circuitBoard('substrate', { base: '#12251f', trace: '#1d3a30', density: 260, seed: 17 }), metalness: 0.2, roughness: 0.42 }),
    carrier: new THREE.MeshStandardMaterial({ map: circuitBoard('carrier', { base: '#0f1319', trace: '#222b38', density: 230, seed: 41, label: [['<PSB/>', 0.8, 0.93]] }), metalness: 0.25, roughness: 0.42 }),
  });

  const stack = new THREE.Group();
  const layers = LAYERS.map((make, i) => {
    const layer = make(M);
    layer.userData.index = i;
    stack.add(layer);
    return layer;
  });
  // The selected layer is lit from beside it; the light itself belongs to the scene
  const lamp = { power: 0, at: V3(0, 0, 0) };
  const rods = new THREE.BufferGeometry().setFromPoints([-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [V3(x * 1.98, -2.3, z * 1.78), V3(x * 1.45, 2.5, z * 1.24)])));
  const rodLines = new THREE.LineSegments(rods, new THREE.LineDashedMaterial({ color: palette.line, transparent: true, opacity: 0.2, dashSize: 0.09, gapSize: 0.07 }));
  rodLines.computeLineDistances();
  stack.add(rodLines);
  const root = new THREE.Group();
  root.scale.setScalar(1.45);
  root.position.y = 0.5;
  root.add(stack);

  const slide = layers.map(() => 0);
  const ray = new THREE.Raycaster();
  const box = new THREE.Box3();
  const inverse = new THREE.Matrix4();
  const hit = V3(0, 0, 0);
  const sizes = layers.map((layer) => layer.userData.solids.reduce((b, { geometry }) => {
    geometry.computeBoundingBox();
    return b.union(geometry.boundingBox);
  }, new THREE.Box3()));
  let active = -1;

  return {
    root, M, lamp, effects: [rodLines],
    setActive(i) { active = i; },
    /** Which layer is under the pointer, or -1. */
    pick(p, camera) {
      ray.setFromCamera(V2(p.x, p.y), camera);
      let best = -1;
      let near = Infinity;
      layers.forEach((layer, i) => {
        const local = ray.ray.clone().applyMatrix4(inverse.copy(layer.matrixWorld).invert());
        if (!local.intersectBox(box.copy(sizes[i]), hit)) return;
        const d = layer.localToWorld(hit).distanceTo(ray.ray.origin);
        if (d < near) { near = d; best = i; }
      });
      return best;
    },
    pose({ e = 0, dt = 0, fold = 0 }) {
      layers.forEach((layer, i) => {
        slide[i] = lerp(slide[i], active === i && fold < 0.05 ? 1 : 0, reduced ? 1 : 1 - Math.exp(-dt * 6));
        const level = LEVEL[i];
        const packed = [-0.5, -0.3, -0.17, -0.08, 0.02, 0.36][level];
        const spread = [-2.25, -1.5, -0.86, -0.02, 0.5, 1.4][level];
        layer.position.set(slide[i] * 0.6, lerp(packed, spread, smooth(0, 1, e)) + slide[i] * 0.06, slide[i] * 0.8);
      });
    },
    tick(time, on, e) {
      const lit = slide.reduce((best, s, i) => (s > slide[best] ? i : best), 0);
      lamp.power = slide[lit] * 26 * on;
      root.localToWorld(lamp.at.copy(layers[lit].position).add(V3(0.9, 0.75, 1.3)));
      rodLines.material.opacity = 0.2 * on * e;
    },
    setPalette(p) { rodLines.material.color.copy(p.line); },
  };
}
