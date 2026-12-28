import * as THREE from 'three';
import { at, box, rbox, cyl, turned, tube, blades, screws, part, setGrain, range, seeded, lerp, smooth, TAU } from './geometry';
import { library, paint, circuitBoard, chipTop } from './materials';
import { soic, chipCap, group } from './board';

/**
 * Projects: the machine they were written on. Code runs down the display, the keys type,
 * windows step out of the screen, and the body lifts apart into keyboard, mainboard,
 * battery and case.
 */
const W = 4.4;
const D = 3.0;
const LID = 2.86;
const mono = (size, weight = 500) => `${weight} ${size}px "JetBrains Mono Variable", monospace`;
const INK = { k: '#7db4ff', f: '#ffd479', s: '#8ee3a1', c: '#66758f', n: '#ff9f7a', p: '#d9e2f1' };

const frame = (g, w, h, title) => {
  g.fillStyle = '#0b1220'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#162238'; g.fillRect(0, 0, w, 44);
  ['#ff6b5e', '#ffc24b', '#4fd07a'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(28 + i * 26, 22, 8, 0, 7); g.fill(); });
  g.fillStyle = '#9fb0cc'; g.font = mono(20); g.fillText(title, 120, 29);
};
// [indent, [ink, text]...] per line
const CODE = [
  [0, 'c', '/* cooperative priority scheduler */'],
  [0, 'k', 'static', 'p', ' task_t *', 'f', 'pick_next', 'p', '(', 'k', 'void', 'p', ') {'],
  [1, 'p', 'task_t *best = ', 'n', 'NULL', 'p', ';'],
  [1, 'k', 'for', 'p', ' (', 'k', 'int', 'p', ' i = ', 'n', '0', 'p', '; i < ', 'n', 'MAX_TASKS', 'p', '; i++) {'],
  [2, 'p', 'task_t *t = &tasks[i];'],
  [2, 'k', 'if', 'p', ' (t->state != ', 'n', 'READY', 'p', ') ', 'k', 'continue', 'p', ';'],
  [2, 'k', 'if', 'p', ' (!best || t->prio > best->prio)'],
  [3, 'p', 'best = t;'],
  [1, 'p', '}'],
  [1, 'k', 'return', 'p', ' best;'],
  [0, 'p', '}'],
  [0, 'p', ''],
  [0, 'k', 'void', 'f', ' schedule', 'p', '(', 'k', 'void', 'p', ') {'],
  [1, 'p', 'task_t *next = ', 'f', 'pick_next', 'p', '();'],
  [1, 'k', 'if', 'p', ' (!next || next == current) ', 'k', 'return', 'p', ';'],
  [1, 'f', 'context_switch', 'p', '(current, next);'],
  [0, 'p', '}'],
];
const editor = () => paint('ui-editor', 1408, 880, (g, w, h) => {
  frame(g, w, h, 'scheduler.c');
  g.fillStyle = '#0f192b'; g.fillRect(0, 44, 250, h);
  g.font = mono(21);
  ['src/', '  boot.S', '  mmu.c', '  scheduler.c', '  onnx_rt.c', '  kernels/', '    gemm.c', '    conv2d.c', 'Makefile'].forEach((t, i) => {
    if (i === 3) { g.fillStyle = '#21365a'; g.fillRect(0, 70 + i * 40, 250, 40); }
    g.fillStyle = i === 3 ? '#e6eefc' : '#8496b4'; g.fillText(t, 20, 98 + i * 40);
  });
  CODE.forEach(([indent, ...bits], i) => {
    const y = 102 + i * 45;
    g.font = mono(26); g.fillStyle = '#3e4d68'; g.fillText(String(i + 1).padStart(2, ' '), 272, y);
    let x = 336 + indent * 52;
    for (let b = 0; b < bits.length; b += 2) { g.fillStyle = INK[bits[b]]; g.fillText(bits[b + 1], x, y); x += g.measureText(bits[b + 1]).width; }
  });
});
const terminal = () => paint('ui-terminal', 768, 512, (g, w, h) => {
  frame(g, w, h, 'terminal');
  g.font = mono(27);
  [['s', '$ ls projects/'], ['p', 'lumina/        unikernel/'], ['p', 'os-scheduler/  counsel-ai/'], ['p', 'jarvis/        wili-2018/'], ['p', 'chart-gen/     crop-unet/'], ['s', '$ make && ./run'], ['s', '$ _']]
    .forEach(([ink, t], i) => { g.fillStyle = INK[ink]; g.fillText(t, 30, 100 + i * 57); });
});
const gantt = () => paint('ui-gantt', 768, 512, (g, w, h) => {
  frame(g, w, h, 'round-robin');
  const rows = [['P1', '#6aa8ff', [[0, 2], [6, 2], [11, 1]]], ['P2', '#8ee3a1', [[2, 2], [8, 2]]], ['P3', '#ffd479', [[4, 1]]], ['P4', '#ff9f7a', [[5, 1], [10, 1], [12, 2]]]];
  rows.forEach(([name, colour, runs], i) => {
    const y = 84 + i * 92;
    g.fillStyle = '#9fb0cc'; g.font = mono(26); g.fillText(name, 26, y + 40);
    g.fillStyle = '#13203a'; g.fillRect(90, y, 650, 62);
    g.fillStyle = colour; runs.forEach(([a, n]) => g.fillRect(92 + a * 46, y + 6, n * 46 - 4, 50));
  });
  g.fillStyle = '#66758f'; g.font = mono(20); range(8, (i) => g.fillText(String(i * 2), 88 + i * 92, 484));
});
const network = () => paint('ui-network', 768, 512, (g, w, h) => {
  frame(g, w, h, 'model');
  const layers = [4, 6, 6, 5, 3];
  const spot = (l, i) => [96 + l * 144, 280 + (i - (layers[l] - 1) / 2) * 66];
  const rnd = seeded(8);
  layers.slice(1).forEach((n, l) => range(layers[l], (a) => range(n, (b) => {
    g.strokeStyle = `rgba(110,170,255,${0.1 + rnd() * 0.5})`; g.lineWidth = 1 + rnd() * 2.4;
    g.beginPath(); g.moveTo(...spot(l, a)); g.lineTo(...spot(l + 1, b)); g.stroke();
  })));
  layers.forEach((n, l) => range(n, (i) => { g.fillStyle = ['#8ee3a1', '#6aa8ff', '#6aa8ff', '#6aa8ff', '#ffd479'][l]; g.beginPath(); g.arc(...spot(l, i), 17, 0, 7); g.fill(); }));
});

const bottom = (M) => part('pc-bottom', M, null, () => [
  ['body', [rbox(W, 0.07, D, 0, 0, 0, 0, 0, 0, 0.034), ...[[1, 0], [-1, 0]].map(([s]) => rbox(0.05, 0.1, D - 0.1, s * (W / 2 - 0.03), 0.07, 0, 0, 0, 0, 0.02)), rbox(W - 0.1, 0.1, 0.05, 0, 0.07, D / 2 - 0.03, 0, 0, 0, 0.02)]],
  ['rubber', [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, z]) => cyl(0.12, 0.13, 0.04, 28, x * 1.9, -0.05, z * 1.24))],
  ['dark', range(26, (i) => rbox(0.05, 0.01, 0.42, -1.5 + i * 0.12, 0.037, -1.05, 0, 0, 0, 0.004))],
  ['steel', screws(0.024, [[2, 0.05, 1.3], [-2, 0.05, 1.3], [2, 0.05, -1.3], [-2, 0.05, -1.3], [0, 0.05, 1.3]]).steel],
]);
const mainboard = (M) => part('pc-main', M, null, () => {
  const rnd = seeded(12);
  const top = [];
  top.push(['black', rbox(0.62, 0.06, 0.62, 0, 0.03, -0.72)], ['silicon', rbox(0.34, 0.03, 0.3, 0, 0.075, -0.72, 0, 0, 0, 0.004)]);
  range(4, (i) => top.push(['black', rbox(0.3, 0.05, 0.22, (i < 2 ? -0.62 : 0.62), 0.03, -0.9 + (i % 2) * 0.32)]));
  [[-0.95, -0.36, 0], [0.98, -0.36, 0], [0.32, -0.24, 1.571], [-0.36, -0.24, 1.571]].forEach(([x, z, t]) => top.push(...soic(x, z, t)));
  range(60, () => {
    const x = (rnd() - 0.5) * 2.3;
    const z = -0.16 - rnd() * 0.95;
    if ((Math.abs(x) < 0.42 && z < -0.32) || Math.abs(Math.abs(x) - 0.62) < 0.2 || Math.abs(Math.abs(x) - 0.96) < 0.18) return;
    top.push(...chipCap(x, z, rnd() > 0.5 ? 1.571 : 0, 0.9, rnd() > 0.5 ? 'tan' : 'black'));
  });
  return [['pcbMain', [rbox(2.6, 0.04, 1.16, 0, -0.02, -0.66, 0, 0, 0, 0.01)]], ...group(top)];
});
const cooling = (M) => part('pc-cooling', M, null, () => [
  ['copper', [rbox(0.44, 0.035, 0.4, 0, 0, -0.72), tube([[-1.62, 0.02, -1.24], [-1.1, 0.02, -1.22], [-0.5, 0.02, -0.78], [0.5, 0.02, -0.78], [1.1, 0.02, -1.22], [1.62, 0.02, -1.24]], 0.04, 80, 10), tube([[-1.62, 0.02, -1.33], [-1.0, 0.02, -1.31], [-0.4, 0.02, -0.66], [0.4, 0.02, -0.66], [1.0, 0.02, -1.31], [1.62, 0.02, -1.33]], 0.034, 80, 10)]],
  ['alu', [-1, 1].flatMap((s) => range(22, (i) => rbox(0.012, 0.12, 0.2, s * (1.34 + i * 0.03), 0.02, -1.29, 0, 0, 0, 0.003)))],
  ['black', [-1, 1].map((s) => turned([[0.4, 0.07], [0.43, 0.07], [0.43, -0.07], [0.4, -0.07], [0.4, 0.07]], 48, s * 1.68, 0, -0.72))],
]);
const fan = (M) => part('pc-fan', M, null, () => [
  ['nylon', [turned([[0, 0.05], [0.14, 0.05], [0.16, 0.03], [0.16, -0.04], [0, -0.04]], 32), ...blades({ count: 23, radius: 0.385, root: 0.14, chord: 0.1, pitch: [1.1, 1.0], sweep: 0.12, stations: 4 })]],
  ['alu', [cyl(0.09, 0.09, 0.004, 28, 0, 0.053, 0)]],
]);
const battery = (M) => part('pc-battery', M, null, () => [
  ['black', range(4, (i) => rbox(0.88, 0.085, 1.06, -1.395 + i * 0.93, 0, 0.74, 0, 0, 0, 0.03))],
  ['white', range(4, (i) => rbox(0.5, 0.004, 0.2, -1.395 + i * 0.93, 0.0435, 0.86, 0, 0, 0, 0.001))],
  ['yellow', range(4, (i) => rbox(0.88, 0.004, 0.03, -1.395 + i * 0.93, 0.0435, 0.32, 0, 0, 0, 0.001))],
  ['wireRed', [tube([[-0.05, 0, 0.2], [-0.05, 0.05, 0.05], [-0.12, 0.05, -0.08]], 0.016)]], ['wireBlack', [tube([[0.05, 0, 0.2], [0.05, 0.05, 0.05], [0.02, 0.05, -0.08]], 0.016)]],
]);

const KEY = 0.268;
const Z0 = -0.98;
/** x, z and width of every key. */
const KEYS = [
  ...range(4, (r) => { const n = 14 - (r > 1 ? 1 : 0); return range(n, (i) => { const wide = r > 1 && i === n - 1; return [(-6.5 + i) * KEY + (wide ? KEY / 2 : 0), Z0 + r * KEY, wide ? 2 : 1]; }); }).flat(),
  ...[[-6.5, 1], [-5.5, 1], [-4.5, 1], [-3.25, 1.5], [0, 5], [3.25, 1.5], [4.5, 1], [5.5, 1], [6.5, 1]].map(([x, w]) => [x * KEY, Z0 + 4 * KEY, w]),
];
const deck = (M) => part('pc-deck', M, null, () => [
  ['body', [rbox(W, 0.06, D, 0, 0, 0, 0, 0, 0, 0.028)]],
  ['black', [rbox(3.86, 0.012, 1.44, 0, 0.03, Z0 + 2 * KEY, 0, 0, 0, 0.005)]],
  ['keylight', range(5, (r) => rbox(3.7, 0.006, 0.12, 0, 0.038, Z0 + r * KEY, 0, 0, 0, 0.002))],
  ['pad', [rbox(1.56, 0.012, 0.92, 0, 0.03, 0.9, 0, 0, 0, 0.005)]],
  ['dark', [1, -1].flatMap((s) => range(34, (i) => cyl(0.011, 0.011, 0.004, 6, s * (2.02 + (i % 2) * 0.06), 0.032, -0.95 + i * 0.036)))],
  ['gunmetal', [cyl(0.075, 0.075, 3.5, 24, 0, 0.05, -D / 2 + 0.01, 0, 0, Math.PI / 2)]],
]);
const key = (M, w) => part(`pc-key-${w}`, M, null, () => [['key', [rbox(w * KEY - 0.036, 0.05, KEY - 0.036, 0, 0, 0, 0, 0, 0, 0.014)]]]);

const lid = (M) => part('pc-lid', M, null, () => {
  const w = W - 0.02;
  const mark = [[[-0.2, 0.16], [-0.38, 0], [-0.2, -0.16]], [[0.2, 0.16], [0.38, 0], [0.2, -0.16]], [[0.07, 0.24], [-0.07, -0.24]]];
  return [
    ['body', [rbox(w, LID, 0.07, 0, LID / 2 + 0.05, -0.025, 0, 0, 0, 0.034)]],
    ['black', [rbox(w - 0.05, LID - 0.05, 0.016, 0, LID / 2 + 0.05, 0.014, 0, 0, 0, 0.006), rbox(0.3, 0.05, 0.02, 0, LID - 0.02, 0.018, 0, 0, 0, 0.008)]],
    ['lens', [cyl(0.016, 0.016, 0.01, 16, 0, LID - 0.02, 0.03, Math.PI / 2)]],
    ['neon', mark.map((pts) => tube(pts.length > 2 ? pts.map(([x, y]) => [-x, LID / 2 + 0.05 + y, -0.064]) : [pts[0], [0, 0], pts[1]].map(([x, y]) => [-x, LID / 2 + 0.05 + y, -0.064]), 0.018, 20, 6))],
  ];
});
const screen = (M) => part('pc-screen', M, null, () => [['editor', [new THREE.PlaneGeometry(4.12, 2.575).translate(0, LID / 2 + 0.03, 0.026)]]]);
const pane = (M, name, w) => part(`pc-pane-${name}`, M, null, () => [
  [name, [new THREE.PlaneGeometry(w, w / 1.5).translate(0, 0, 0.0125)]],
  ['body', [rbox(w + 0.05, w / 1.5 + 0.05, 0.02, 0, 0, 0, 0, 0, 0, 0.009)]],
]);

export function laptopModel({ palette, lite }) {
  setGrain(0.55);
  const M = library({ lite });
  const lit = (map, power) => new THREE.MeshStandardMaterial({ color: '#020306', emissive: '#ffffff', emissiveMap: map, emissiveIntensity: power, roughness: 0.3 });
  Object.assign(M, {
    editor: lit(editor(), 0.95), terminal: lit(terminal(), 0.95), gantt: lit(gantt(), 0.95), network: lit(network(), 0.95),
    body: M.alu.clone(), pad: M.alu.clone(), key: new THREE.MeshStandardMaterial({ color: '#15171c', roughness: 0.55, metalness: 0.1 }),
    silicon: new THREE.MeshStandardMaterial({ color: '#59606f', metalness: 0.9, roughness: 0.2 }),
    pcbMain: new THREE.MeshStandardMaterial({ map: circuitBoard('pc', { base: '#0e1a2b', trace: '#1c3150', density: 200, seed: 15 }), roughness: 0.42, metalness: 0.25 }),
    neon: new THREE.MeshStandardMaterial({ color: '#05080f', emissive: palette.glow.clone(), emissiveIntensity: 2.4 }),
    keylight: new THREE.MeshStandardMaterial({ color: '#05080f', emissive: palette.glow.clone(), emissiveIntensity: 1.3 }),
  });
  M.body.color.set('#9aa1ac');
  M.body.roughness = 0.36;
  M.pad.color.set('#7b828d');
  M.pad.roughness = 0.5;

  const root = new THREE.Group();
  root.scale.setScalar(1.12);
  const pc = new THREE.Group();
  pc.position.y = -1.15;
  root.add(pc);
  const layer = (...objects) => { const g = new THREE.Group(); g.add(...objects); pc.add(g); return g; };
  const under = layer(bottom(M));
  const cells = layer(battery(M));
  const inside = layer(mainboard(M));
  const pipes = layer(cooling(M));
  const fans = [-1, 1].map((s) => { const f = fan(M); f.position.set(s * 1.68, 0, -0.72); pipes.add(f); return { f, s }; });
  const upper = layer(deck(M));
  const rnd = seeded(4);
  const keys = KEYS.map(([x, z, w]) => { const k = key(M, w); k.position.set(x, 0, z); upper.add(k); return { k, at: rnd() }; });
  const hinge = new THREE.Group();
  hinge.position.set(0, 0.06, -D / 2 + 0.01);
  upper.add(hinge);
  hinge.add(lid(M), screen(M));
  // Windows that step out of the display: home position in the lid, then where they float
  const panes = [['terminal', 1.72, [-1.72, 2.5, 0.75], 0.3], ['gantt', 1.6, [1.78, 2.42, 0.95], -0.3], ['network', 1.5, [1.62, 0.95, 1.25], -0.24]].map(([name, w, to, turn]) => {
    const p = pane(M, name, w);
    hinge.add(p);
    return { p, to, turn, from: [to[0] * 0.6, LID / 2 + (to[1] - 1.6) * 0.3, -0.02] };
  });

  let turn = 0;
  return {
    root, M,
    /** e: windows out, body apart. fold: lid shut. */
    pose({ e = 0, fold = 0 }) {
      const shut = smooth(0, 0.8, fold);
      const apart = smooth(0.15, 1, e);
      under.position.y = -0.1 - apart * 0.78;
      cells.position.y = -0.02 - apart * 0.4;
      inside.position.y = 0.0 - apart * 0.3;
      pipes.position.y = 0.06 + apart * 0.02;
      upper.position.y = 0.16 + apart * 0.42;
      keys.forEach(({ k, at: a }) => { k.position.y = 0.055 + smooth(a * 0.3, 0.7 + a * 0.3, e) * 0.16; });
      hinge.rotation.x = lerp(-0.3, Math.PI / 2 - 0.02, shut);
      panes.forEach(({ p, from, to, turn: r }, i) => {
        const o = smooth(i * 0.12, 0.7 + i * 0.12, e);
        p.position.set(...from.map((v, k) => lerp(v, to[k], o)));
        p.rotation.y = r * o;
      });
    },
    spin(speed, dt) { turn += speed * dt; fans.forEach(({ f, s }) => { f.rotation.y = s * turn; }); },
    tick(time, on) {
      // Typing: a few keys go down at a time
      keys.forEach(({ k, at: a }) => { const beat = Math.sin(time * 7 + a * 400) * Math.sin(time * 2.3 + a * 90); k.position.y -= Math.max(0, beat - 0.8) * 0.13 * on; });
      panes.forEach(({ p }, i) => { p.position.y += Math.sin(time * 1.2 + i * 2) * 0.03 * on * smooth(0.2, 1, p.position.z); });
    },
    setPalette(p) { M.neon.emissive.copy(p.glow); M.keylight.emissive.copy(p.glow); },
  };
}
