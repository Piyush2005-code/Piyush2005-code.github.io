import * as THREE from 'three';
import { box, cyl, part, lerp, smooth } from './geometry';

/**
 * Skills: an accelerator package pulled apart. Each of the six skill cards owns one
 * layer (same order as the cards), and picking a card slides its layer out.
 */
// Stack position of each card's layer, bottom (0) to top (5).
const LEVEL = [2, 4, 1, 3, 0, 5];

export function chipView({ scene, camera, palette, reduced }) {
  const std = (color, metalness, roughness, extra) => new THREE.MeshStandardMaterial({
    color, metalness, roughness, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...extra,
  });
  const M = {
    board: std('#14284f', 0.35, 0.5), dark: std('#121a29', 0.5, 0.5), carbon: std('#2b3a55', 0.55, 0.4),
    brass: std('#d3a24c', 0.9, 0.3), alloy: std('#b9c5d6', 0.85, 0.3),
    die: std('#1d3f86', 0.5, 0.25, { emissive: palette.glow, emissiveIntensity: 0.12 }),
    signal: std(palette.signal, 0.2, 0.4),
  };
  const lines = LEVEL.map(() => new THREE.LineBasicMaterial({ color: palette.line, transparent: true, opacity: 0.5 }));
  const grid = (nx, nz, sx, sz, make) => {
    const out = [];
    for (let i = 0; i < nx; i += 1) for (let j = 0; j < nz; j += 1) out.push(make((i - (nx - 1) / 2) * sx, (j - (nz - 1) / 2) * sz, i, j));
    return out;
  };

  const layers = [];

  // 0 · Systems & OS: interposer with memory stacks on both sides
  const hbm = [];
  [-1.02, 1.02].forEach((x) => [-0.62, 0.62].forEach((z) => {
    for (let k = 0; k < 5; k += 1) hbm.push(box(0.5, 0.05, 0.9, x, 0.07 + k * 0.062, z));
  }));
  layers[0] = part([[M.carbon, [box(2.9, 0.05, 2.6)]], [M.dark, hbm], [M.brass, grid(26, 2, 0.1, 2.5, (x, z) => box(0.04, 0.02, 0.06, x, 0.035, z)), false]], lines[0]);

  // 1 · Programming & Algorithms: metal routing, two crossing directions
  const routes = [
    ...grid(1, 15, 1, 0.12, (x, z, i, j) => box(1.5 + (j % 3) * 0.28, 0.03, 0.035, 0, 0.0, z)),
    ...grid(15, 1, 0.12, 1, (x, z, i) => box(0.035, 0.03, 1.5 + (i % 4) * 0.2, x, 0.09, 0)),
  ];
  layers[1] = part([[M.brass, routes], [M.alloy, grid(8, 8, 0.2, 0.2, (x, z) => box(0.03, 0.08, 0.03, x, 0.045, z)), false]], lines[1]);

  // 2 · Backend & Infrastructure: package substrate on its ball grid
  layers[2] = part([
    [M.board, [box(3.5, 0.09, 3.2)]],
    [M.alloy, grid(15, 14, 0.22, 0.22, (x, z) => cyl(0.05, 0.035, 0.07, 8, x, -0.08, z)), false],
    [M.dark, grid(9, 2, 0.36, 2.88, (x, z) => box(0.16, 0.06, 0.09, x, 0.07, z))],
  ], lines[2]);

  // 3 · Computer Architecture: the compute die and its cores
  layers[3] = part([
    [M.dark, [box(1.7, 0.06, 1.9)]],
    [M.die, grid(6, 7, 0.26, 0.25, (x, z) => box(0.21, 0.05, 0.2, x, 0.055, z))],
    [M.signal, [box(1.5, 0.05, 0.04, 0, 0.055, 0.915), box(1.5, 0.05, 0.04, 0, 0.055, -0.915)], false],
  ], lines[3]);

  // 4 · Robotics & Simulation: carrier board with connectors and mounts
  layers[4] = part([
    [M.board, [box(4.3, 0.07, 3.9)]],
    [M.dark, [box(0.3, 0.26, 1.1, -1.98, 0.16, -0.9), box(0.3, 0.26, 1.1, -1.98, 0.16, 0.7), box(1.4, 0.2, 0.22, 0.8, 0.13, 1.8), ...grid(5, 1, 0.3, 1, (x) => cyl(0.1, 0.1, 0.2, 16, x - 0.95, 0.13, -1.76))]],
    [M.brass, [...[-1, 1].flatMap((x) => [-1, 1].map((z) => cyl(0.1, 0.1, 0.09, 18, x * 1.95, 0.0, z * 1.76))), ...grid(12, 1, 0.1, 1, (x) => box(0.03, 0.14, 0.03, x + 0.8, 0.25, 1.8))], false],
    [M.signal, [box(0.16, 0.08, 0.1, 1.95, 0.07, 0.5), box(0.16, 0.08, 0.1, 1.95, 0.07, 0.3)]],
  ], lines[4]);

  // 5 · ML Infrastructure: lid and heatsink
  layers[5] = part([
    [M.alloy, [box(2.7, 0.07, 2.4)]],
    [M.carbon, grid(17, 1, 0.155, 1, (x) => box(0.028, 0.5, 2.3, x, 0.28, 0))],
    [M.brass, [-0.7, 0, 0.7].map((z) => cyl(0.055, 0.055, 2.9, 14, 0, 0.3, z, 0, 0, Math.PI / 2)), false],
  ], lines[5]);

  const stack = new THREE.Group();
  layers.forEach((l, i) => { l.userData.index = i; stack.add(l); });
  // Guide rods through the corners, the way exploded drawings show how things line up.
  const rods = new THREE.BufferGeometry();
  rods.setAttribute('position', new THREE.Float32BufferAttribute(
    [-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [x * 1.3, -2.6, z * 1.15, x * 1.3, 2.9, z * 1.15])), 3));
  const rodLines = new THREE.LineSegments(rods, new THREE.LineDashedMaterial({ color: palette.line, transparent: true, opacity: 0.28, dashSize: 0.09, gapSize: 0.07 }));
  rodLines.computeLineDistances();
  stack.add(rodLines);
  scene.add(stack);

  const key = new THREE.DirectionalLight('#ffffff', 2.4);
  key.position.set(3, 7, 5);
  const rim = new THREE.DirectionalLight(palette.glow, 3);
  rim.position.set(-6, 1, -4);
  scene.add(key, rim);

  const signal = palette.signal.clone();
  const slide = layers.map(() => 0);
  const ray = new THREE.Raycaster();
  let active = -1;
  let open = reduced ? 1 : 0;
  let target = reduced ? 1 : 0;
  let turn = 0;

  return {
    resize(w, h) {
      camera.fov = 28;
      const fit = Math.max(1.08, 1.04 / (w / h));
      camera.position.set(7.4 * fit, 6.2 * fit, 9.6 * fit);
      camera.lookAt(0, -0.1, 0);
    },
    setOpen(v) { target = v ? 1 : 0; },
    setActive(i) { active = i; if (reduced) slide.forEach((_, k) => { slide[k] = k === i ? 1 : 0; }); },
    pick(p) {
      ray.setFromCamera(new THREE.Vector2(p.x, p.y), camera);
      const found = ray.intersectObjects(layers.map((l) => l.children[0]), false)[0];
      return found ? found.object.parent.userData.index : -1;
    },
    update(time, dt, pointer) {
      if (!reduced) open = lerp(open, target, 1 - Math.exp(-dt * 2.4));
      layers.forEach((layer, i) => {
        slide[i] = reduced ? slide[i] : lerp(slide[i], active === i ? 1 : 0, 1 - Math.exp(-dt * 7));
        const level = LEVEL[i];
        const packed = [-0.5, -0.34, -0.2, 0.0, 0.1, 0.28][level];
        const spread = (level - 2.5) * 0.86 - 0.1;
        layer.position.y = lerp(packed, spread, smooth(0, 1, open));
        layer.position.x = slide[i] * 0.55;
        layer.position.z = slide[i] * 0.75;
        lines[i].color.copy(palette.line).lerp(signal, slide[i]);
        lines[i].opacity = 0.42 + slide[i] * 0.55;
      });
      turn = lerp(turn, pointer.inside ? pointer.x * 0.22 : 0, 1 - Math.exp(-dt * 3));
      stack.rotation.y = turn;
    },
    setPalette(p) {
      palette = p;
      M.die.emissive.copy(p.glow);
      rim.color.copy(p.glow);
      rodLines.material.color.copy(p.line);
    },
  };
}
