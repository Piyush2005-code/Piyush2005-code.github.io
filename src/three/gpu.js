import * as THREE from 'three';
import { at, box, rbox, cyl, turned, tube, slab, hole, slot, screws, blades, mirrorZ, part, setGrain, range, seeded, lerp, smooth, V2, TAU } from './geometry';
import { library, circuitBoard, chipTop } from './materials';
import { soic, chipCap, group, pulses } from './board';

/**
 * Research: a graphics card, down to the solder. The cooler opens like a bonnet to show
 * the processor at work underneath: kernels sweep across its cores and data runs in from
 * the memory around it.
 *
 * The card lies flat: x along its length, y up through the fans, z towards the slot edge.
 */
const L = 5.1;
const W = 2.15;
const FANS = [-1.62, 0.02, 1.66];
const CORE = -0.12; // where the processor sits along the card
const X0 = -L / 2;

const outline = () => {
  const s = new THREE.Shape();
  // Slot edge at the bottom (shape y = -z)
  [[X0, W / 2], [X0, -W / 2 + 0.16], [X0 + 0.42, -W / 2 + 0.16], [X0 + 0.42, -W / 2 - 0.1], [X0 + 0.86, -W / 2 - 0.1], [X0 + 0.86, -W / 2 + 0.02], [X0 + 0.94, -W / 2 + 0.02], [X0 + 0.94, -W / 2 - 0.1], [X0 + 2.75, -W / 2 - 0.1], [X0 + 2.75, -W / 2 + 0.16], [-X0 - 0.1, -W / 2 + 0.16], [-X0, -W / 2 + 0.26], [-X0, W / 2 - 0.5], [-X0 - 0.22, W / 2 - 0.5], [-X0 - 0.22, W / 2]]
    .forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
};
const fitUv = (g) => {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) g.attributes.uv.setXY(i, p.getX(i) / L + 0.5, 0.5 - p.getZ(i) / L);
  return g;
};

// Twelve memory chips around the processor
const MEMORY = [
  ...range(4, (i) => [CORE - 0.98, -0.72 + i * 0.44, 0]), ...range(4, (i) => [CORE + 0.98, -0.72 + i * 0.44, 0]),
  ...range(2, (i) => [CORE - 0.3 + i * 0.6, -0.86, 1]), ...range(2, (i) => [CORE - 0.3 + i * 0.6, 0.76, 1]),
];

const board = (M) => part('gpu-board', M, null, () => {
  const T = 0.05;
  const rnd = seeded(19);
  const top = [];
  // Processor: substrate, frame, die and its ring of capacitors
  top.push(['substrate', rbox(1.22, 0.045, 1.22, CORE, 0.022, -0.05, 0, 0, 0, 0.01)], ['silicon', rbox(0.76, 0.05, 0.72, CORE, 0.07, -0.05, 0, 0, 0, 0.004)]);
  range(4, (k) => {
    const a = (k * Math.PI) / 2;
    top.push(['alu', rbox(1.2, 0.03, 0.05, CORE + Math.sin(a) * 0.585, 0.06, -0.05 + Math.cos(a) * 0.585, 0, a, 0, 0.006)]);
    range(12, (i) => {
      const o = (i - 5.5) * 0.072;
      top.push(...chipCap(CORE + Math.sin(a) * 0.47 + Math.cos(a) * o, -0.05 + Math.cos(a) * 0.47 - Math.sin(a) * o, a + Math.PI / 2, 0.62, 'tan').map(([n, g]) => [n, g.translate(0, 0.045, 0)]));
    });
  });
  MEMORY.forEach(([x, z, turned90]) => {
    const [w, d] = turned90 ? [0.46, 0.34] : [0.34, 0.4];
    top.push(['black', rbox(w, 0.06, d, x, 0.045, z, 0, 0, 0, 0.012)], ['solder', rbox(w * 0.94, 0.014, d * 0.94, x, 0.01, z)], ['white', cyl(0.012, 0.012, 0.002, 12, x - w * 0.36, 0.0762, z - d * 0.36)]);
    range(6, (k) => top.push(...chipCap(x - w * 0.42 + k * w * 0.17, z + d * 0.5 + 0.035, Math.PI / 2, 0.5, k % 2 ? 'tan' : 'black')));
  });
  // Power stages: chokes, drivers and capacitors in two columns
  [-1.62, 1.42, 1.98].forEach((x, c) => range(c ? 7 : 6, (i) => {
    const z = -0.88 + i * 0.27;
    top.push(['gunmetal', rbox(0.23, 0.16, 0.225, x, 0.085, z, 0, 0, 0, 0.03)], ['dark', box(0.13, 0.004, 0.1, x, 0.167, z)],
      ['black', rbox(0.17, 0.045, 0.17, x + 0.23, 0.027, z, 0, 0, 0, 0.008)], ['solder', rbox(0.18, 0.012, 0.12, x + 0.23, 0.006, z)]);
    range(4, (k) => top.push(['solder', box(0.03, 0.01, 0.02, x + 0.33, 0.006, z - 0.06 + k * 0.04)]));
    if (c !== 1) top.push(['alu', turned([[0, 0.17], [0.062, 0.17], [0.072, 0.155], [0.072, 0.03], [0.064, 0.02], [0.074, 0.01], [0.074, 0]], 22, x - 0.21, 0, z)], ['dark', cyl(0.066, 0.066, 0.002, 18, x - 0.21, 0.1705, z, 0, 0, 0)]);
  }));
  [[-2.2, -0.6, 0], [-2.2, 0.1, 0], [0.98, 0.93, Math.PI / 2], [-1.1, 0.93, Math.PI / 2], [2.36, 0.4, 0]].forEach(([x, z, t]) => top.push(...soic(x, z, t, 5, 0.8)));
  range(3, (i) => top.push(['steel', rbox(0.17, 0.06, 0.1, -2.2, 0.03, 0.56 + i * 0.14, 0, 0, 0, 0.02)]));
  // Power connector and its sense pins
  top.push(['black', rbox(0.62, 0.22, 0.27, 1.9, 0.12, -1.12, 0, 0, 0, 0.02)]);
  range(12, (i) => top.push(['gold', cyl(0.016, 0.016, 0.14, 8, 1.65 + (i % 6) * 0.1, i < 6 ? 0.08 : 0.17, -1.2, Math.PI / 2)], ['dark', box(0.072, 0.062, 0.02, 1.65 + (i % 6) * 0.1, i < 6 ? 0.08 : 0.17, -1.25)]));
  // Small parts, wherever there is room
  const blocks = [[CORE, -0.05, 1.18, 1.14], [-1.62, 0, 0.42, 1.0], [1.72, 0, 0.62, 1.05], [-2.2, 0.1, 0.24, 0.95], [1.9, -1.1, 0.36, 0.2], [2.4, 0.4, 0.16, 0.3], [0.98, 0.93, 0.3, 0.14], [-1.1, 0.93, 0.3, 0.14]];
  for (let x = -2.44; x < 2.46; x += 0.098) {
    for (let z = -0.98; z < 0.9; z += 0.082) {
      if (blocks.some(([bx, bz, w, d]) => Math.abs(x - bx) < w && Math.abs(z - bz) < d) || rnd() < 0.3) continue;
      top.push(...chipCap(x, z, rnd() > 0.7 ? Math.PI / 2 : 0, 0.66, rnd() > 0.5 ? 'black' : 'tan'));
    }
  }
  top.push(['ledGreen', rbox(0.05, 0.03, 0.03, 2.3, 0.015, -0.82)]);
  const fingers = [...range(9, (i) => X0 + 0.46 + i * 0.044), ...range(39, (i) => X0 + 0.985 + i * 0.0455)]
    .flatMap((x) => [rbox(0.027, 0.004, 0.2, x + 0.01, T + 0.001, W / 2 - 0.02, 0, 0, 0, 0.001), rbox(0.027, 0.004, 0.2, x + 0.01, -0.001, W / 2 - 0.02, 0, 0, 0, 0.001)]);
  return [['pcb', [fitUv(slab(outline(), T, 0.006))]], ['gold', fingers], ...group(top.map(([k, g]) => [k, at(g, 0, T, 0)]))];
});

const backplate = (M) => part('gpu-backplate', M, null, () => {
  const s = new THREE.Shape([V2(X0 + 0.04, -W / 2 + 0.2), V2(X0 + 0.04, W / 2 - 0.04), V2(-X0 - 0.3, W / 2 - 0.04), V2(-X0 - 0.04, W / 2 - 0.3), V2(-X0 - 0.04, -W / 2 + 0.34), V2(-X0 - 0.18, -W / 2 + 0.2)]);
  range(16, (i) => s.holes.push(slot(1.3 + i * 0.07, 0.0, 0.5, 0.018, 1.2)));
  range(7, (i) => s.holes.push(slot(-2.1 + i * 0.08, 0.1, 0.35, 0.018, 1.2)));
  const cx = CORE;
  const spring = range(4, (k) => { const a = Math.PI / 4 + (k * Math.PI) / 2; return rbox(0.62, 0.03, 0.12, cx + Math.cos(a) * 0.36, -0.03, -0.05 + Math.sin(a) * 0.36, 0, -a, 0, 0.01); });
  const bolts = screws(0.034, [...range(4, (k) => { const a = Math.PI / 4 + (k * Math.PI) / 2; return [cx + Math.cos(a) * 0.62, 0, -0.05 + Math.sin(a) * 0.62]; }), [-2.3, 0, -0.85], [2.2, 0, -0.75], [-2.3, 0, 0.7], [2.3, 0, 0.6], [1.0, 0, 0.72], [-1.2, 0, 0.72]]);
  const flip = (list) => list.map((g) => mirrorZ(at(g, 0, -0.045, 0, Math.PI, 0, 0)));
  return [['gunmetal', [slab(s, 0.04, 0.008)]], ['steel', [...spring, ...flip(bolts.steel)]], ['dark', flip(bolts.dark)], ['neon', [rbox(1.5, 0.008, 0.02, 0.1, -0.004, -0.9, 0, 0, 0, 0.003)]]];
});

const bracket = (M) => part('gpu-bracket', M, null, () => {
  const plate = new THREE.Shape([V2(-1.2, -0.12), V2(1.12, -0.12), V2(1.12, 0.92), V2(-1.2, 0.92)]);
  range(4, (i) => plate.holes.push(new THREE.Path([V2(-0.92 + i * 0.44, 0.04), V2(-0.92 + i * 0.44, 0.2), V2(-0.62 + i * 0.44, 0.2), V2(-0.62 + i * 0.44, 0.04)])));
  range(17, (i) => plate.holes.push(slot(-1.0 + i * 0.125, 0.58, 0.2, 0.034, Math.PI / 2 - 0.35)));
  const g = at(new THREE.ExtrudeGeometry(plate, { depth: 0.035, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 1 }), X0 - 0.09, 0, 0, 0, -Math.PI / 2, 0);
  return [
    ['alu', [g, rbox(0.24, 0.03, 2.3, X0 - 0.2, 0.92, -0.04, 0, 0, 0, 0.006)]],
    ['steel', range(4, (i) => rbox(0.36, 0.14, 0.28, X0 + 0.12, 0.12, -0.77 + i * 0.44, 0, 0, 0, 0.012))],
    ['dark', range(4, (i) => box(0.02, 0.07, 0.2, X0 - 0.062, 0.12, -0.77 + i * 0.44))],
    ['gold', range(4, (i) => range(8, (k) => box(0.05, 0.008, 0.008, X0 - 0.04, 0.12, -0.85 + i * 0.44 + k * 0.022))).flat()],
  ];
});

/** Copper base, six heat pipes and the fin stack. */
const heatsink = (M) => part('gpu-heatsink', M, null, () => {
  const pipes = range(6, (i) => {
    const z = -0.42 + i * 0.15;
    const end = i % 2 ? -2.2 : 2.25;
    return tube([[CORE - (i % 2 ? -0.5 : 0.5), 0.04, z], [CORE, 0.04, z], [CORE + (i % 2 ? -0.62 : 0.62), 0.05, z], [CORE + (i % 2 ? -0.95 : 0.95), 0.2, z * 1.5], [i % 2 ? -1.6 : 1.4, 0.3, z * 1.95], [end, 0.3, z * 2.0]], 0.047, 60, 12);
  });
  const fins = range(96, (i) => {
    const x = -2.36 + i * 0.0495;
    const near = Math.abs(x - CORE) < 0.72;
    return rbox(0.009, near ? 0.36 : 0.46, 1.92, x, near ? 0.31 : 0.26, -0.03, 0, 0, 0, 0.002);
  });
  return [
    ['copper', [rbox(1.34, 0.07, 1.3, CORE, 0, -0.05, 0, 0, 0, 0.01), ...pipes]],
    ['alu', [...fins, ...[-0.7, 0.62].map((z) => rbox(4.72, 0.012, 0.05, 0, 0.495, z, 0, 0, 0, 0.003))]],
    ['steel', pipes.map((_, i) => at(new THREE.SphereGeometry(0.047, 14, 10), i % 2 ? -2.2 : 2.25, 0.3, (-0.42 + i * 0.15) * 2.0))],
    ['nylon', [-1.72, 1.8].map((x) => rbox(0.5, 0.02, 1.7, x, 0.01, 0, 0, 0, 0, 0.004))],
  ];
});

const shroud = (M) => part('gpu-shroud', M, null, () => {
  const w = W / 2;
  const s = new THREE.Shape([V2(X0, -w + 0.1), V2(X0, w - 0.16), V2(X0 + 0.16, w), V2(0.5, w), V2(0.68, w + 0.07), V2(-X0 - 0.34, w + 0.07), V2(-X0, w - 0.26), V2(-X0, -w + 0.34), V2(-X0 - 0.26, -w + 0.04), V2(-0.8, -w + 0.04), V2(-0.98, -w + 0.1)]);
  FANS.forEach((x) => s.holes.push(hole(x, 0, 0.785)));
  // Slashes in the bridges between the fans
  [-0.8, 0.84].forEach((x) => [0.74, 0.86].forEach((y) => { s.holes.push(slot(x, y, 0.12, 0.02, 0.7)); s.holes.push(slot(x, -y, 0.12, 0.02, -0.7)); }));
  const rims = FANS.flatMap((x) => [turned([[0.785, 0.09], [0.8, 0.125], [0.84, 0.13], [0.865, 0.1], [0.865, 0.08]], 72, x, 0, 0)]);
  const throats = FANS.map((x) => turned([[0.78, 0.1], [0.77, 0.06], [0.77, -0.2], [0.785, -0.2], [0.79, 0.08]], 64, x, 0, 0));
  const wall = (len, x, z, ry) => rbox(len, 0.42, 0.035, x, -0.17, z, 0, ry, 0, 0.012);
  const facets = [
    [[X0 + 0.05, 0.9], [-0.95, 0.9], [-1.25, 0.99], [X0 + 0.18, 0.99]], [[0.95, 0.94], [2.2, 0.94], [2.05, 1.07], [0.78, 1.07]],
    [[-2.5, -0.95], [-2.5, -0.62], [-2.36, -0.78], [-2.24, -0.95]], [[2.5, 0.5], [2.5, -0.5], [2.42, -0.4], [2.42, 0.4]],
  ].map((q) => slab(new THREE.Shape(q.map(([a, b]) => V2(a, b))), 0.035, 0.01).translate(0, 0.09, 0));
  const bolts = screws(0.026, [[-2.44, 0.1, -0.98], [-0.8, 0.1, 0.62], [-0.8, 0.1, -0.62], [0.84, 0.1, 0.62], [0.84, 0.1, -0.62], [2.4, 0.1, 0.72], [2.4, 0.1, -0.72], [-2.44, 0.1, 0.9]]);
  return [
    ['shroud', [slab(s, 0.1, 0.018, 28), wall(4.7, -0.1, W / 2 - 0.05, 0), wall(4.5, 0, -W / 2 + 0.02, 0), ...throats]],
    ['gunmetal', [...rims, ...facets]],
    ['neon', [
      ...FANS.map((x) => at(new THREE.TorusGeometry(0.822, 0.0075, 6, 90), x, 0.133, 0, Math.PI / 2)),
      tube([[-2.3, 0.128, -0.945], [-1.1, 0.128, -0.945]], 0.008, 2, 6), tube([[1.05, 0.128, -1.0], [2.05, 0.128, -1.0]], 0.008, 2, 6),
    ]],
    // Long side: light bar and vents
    ['neon', [rbox(2.1, 0.02, 0.012, -1.15, -0.06, W / 2 - 0.03, 0, 0, 0, 0.004)]],
    ['gunmetal', [rbox(2.3, 0.16, 0.02, -1.15, -0.2, W / 2 - 0.035, 0, 0, 0, 0.008), ...range(16, (i) => rbox(0.05, 0.2, 0.016, 0.45 + i * 0.105, -0.16, W / 2 - 0.032, 0, 0, 0.35, 0.006))]],
    ['steel', bolts.steel], ['dark', bolts.dark],
  ];
});

const fan = (M) => part('gpu-fan', M, null, () => [
  ['black', [...blades({ count: 11, radius: 0.71, root: 0.18, chord: 0.27, pitch: [0.95, 0.6], sweep: 0.2, stations: 10, thickness: 0.07 }), turned([[0.7, 0.035], [0.722, 0.035], [0.726, -0.03], [0.704, -0.03], [0.7, 0.035]], 64), turned([[0, 0.075], [0.17, 0.07], [0.205, 0.045], [0.212, -0.06], [0.19, -0.08]], 44)]],
  ['gunmetal', [turned([[0.12, 0.076], [0.165, 0.0745], [0.165, 0.071], [0.12, 0.073]], 44)]],
  ['steel', [turned([[0, 0.09], [0.03, 0.088], [0.045, 0.078], [0.05, 0.07]], 24)]],
]);
const stator = (M) => part('gpu-stator', M, null, () => [
  ['nylon', [turned([[0, -0.13], [0.2, -0.13], [0.21, -0.11], [0.21, -0.09], [0, -0.09]], 32), ...range(4, (k) => rbox(0.6, 0.03, 0.05, Math.cos(k * 1.571 + 0.5) * 0.49, -0.13, Math.sin(k * 1.571 + 0.5) * 0.49, 0, -(k * 1.571 + 0.5), 0, 0.01))]],
  ['copper', range(9, (k) => at(new THREE.TorusGeometry(0.03, 0.013, 6, 12), Math.cos((k / 9) * TAU) * 0.13, -0.07, Math.sin((k / 9) * TAU) * 0.13, 0, -(k / 9) * TAU + Math.PI / 2))],
]);

/** The die at work: a grid of cores with kernels sweeping over it. */
function dieLight(palette) {
  const uniforms = { uTime: { value: 0 }, uOn: { value: 0 }, uColor: { value: palette.glow.clone() }, uLaunch: { value: 9 }, uAt: { value: V2(0.5, 0.5) } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.73, 0.69).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 vUv; uniform float uTime; uniform float uOn; uniform vec3 uColor; uniform float uLaunch; uniform vec2 uAt;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      void main() {
        // 8 x 6 clusters, each with 6 x 6 lanes; a cache strip runs through the middle
        vec2 g = vUv * vec2(8.0, 6.0);
        vec2 cluster = floor(g); vec2 f = fract(g);
        float gap = step(0.06, f.x) * step(f.x, 0.94) * step(0.08, f.y) * step(f.y, 0.92);
        vec2 lane = floor(f * 6.0); vec2 lf = fract(f * 6.0);
        float cell = smoothstep(0.08, 0.2, lf.x) * smoothstep(0.92, 0.8, lf.x) * smoothstep(0.08, 0.2, lf.y) * smoothstep(0.92, 0.8, lf.y);
        float t = uTime * 0.7;
        float job = hash(cluster + floor(t + hash(cluster) * 3.0));
        float phase = fract(t + hash(cluster) * 3.0);
        float order = (lane.x + lane.y * 6.0) / 36.0;
        float busy = step(0.35, job) * smoothstep(order, order + 0.05, phase * 1.4) * (1.0 - smoothstep(order + 0.25, order + 0.6, phase * 1.4));
        float wave = exp(-pow((length((vUv - uAt) * vec2(1.05, 1.0)) - uLaunch * 1.1) * 9.0, 2.0));
        float cache = exp(-pow((vUv.y - 0.5) * 38.0, 2.0));
        float heat = gap * cell * (0.1 + busy * (0.6 + 0.6 * hash(cluster * 7.0 + lane)) + wave * 2.2) + cache * (0.4 + 0.6 * step(0.5, hash(floor(vec2(vUv.x * 60.0, uTime * 12.0)))));
        vec3 col = mix(uColor, vec3(1.0), clamp(heat * 0.32, 0.0, 0.6)) * heat * 1.9;
        gl_FragColor = vec4(col + vec3(0.004, 0.008, 0.018), uOn * 0.96);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>

      }`,
  }));
  mesh.position.set(CORE, 0.1465, -0.05);
  return { mesh, uniforms };
}

export function gpuModel({ palette, lite }) {
  setGrain(0.6);
  const M = library({ lite });
  Object.assign(M, {
    pcb: new THREE.MeshStandardMaterial({ map: circuitBoard('gpu', { base: '#0c1014', trace: '#1d2733', density: 320, seed: 53, label: [['<PSB/>', 0.06, 0.62]] }), roughness: 0.4, metalness: 0.25 }),
    substrate: new THREE.MeshStandardMaterial({ color: '#17302a', roughness: 0.45, metalness: 0.2 }),
    silicon: new THREE.MeshStandardMaterial({ color: '#30353f', metalness: 0.9, roughness: 0.18 }),
    shroud: new THREE.MeshStandardMaterial({ color: '#15171b', metalness: 0.35, roughness: 0.5 }),
    neon: new THREE.MeshStandardMaterial({ color: '#05080f', emissive: palette.glow.clone(), emissiveIntensity: 3.0 }),
  });

  const root = new THREE.Group();
  root.scale.setScalar(1.42);
  const card = new THREE.Group();
  root.add(card);
  const pcb = board(M);
  const back = backplate(M);
  const plate = bracket(M);
  // The cooler hinges on the card's long upper edge
  const hinge = new THREE.Group();
  hinge.position.set(0, 0.1, -W / 2);
  const bonnet = new THREE.Group();
  bonnet.position.set(0, -0.1, W / 2);
  hinge.add(bonnet);
  const sink = heatsink(M);
  const cover = shroud(M);
  const fans = FANS.map((x, i) => {
    const seat = new THREE.Group();
    const f = fan(M);
    seat.add(stator(M), f);
    seat.position.set(x, 0, 0);
    bonnet.add(seat);
    return { seat, f, dir: i === 1 ? -1 : 1 };
  });
  bonnet.add(sink, cover);
  card.add(pcb, back, plate, hinge);

  const die = dieLight(palette);
  const lanes = MEMORY.flatMap(([x, z, turned90], m) => range(3, (k) => {
    const o = (k - 1) * 0.09;
    const y = 0.058;
    const sx = Math.sign(x - CORE);
    const sz = Math.sign(z + 0.05);
    const path = turned90
      ? [[x + o, y, z - sz * 0.17], [x + o, y, z - sz * 0.22], [CORE + (x - CORE) * 0.7 + o, y + 0.05, -0.05 + sz * 0.36]]
      : [[x - sx * 0.17, y, z + o], [x - sx * 0.28, y, z + o], [CORE + sx * 0.62, y, -0.05 + (z + 0.05) * 0.62 + o], [CORE + sx * 0.38, y + 0.05, -0.05 + (z + 0.05) * 0.42 + o * 0.7]];
    return m % 2 ? path : path.reverse();
  }));
  const bus = range(8, (i) => [[-1.35 + i * 0.12, 0.058, 0.95], [-1.35 + i * 0.12, 0.058, 0.62], [CORE - 0.35 + i * 0.09, 0.09, 0.32]]);
  const data = pulses(palette, [...lanes, ...bus], { radius: 0.0075, speed: 0.75, tail: 4 });
  card.add(die.mesh, data.mesh);

  let spin = 0;
  return {
    root, M, effects: [die.mesh, data.mesh],
    /** e: the cooler opens and the layers spread. */
    pose({ e = 0 }) {
      const lift = smooth(0, 0.35, e);
      const open = smooth(0.15, 1, e);
      hinge.rotation.x = -open * 1.18;
      hinge.position.y = 0.1 + lift * 0.12;
      const apart = smooth(0.45, 1, e);
      sink.position.y = 0.17;
      cover.position.y = 0.66 + apart * 0.5;
      fans.forEach(({ seat }, i) => { seat.position.y = 0.72 + apart * (1.05 + i * 0.04); });
      back.position.y = -0.055 - smooth(0.3, 1, e) * 0.42;
      plate.position.x = -smooth(0.3, 1, e) * 0.22;
      card.position.y = -e * 0.55 - 0.25;
    },
    spin(speed, dt) {
      spin += speed * dt;
      fans.forEach(({ f, dir }) => { f.rotation.y = -spin * Math.abs(dir); });
    },
    tick(time, on, e, dt = 0) {
      die.uniforms.uTime.value = time;
      die.uniforms.uOn.value = on * smooth(0.02, 0.12, e);
      die.uniforms.uLaunch.value += dt;
      data.uniforms.uTime.value = time;
      data.uniforms.uOn.value = on * lerp(0, 1, smooth(0.05, 0.3, e));
    },
    /** Launches a kernel: a wave across the cores. */
    press() { die.uniforms.uLaunch.value = 0; die.uniforms.uAt.value.set(Math.random(), Math.random()); },
    setPalette(p) { die.uniforms.uColor.value.copy(p.glow); data.uniforms.uColor.value.copy(p.line); M.neon.emissive.copy(p.glow); },
  };
}
