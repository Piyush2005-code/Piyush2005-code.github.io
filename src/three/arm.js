import * as THREE from 'three';
import { at, rbox, cyl, turned, tube, slab, slot, screws, loft, part, setGrain, range, lerp, smooth, V2, V3, TAU } from './geometry';
import { library, chipTop } from './materials';
import { FLOOR } from './drone';

/**
 * A six-axis robotic arm for the Robotics Society work. Every link is built along +x with
 * its joint at the origin, and hangs on a real hinge, so the arm moves like one.
 */
const LOWER = 1.65;
const FORE = 1.5;
const SIDE = Math.PI / 2; // turns a part built around y so that it lies along z

/** Outline of a link: two round ends joined by their tangents. */
const bone = (r0, r1, length) => {
  const s = new THREE.Shape();
  const k = Math.asin((r0 - r1) / length);
  s.absarc(0, 0, r0, Math.PI / 2 - k, Math.PI * 1.5 + k, false);
  s.absarc(length, 0, r1, -Math.PI / 2 + k, Math.PI / 2 - k, false);
  s.closePath();
  return s;
};
const upright = (shape, thickness, z, bevel = 0.014) => at(new THREE.ExtrudeGeometry(shape, {
  depth: thickness - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 20,
}), 0, 0, z - thickness / 2 + bevel);
const ring = (n, r, y, phase = 0) => range(n, (k) => [Math.cos((k / n) * TAU + phase) * r, y, Math.sin((k / n) * TAU + phase) * r]);
/** Bolt circle on both faces of a joint that turns about z. */
const faceBolts = (n, r, z, size, x = 0) => {
  const one = screws(size, ring(n, r, z, 0.2));
  const both = (g) => [at(g.clone(), x, 0, 0, SIDE), at(g, x, 0, 0, -SIDE)];
  return { steel: one.steel.flatMap(both), dark: one.dark.flatMap(both) };
};
const drum = (r, half, x = 0) => at(turned([
  [0, half], [r * 0.62, half], [r * 0.66, half - 0.02], [r * 0.86, half - 0.02], [r * 0.9, half], [r * 0.97, half], [r, half - 0.03],
  [r, -half + 0.03], [r * 0.97, -half], [r * 0.9, -half], [r * 0.86, -half + 0.02], [r * 0.66, -half + 0.02], [r * 0.62, -half], [0, -half],
], 48), x, 0, 0, SIDE);
const halo = (r, z, x = 0) => [1, -1].map((s) => at(new THREE.TorusGeometry(r, 0.011, 8, 56), x, 0, s * z));

const base = (M) => part('robot-base', M, null, () => {
  const big = screws(0.055, ring(12, 0.98, 0.09));
  const small = screws(0.026, ring(24, 0.6, 0.4));
  return [
    ['gunmetal', [turned([[0, 0.09], [1.08, 0.09], [1.12, 0.06], [1.12, 0], [0, 0]], 72)]],
    ['nylon', [turned([[0.84, 0.09], [0.8, 0.13], [0.7, 0.3], [0.68, 0.38], [0.66, 0.4], [0, 0.4]], 64)]],
    ['orange', range(8, (k) => {
      const a = (k / 8) * TAU + 0.39;
      const rib = new THREE.Shape([V2(0.66, 0.09), V2(0.95, 0.09), V2(0.93, 0.14), V2(0.72, 0.36), V2(0.66, 0.36)]);
      return upright(rib, 0.07, 0).rotateY(a);
    })],
    ['steel', [...big.steel, ...small.steel]], ['dark', [...big.dark, ...small.dark]],
    ['black', [rbox(0.34, 0.24, 0.4, -0.86, 0.22, 0, 0, 0, 0, 0.03), ...[0.1, -0.1].map((z) => cyl(0.06, 0.06, 0.14, 20, -1.08, 0.24, z, 0, 0, SIDE))]],
    ['brass', [0.1, -0.1].map((z) => at(new THREE.TorusGeometry(0.062, 0.012, 8, 24), -1.12, 0.24, z, 0, SIDE))],
    ['rubber', [0.1, -0.1].map((z) => tube([[-1.12, 0.24, z], [-1.4, 0.22, z * 1.4], [-1.62, 0.06, z * 2.6], [-2.05, 0.035, z * 4]], 0.036, 36, 10))],
  ];
});

const turret = (M) => part('robot-turret', M, null, () => {
  const cheek = new THREE.Shape([V2(-0.56, 0.06), V2(0.58, 0.06), V2(0.56, 0.42), V2(0.46, 0.82), V2(0.3, 0.98), V2(0.02, 0.98), V2(-0.16, 0.86), V2(-0.5, 0.36)]);
  cheek.holes.push(slot(-0.22, 0.3, 0.11, 0.05, 0.9), slot(0.02, 0.24, 0.1, 0.04, 0));
  const bolts = screws(0.026, ring(16, 0.5, 0.08));
  const fins = range(9, (i) => rbox(0.03, 0.3, 0.42, -0.5 - i * 0.045, 0.32, 0, 0, 0, 0, 0.008));
  return [
    ['black', [turned([[0, 0.1], [0.6, 0.1], [0.64, 0.07], [0.64, 0.02], [0.6, 0], [0, 0]], 64), ...fins]],
    ['neon', [at(new THREE.TorusGeometry(0.645, 0.011, 8, 72), 0, 0.045, 0, SIDE)]],
    ['orange', [upright(cheek, 0.12, 0.42, 0.018), upright(cheek, 0.12, -0.42, 0.018)]],
    ['nylon', [rbox(0.8, 0.34, 0.7, -0.04, 0.24, 0, 0, 0, 0, 0.04)]],
    ['gunmetal', [cyl(0.15, 0.15, 0.5, 32, -0.66, 0.32, 0, 0, 0, SIDE)]],
    ['steel', bolts.steel], ['dark', bolts.dark],
    ['white', [1, -1].map((s) => rbox(0.3, 0.035, 0.004, 0.3, 0.3, s * 0.482, 0, 0, 0, 0.001))],
  ];
});

const motor = (r, length, x, y, z, rz) => {
  const g = [
    turned([[0, length], [r * 0.8, length], [r * 0.92, length - 0.02], [r * 0.92, 0.02], [0, 0]], 32),
    ...range(7, (i) => turned([[r * 0.9, 0.07 + i * 0.045], [r, 0.075 + i * 0.045], [r, 0.09 + i * 0.045], [r * 0.9, 0.095 + i * 0.045]], 32)),
  ];
  return g.map((o) => at(o, x, y, z, 0, 0, rz));
};

const lowerArm = (M) => part('robot-lower', M, null, () => {
  const plate = bone(0.4, 0.31, LOWER);
  const tri = (...p) => plate.holes.push(new THREE.Path(p.map(([x, y]) => V2(x, y))));
  tri([0.5, 0.2], [0.76, 0.2], [0.5, -0.06]);
  tri([0.6, -0.2], [0.86, 0.07], [0.86, -0.2]);
  tri([0.95, 0.19], [1.18, 0.18], [0.95, -0.05]);
  const a = faceBolts(10, 0.27, 0.265, 0.026);
  const b = faceBolts(8, 0.2, 0.265, 0.024, LOWER);
  const rods = range(6, (i) => cyl(0.022, 0.022, 0.42, 12, 0.5 + i * 0.13, i % 2 ? 0.225 : -0.235, 0, SIDE));
  return [
    ['orange', [upright(plate, 0.1, 0.2), upright(plate, 0.1, -0.2)]],
    ['black', [drum(0.33, 0.275), drum(0.255, 0.275, LOWER)]],
    ['neon', [...halo(0.225, 0.276), ...halo(0.17, 0.276, LOWER)]],
    ['steel', [...a.steel, ...b.steel, ...rods]], ['dark', [...a.dark, ...b.dark]],
    ['gunmetal', [cyl(0.075, 0.075, 0.72, 28, 0.72, -0.02, 0, 0, 0, SIDE), ...[0.38, 1.06].map((x) => cyl(0.09, 0.09, 0.06, 28, x, -0.02, 0, 0, 0, SIDE))]],
    ['chrome', [cyl(0.036, 0.036, 0.42, 20, 1.26, -0.02, 0, 0, 0, SIDE)]],
    ['rubber', [0.31, 0.36].map((z) => tube([[-0.02, 0.38, z], [0.3, 0.46, z], [0.8, 0.41, z], [1.3, 0.38, z], [1.62, 0.36, z]], 0.026, 44, 8))],
    ['nylon', [0.3, 0.78, 1.28].map((x) => rbox(0.07, 0.1, 0.17, x, 0.405, 0.32, 0, 0, 0, 0.014))],
  ];
});

const elbow = (M) => part('robot-elbow', M, null, () => {
  const shell = new THREE.Shape([V2(-0.36, -0.24), V2(0.4, -0.24), V2(0.62, -0.15), V2(0.62, 0.17), V2(0.4, 0.33), V2(-0.24, 0.35), V2(-0.36, 0.2)]);
  const bolts = screws(0.018, [[-0.26, 0.37, 0.09], [-0.26, 0.37, -0.09], [0.32, 0.35, 0.09], [0.32, 0.35, -0.09]]);
  return [
    ['orange', [upright(shell, 0.27, 0, 0.03)]],
    ['nylon', [turned([[0.21, 0.62], [0.24, 0.63], [0.245, 0.72], [0.21, 0.73]], 40, 0, 0, 0, 0, 0, -SIDE), rbox(0.46, 0.04, 0.24, 0.03, 0.36, 0, 0, 0, 0, 0.012)]],
    ['black', [...motor(0.115, 0.42, -0.34, 0.13, 0.0, SIDE), ...motor(0.085, 0.36, -0.34, -0.1, 0.08, SIDE), ...motor(0.085, 0.36, -0.34, -0.1, -0.08, SIDE)]],
    ['brass', [cyl(0.03, 0.03, 0.05, 16, -0.78, 0.13, 0, 0, 0, SIDE), ...[0.08, -0.08].map((z) => cyl(0.022, 0.022, 0.05, 16, -0.72, -0.1, z, 0, 0, SIDE))]],
    ['steel', bolts.steel], ['dark', [...bolts.dark, ...range(5, (i) => rbox(0.018, 0.012, 0.16, -0.08 + i * 0.05, 0.382, 0, 0, 0, 0, 0.003))]],
    ['ledGreen', [cyl(0.012, 0.012, 0.012, 12, 0.2, 0.384, 0.07)]],
  ];
});

const forearm = (M) => part('robot-forearm', M, null, () => {
  const section = (x, h, w) => range(20, (k) => {
    const a = (k / 20) * TAU;
    const p = 0.55; // between a circle and a square
    return [x, Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** p * h, Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** p * w];
  });
  const alongX = (points) => turned(points, 44, 0, 0, 0, 0, 0, -SIDE);
  const fork = bone(0.15, 0.13, 0.3);
  const bolts = screws(0.016, [0.86, 1.08].flatMap((x) => [[x, 0.176, 0.08], [x, 0.176, -0.08]]));
  return [
    ['orange', [loft([[0.72, 0.2, 0.19], [0.78, 0.215, 0.2], [0.98, 0.18, 0.175], [1.16, 0.15, 0.155], [1.2, 0.14, 0.145]].map((s) => section(...s)), 0.5)]],
    ['black', [alongX([[0, 0.76], [0.2, 0.76], [0.215, 0.74], [0.215, 0.7], [0, 0.69]]), ...[0.13, -0.13].map((z) => at(upright(fork, 0.05, z), FORE - 0.3, 0, 0))]],
    ['neon', [at(new THREE.TorusGeometry(0.213, 0.01, 8, 56), 0.735, 0, 0, 0, SIDE)]],
    ['nylon', [rbox(0.3, 0.05, 0.2, 0.96, 0.175, 0, 0, 0, -0.15, 0.014)]],
    ['steel', [...bolts.steel, ...faceBolts(6, 0.08, 0.158, 0.014, FORE).steel]], ['dark', bolts.dark],
    ['rubber', [tube([[0.7, 0.24, 0.12], [0.9, 0.27, 0.15], [1.2, 0.22, 0.2], [1.46, 0.12, 0.2]], 0.02, 30, 8)]],
  ];
});

const wrist = (M) => part('robot-wrist', M, null, () => {
  const alongX = (points, seg = 40) => turned(points, seg, 0, 0, 0, 0, 0, -SIDE);
  const flange = screws(0.013, ring(8, 0.105, 0.335));
  return [
    ['gunmetal', [drum(0.125, 0.1), alongX([[0.1, 0.06], [0.115, 0.1], [0.115, 0.24], [0.14, 0.27], [0.14, 0.33], [0, 0.335]])]],
    ['neon', [at(new THREE.TorusGeometry(0.118, 0.008, 8, 44), 0.19, 0, 0, 0, SIDE)]],
    ['steel', flange.steel.map((g) => at(g, 0, 0, 0, 0, 0, -SIDE))], ['dark', flange.dark.map((g) => at(g, 0, 0, 0, 0, 0, -SIDE))],
  ];
});

const palm = (M) => part('robot-palm', M, null, () => {
  const alongX = (points, seg = 40) => turned(points, seg, 0, 0, 0, 0, 0, -SIDE);
  return [
    ['orange', [alongX([[0, 0], [0.15, 0], [0.19, 0.03], [0.19, 0.1], [0.16, 0.13], [0, 0.13]])]],
    ['black', [alongX([[0, 0.13], [0.12, 0.13], [0.11, 0.17], [0, 0.17]]), ...range(3, (k) => rbox(0.12, 0.09, 0.12, 0.1, 0.175, 0, 0, 0, 0, 0.015).rotateX((k / 3) * TAU))]],
    ['lens', [at(new THREE.SphereGeometry(0.05, 24, 10, 0, TAU, 0, 1.4), 0.15, 0, 0, 0, 0, -SIDE)]],
  ];
});
const finger = (M) => part('robot-finger', M, null, () => [
  ['nylon', [upright(bone(0.05, 0.038, 0.24), 0.07, 0, 0.008)]],
  ['steel', [cyl(0.02, 0.02, 0.11, 14, 0, 0, 0, SIDE), cyl(0.016, 0.016, 0.1, 14, 0.24, 0, 0, SIDE)]],
  ['orange', [rbox(0.14, 0.012, 0.05, 0.12, 0.046, 0, 0, 0, -0.05, 0.004)]],
]);
const fingertip = (M) => part('robot-tip', M, null, () => [
  ['gunmetal', [upright(bone(0.036, 0.02, 0.2), 0.055, 0, 0.006)]],
  ['rubber', [rbox(0.12, 0.016, 0.06, 0.13, -0.03, 0, 0, 0, 0.08, 0.006)]],
]);
/** What the hand is holding: a bare processor. */
const cargo = (M) => part('robot-cargo', M, null, () => {
  const square = (w) => new THREE.Shape([V2(-w, -w), V2(w, -w), V2(w, w), V2(-w, w)]);
  return [
    ['pcbBlack', [slab(square(0.15), 0.022, 0.003)]],
    ['chipFace', [at(slab(square(0.085), 0.022, 0.004), 0, 0.022, 0)]],
    ['neon', range(4, (k) => rbox(0.2, 0.007, 0.007, 0, 0.026, 0.108, 0, 0, 0, 0.002).rotateY(k * SIDE))],
    ['gold', range(28, (k) => { const side = Math.floor(k / 7); return rbox(0.018, 0.012, 0.03, -0.105 + (k % 7) * 0.035, 0.004, 0.158, 0, 0, 0, 0.003).rotateY(side * SIDE); })],
  ];
});

export function armModel({ palette, lite }) {
  setGrain(0.5);
  const M = library({ lite });
  M.orange = M.canopy.clone();
  M.orange.color.set('#d4560f');
  M.chrome = M.steel.clone();
  M.chrome.roughness = 0.12;
  M.chipFace = new THREE.MeshStandardMaterial({ color: '#ffffff', map: chipTop('cargo', [['PSB', 250, 96], ['EDGE AI', 340, 46]]), roughness: 0.5 });
  M.neon = new THREE.MeshStandardMaterial({ color: '#05080f', emissive: palette.glow.clone(), emissiveIntensity: 2.6 });

  const joint = (parent, x, y, ...parts) => {
    const g = new THREE.Group();
    g.position.set(x, y, 0);
    g.add(...parts);
    parent.add(g);
    return g;
  };
  const root = new THREE.Group();
  joint(root, 0, FLOOR, base(M));
  const yaw = joint(root, 0, FLOOR + 0.4, turret(M));
  const shoulder = joint(yaw, 0.14, 0.7, lowerArm(M));
  const bend = joint(shoulder, LOWER, 0, elbow(M));
  const roll = joint(bend, 0, 0, forearm(M));
  const pitch = joint(roll, FORE, 0, wrist(M));
  const hand = joint(pitch, 0.335, 0, palm(M));
  const fingers = range(3, (k) => {
    const seat = new THREE.Group();
    seat.rotation.x = (k / 3) * TAU;
    hand.add(seat);
    const knuckle = joint(seat, 0.12, 0.175, finger(M));
    return { knuckle, tip: joint(knuckle, 0.24, 0, fingertip(M)) };
  });
  const held = joint(hand, 0.44, 0, cargo(M));
  held.scale.setScalar(1.25);

  const angles = { yaw: 0, shoulder: 0, elbow: 0, roll: 0, pitch: 0, hand: 0, grip: 0 };
  const apply = () => {
    yaw.rotation.y = angles.yaw;
    shoulder.rotation.z = angles.shoulder;
    bend.rotation.z = angles.elbow;
    roll.rotation.x = angles.roll;
    pitch.rotation.z = angles.pitch;
    hand.rotation.x = angles.hand;
    fingers.forEach(({ knuckle, tip }) => { knuckle.rotation.z = lerp(0.12, 0.7, angles.grip); tip.rotation.z = lerp(-0.42, -0.95, angles.grip); });
  };
  return {
    root, M,
    /** e: reaching out, hand open. fold: every joint closed up on the base. */
    pose({ e = 0, fold = 0 }) {
      const f = (a, b) => smooth(a, b, fold);
      const reach = smooth(0, 1, e);
      angles.yaw = lerp(lerp(-0.5, 0.35, reach), 0.9, f(0, 0.7));
      angles.shoulder = lerp(lerp(2.0, 1.42, reach), 2.4, f(0.1, 0.9));
      angles.elbow = lerp(lerp(-2.05, -1.32, reach), -2.8, f(0, 0.8));
      angles.roll = lerp(lerp(0.5, 0, reach), 1.6, f(0.2, 1));
      angles.pitch = lerp(lerp(-0.7, -0.15, reach), 1.5, f(0, 0.6));
      angles.hand = 0;
      angles.grip = 0.12 + smooth(0.6, 1, e) * 0.6;
      held.position.x = 0.44 + smooth(0.6, 1, e) * 0.12;
      held.rotation.set(0.5, 0, -SIDE * 0.55);
      apply();
    },
    tick(time, on, e) {
      // Small, unhurried moves: the arm keeps inspecting what it holds
      angles.yaw += Math.sin(time * 0.55) * 0.2 * on;
      angles.shoulder += Math.sin(time * 0.8) * 0.055 * on;
      angles.elbow += Math.sin(time * 0.8 + 0.9) * 0.1 * on;
      angles.roll += Math.sin(time * 0.6 + 2) * 0.35 * on;
      angles.pitch += Math.sin(time * 1.1 + 1) * 0.18 * on;
      angles.hand += Math.sin(time * 0.7) * 1.1 * on;
      apply();
      held.rotation.y = time * 0.9 * smooth(0.6, 1, e) * on;
    },
    setPalette(p) { M.neon.emissive.copy(p.glow); },
  };
}
