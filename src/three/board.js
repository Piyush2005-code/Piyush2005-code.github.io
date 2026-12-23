import * as THREE from 'three';
import { at, box, rbox, cyl, turned, slab, hole, screws, part, range, seeded, lerp } from './geometry';
import { library, circuitBoard, chipTop } from './materials';
import { addLights } from './stage';

/** Small surface-mount parts, returned as [materialName, geometry] pairs. */
const chipCap = (x, z, turn, s = 1, body = 'tan') => [
  [body, rbox(0.075 * s, 0.05 * s, 0.062 * s, x, 0.025 * s, z, 0, turn, 0, 0.006)],
  ...[-1, 1].map((k) => ['solder', rbox(0.024 * s, 0.054 * s, 0.066 * s, x + Math.cos(turn) * k * 0.045 * s, 0.026 * s, z - Math.sin(turn) * k * 0.045 * s, 0, turn, 0, 0.006)]),
];
const gullWing = (x, z, turn, w, s = 1) => [
  at(box(0.05 * s, 0.012, w), 0, 0, 0), at(box(0.012, 0.05 * s, w), 0.025 * s, -0.022 * s, 0), at(box(0.05 * s, 0.012, w), 0.047 * s, -0.046 * s, 0),
].map((g) => at(g, x, 0.055 * s, z, 0, turn, 0));
const soic = (x, z, turn, pins = 4, s = 1) => {
  const len = pins * 0.085 * s;
  const place = (px, pz) => [x + px * Math.cos(turn) + pz * Math.sin(turn), z - px * Math.sin(turn) + pz * Math.cos(turn)];
  return [
    ['black', rbox(0.24 * s, 0.085 * s, len, x, 0.062 * s, z, 0, turn, 0, 0.014)],
    ...range(pins, (i) => [1, -1].flatMap((k) => {
      const [px, pz] = place(k * 0.135 * s, (i - (pins - 1) / 2) * 0.08 * s);
      return gullWing(px, pz, turn + (k < 0 ? Math.PI : 0), 0.034 * s, s).map((g) => ['solder', g]);
    })).flat(),
  ];
};

const S = 1.5; // half-size of the board
const outline = () => {
  const c = 0.42;
  const s = new THREE.Shape();
  [[-S + c, -S], [S - c, -S], [S, -S + c], [S, S - c], [S - c, S], [-S + c, S], [-S, S - c], [-S, -S + c]]
    .forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  const m = S - 0.33;
  [[m, m], [-m, m], [m, -m], [-m, -m]].forEach(([x, y]) => s.holes.push(hole(x, y, 0.12)));
  return s;
};
const MOUNTS = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => [x * (S - 0.33), z * (S - 0.33)]);

const boardUv = (g) => {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) g.attributes.uv.setXY(i, p.getX(i) / (2 * S) + 0.5, 0.5 - p.getZ(i) / (2 * S));
  return g;
};
const group = (pairs) => {
  const m = new Map();
  pairs.forEach(([k, g]) => m.set(k, [...(m.get(k) || []), g]));
  return [...m];
};

function mainBoard(M, line) {
  return part('fc-main', M, line, () => {
    const rnd = seeded(23);
    const T = 0.075;
    const top = [];
    // LQFP-64 microcontroller
    range(16, (i) => {
      const o = (i - 7.5) * 0.056;
      top.push(...gullWing(0.51, o, 0, 0.026).map((g) => ['solder', g]), ...gullWing(-0.51, o, Math.PI, 0.026).map((g) => ['solder', g]));
      top.push(...gullWing(o, 0.51, -Math.PI / 2, 0.026).map((g) => ['solder', g]), ...gullWing(o, -0.51, Math.PI / 2, 0.026).map((g) => ['solder', g]));
    });
    top.push(['black', rbox(1, 0.11, 1, 0, 0.075, 0, 0, 0, 0, 0.022)]);
    // Drivers, gyro, flash
    [[0.95, 0.42, 0], [0.95, -0.12, 0], [-0.92, 0.5, 0], [-0.35, 1.0, Math.PI / 2], [0.42, 1.02, Math.PI / 2], [-0.92, -0.72, 0]]
      .forEach(([x, z, t]) => top.push(...soic(x, z, t)));
    top.push(['steel', rbox(0.2, 0.07, 0.2, 0.72, 0.04, 0.75, 0, 0, 0, 0.012)], ['black', rbox(0.24, 0.09, 0.24, -0.72, 0.05, 0.86)]);
    // Crystal and shielded inductors
    top.push(['steel', rbox(0.3, 0.09, 0.14, 0.62, 0.05, -0.68, 0, 0.0, 0, 0.04)]);
    [[0.98, -0.62], [-0.55, -0.78]].forEach(([x, z]) => {
      top.push(['gunmetal', rbox(0.28, 0.15, 0.28, x, 0.08, z, 0, 0, 0, 0.05)], ['black', cyl(0.095, 0.095, 0.012, 24, x, 0.158, z)]);
    });
    // Micro-USB
    top.push(['steel', rbox(0.5, 0.17, 0.4, -1.3, 0.1, -0.05, 0, 0, 0, 0.03)], ['dark', box(0.03, 0.1, 0.29, -1.545, 0.1, -0.05)],
      ['dark', box(0.1, 0.006, 0.05, -1.3, 0.187, 0.06)], ['dark', box(0.1, 0.006, 0.05, -1.3, 0.187, -0.16)],
      ...[-0.27, 0.17].map((z) => ['solder', rbox(0.14, 0.05, 0.05, -1.24, 0.025, z)]));
    // JST headers
    [[1.3, 0.35, 0.62], [1.3, -0.4, 0.5]].forEach(([x, z, len]) => {
      top.push(['white', rbox(0.2, 0.2, len, x, 0.1, z)], ['dark', box(0.03, 0.12, len - 0.1, x + 0.095, 0.11, z)]);
      range(Math.floor(len / 0.09), (i) => top.push(['gold', box(0.09, 0.022, 0.022, x - 0.13, 0.012, z - len / 2 + 0.06 + i * 0.09)]));
    });
    // Passives, laid out in rows that keep clear of the larger parts
    const blocks = [[0, 0, 0.66, 0.66], [0.95, 0.15, 0.3, 0.62], [-0.92, 0.5, 0.25, 0.27], [0.03, 1.01, 0.68, 0.24], [-0.92, -0.72, 0.25, 0.27], [0.72, 0.75, 0.18, 0.18], [-0.72, 0.86, 0.2, 0.2], [0.62, -0.68, 0.22, 0.14], [0.98, -0.62, 0.22, 0.22], [-0.55, -0.78, 0.22, 0.22], [-1.3, -0.05, 0.36, 0.34], [1.3, 0, 0.25, 0.8], ...MOUNTS.map(([x, z]) => [x, z, 0.3, 0.3])];
    const clear = (x, z) => blocks.every(([bx, bz, w, d]) => Math.abs(x - bx) > w + 0.03 || Math.abs(z - bz) > d + 0.03);
    for (let x = -1.35; x < 1.4; x += 0.155) {
      for (let z = -1.35; z < 1.4; z += 0.125) {
        if (Math.abs(x) + Math.abs(z) > 2.35 || !clear(x, z) || rnd() < 0.28) continue;
        top.push(...chipCap(x, z, rnd() > 0.7 ? Math.PI / 2 : 0, rnd() > 0.8 ? 1.15 : 0.85, rnd() > 0.55 ? 'black' : 'tan'));
      }
    }
    // Motor pads along the edges
    range(9, (i) => {
      top.push(['gold', rbox(0.1, 0.014, 0.16, -0.84 + i * 0.21, 0.006, -S + 0.1, 0, 0, 0, 0.004)], ['gold', rbox(0.1, 0.014, 0.16, -0.84 + i * 0.21, 0.006, S - 0.1, 0, 0, 0, 0.004)]);
    });
    MOUNTS.forEach(([x, z]) => top.push(['gold', turned([[0.125, 0.008], [0.21, 0.008], [0.215, 0]], 36, x, 0, z)]));
    top.push(['ledGreen', rbox(0.06, 0.04, 0.04, -0.3, 0.02, -0.98)], ['ledRed', rbox(0.06, 0.04, 0.04, -0.15, 0.02, -0.98)]);
    const lift = top.map(([k, g]) => [k, at(g, 0, T, 0)]);
    return [['pcb', [boardUv(slab(outline(), T, 0.008))], true], ...group(lift)];
  });
}

function powerBoard(M, line) {
  return part('fc-power', M, line, () => {
    const T = 0.09;
    const top = [];
    // MOSFET rows for the four motor channels
    [-1, 1].forEach((side) => range(6, (i) => {
      const z = -0.78 + i * 0.31;
      const x = side * 1.12;
      top.push(['black', rbox(0.3, 0.07, 0.24, x, 0.04, z)], ['solder', rbox(0.06, 0.03, 0.22, x - side * 0.17, 0.015, z)]);
      range(4, (k) => top.push(['solder', box(0.07, 0.02, 0.03, x + side * 0.17, 0.012, z - 0.085 + k * 0.057)]));
    }));
    [[-0.45, 0.6], [0.45, 0.6], [-0.45, -0.6], [0.45, -0.6]].forEach(([x, z]) => {
      top.push(['black', rbox(0.34, 0.06, 0.34, x, 0.035, z)]);
      range(6, (k) => [-1, 1].forEach((s) => top.push(['solder', box(0.03, 0.014, 0.05, x - 0.13 + k * 0.052, 0.008, z + s * 0.18)])));
    });
    range(5, (i) => top.push(['alu', turned([[0, 0.34], [0.085, 0.34], [0.1, 0.32], [0.1, 0.02], [0.09, 0]], 28, -0.56 + i * 0.28, 0, 0)]));
    range(22, (i) => top.push(...chipCap(-0.8 + (i % 11) * 0.16, i < 11 ? 0.26 : -0.26, Math.PI / 2, 0.9, i % 3 ? 'tan' : 'black')));
    top.push(['gold', rbox(0.34, 0.016, 0.3, -0.3, 0.008, 1.32)], ['gold', rbox(0.34, 0.016, 0.3, 0.3, 0.008, 1.32)]);
    MOUNTS.forEach(([x, z]) => top.push(['gold', turned([[0.125, 0.008], [0.21, 0.008], [0.215, 0]], 36, x, 0, z)]));
    return [['pcb2', [boardUv(slab(outline(), T, 0.008))], true], ...group(top.map(([k, g]) => [k, at(g, 0, T, 0)]))];
  });
}

const boardMaterials = (M) => Object.assign(M, {
  pcb: new THREE.MeshStandardMaterial({ map: circuitBoard('fc', { base: '#111317', trace: '#23272e', density: 210, seed: 9 }), roughness: 0.42, metalness: 0.25, clippingPlanes: M.black.clippingPlanes }),
  pcb2: new THREE.MeshStandardMaterial({ map: circuitBoard('esc', { base: '#0f1114', trace: '#2a2a26', density: 120, seed: 31 }), roughness: 0.45, metalness: 0.25, clippingPlanes: M.black.clippingPlanes }),
});

/** The flight-controller stack. Used close up in Highlights and, scaled down, inside the drone. */
export function buildStack(M, line) {
  boardMaterials(M);
  const root = new THREE.Group();
  const main = mainBoard(M, line);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.93, 0.93).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({
    map: chipTop('mcu', [['<PSB/>', 220, 92], ['FLIGHT CONTROLLER', 300, 36], ['ARM CORTEX-M', 356, 36]]), roughness: 0.62, metalness: 0.1, clippingPlanes: M.black.clippingPlanes,
  }));
  label.position.y = 0.2065;
  main.add(label);
  const power = powerBoard(M, line);
  const hardware = part('fc-hardware', M, line, () => {
    const bolts = screws(0.13, MOUNTS.map(([x, z]) => [x, 0.095, z]));
    return [
      ['black', bolts.steel], ['dark', bolts.dark],
      ['rubber', MOUNTS.map(([x, z]) => turned([[0.11, 0.09], [0.19, 0.085], [0.2, 0.05], [0.14, 0.02], [0.14, -0.05], [0.2, -0.08], [0.19, -0.12], [0.11, -0.12]], 28, x, 0, z))],
    ];
  });
  const posts = part('fc-posts', M, line, () => [['brass', MOUNTS.map(([x, z]) => cyl(0.115, 0.115, 0.42, 6, x, 0, z))]]);
  root.add(power, posts, main, hardware);
  return {
    root,
    /** 0 stacked, 1 pulled apart */
    explode(e) {
      power.position.y = -0.52 - e * 0.55;
      posts.position.y = -0.22 - e * 0.28;
      main.position.y = 0;
      hardware.position.y = e * 0.62;
    },
  };
}

/** Highlights: the board alone, with signals running along its traces. */
export function boardView({ scene, camera, palette, reduced, lite }) {
  const M = library({ lite });
  const stack = buildStack(M, null);
  const setLights = addLights(scene, palette, { lite, reach: 3.4 });
  const rig = new THREE.Group();
  rig.add(stack.root);
  scene.add(rig);

  // Signal paths leave the processor on 45° routes, as in the original footage.
  const Y = 0.083;
  const routes = [
    [[0.6, 0.1], [0.72, 0.22], [0.72, 0.56], [1.08, 0.92], [1.44, 0.92]],
    [[-0.6, 0.2], [-0.74, 0.2], [-1.18, 0.64], [-1.46, 0.64]],
    [[0.2, -0.6], [0.2, -0.84], [0.42, -1.06], [0.42, -1.46]],
    [[-0.3, -0.6], [-0.3, -1.12], [-0.1, -1.32], [-0.1, -1.46]],
    [[-0.1, 0.6], [-0.1, 0.72], [-0.02, 0.8], [-0.02, 1.46]],
    [[-0.6, -0.3], [-0.72, -0.42], [-1.2, -0.42], [-1.46, -0.42]],
  ].map((pts) => pts.map(([x, z]) => new THREE.Vector3(x, Y, z)));
  const inks = routes.map((pts, i) => {
    const curve = new THREE.CurvePath();
    pts.slice(1).forEach((p, k) => curve.add(new THREE.LineCurve3(pts[k], p)));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: palette.line.clone() }, uHead: { value: 0 } },
      vertexShader: 'varying float vU; void main() { vU = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying float vU; uniform vec3 uColor; uniform float uHead;
        void main() { float d = uHead - vU; float a = d < 0.0 ? 0.0 : exp(-d * 5.0); gl_FragColor = vec4(uColor * (1.0 + a * 1.6), 0.1 + a * 0.9); }`,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    rig.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.014, 5), mat));
    return { mat, phase: i * 0.37 };
  });

  let apart = 0;
  let open = false;
  const lean = { x: 0, y: 0 };
  return {
    resize(w, h) {
      camera.fov = 26;
      const far = 1.08 * Math.max(1, 1.45 / (w / h));
      camera.position.set(-1.5 * far, 4.3 * far, 5.4 * far);
      camera.lookAt(0, -0.2, 0);
    },
    press() { open = !open; if (reduced) apart = open ? 1 : 0; },
    update(time, dt, pointer) {
      const k = 1 - Math.exp(-dt * 3);
      apart = lerp(apart, open ? 1 : 0.03, reduced ? 0 : k);
      stack.explode(apart);
      lean.x = lerp(lean.x, pointer.inside ? pointer.y * -0.14 : 0, k);
      lean.y = lerp(lean.y, pointer.inside ? pointer.x * 0.3 : 0, k);
      rig.rotation.set(lean.x, 0.42 + Math.sin(time * 0.22) * 0.12 + lean.y, 0);
      rig.position.y = apart * 0.1;
      inks.forEach(({ mat, phase }) => { mat.uniforms.uHead.value = reduced ? 1 : ((time * 0.45 + phase) % 1.6) * 1.2; });
    },
    setPalette(p) { setLights(p); inks.forEach(({ mat }) => mat.uniforms.uColor.value.copy(p.line)); },
  };
}

export { soic, chipCap, group };
