import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { at, rbox, cyl, turned, tube, screws, loft, part, setGrain, range, lerp, smooth, V2, V3, TAU } from './geometry';
import { library, paint } from './materials';
import { FLOOR } from './drone';

/**
 * Activities & Achievements: a winner's cup with its laurel and medals. The bowl is made of
 * eight gold staves on hinges and opens like a flower around the star inside.
 */
const RIM = 1.62;
const starShape = (r, inner = 0.45) => new THREE.Shape(range(10, (i) => {
  const a = Math.PI / 2 + (i / 10) * TAU;
  const d = i % 2 ? r * inner : r;
  return V2(Math.cos(a) * d, Math.sin(a) * d);
}));
/** A star with a raised centre, facing +z on both sides. */
const star = (r, depth) => {
  const pts = starShape(r).getPoints();
  const n = pts.length - (pts[0].distanceTo(pts[pts.length - 1]) < 1e-6 ? 1 : 0);
  const pos = [];
  [1, -1].forEach((s) => range(n, (i) => {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const tri = [[0, 0, s * depth], [a.x, a.y, 0], [b.x, b.y, 0]];
    pos.push(...(s > 0 ? tri : [tri[0], tri[2], tri[1]]).flat());
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  return g;
};
const ring = (n, r, y) => range(n, (k) => [Math.cos((k / n) * TAU) * r, y, Math.sin((k / n) * TAU) * r]);

const plinth = (M) => part('cup-plinth', M, null, () => {
  const bolts = screws(0.035, ring(16, 1.2, 0.2));
  const studs = range(24, (k) => new THREE.SphereGeometry(0.034, 12, 8).translate(0.98, 0.62, 0).rotateY((k / 24) * TAU));
  return [
    ['lacquer', [
      turned([[0, 0.2], [1.3, 0.2], [1.36, 0.16], [1.38, 0.1], [1.38, 0], [0, 0]], 88),
      turned([[0, 0.78], [0.8, 0.78], [0.86, 0.75], [1.0, 0.26], [1.02, 0.2], [0, 0.2]], 88),
    ]],
    ['gold', [
      turned([[1.02, 0.2], [1.08, 0.2], [1.08, 0.25], [1.05, 0.28], [1.0, 0.28]], 88), turned([[0.8, 0.77], [0.88, 0.77], [0.89, 0.81], [0.85, 0.85], [0.6, 0.86], [0, 0.86]], 88),
      turned([[1.385, 0.09], [1.4, 0.08], [1.4, 0.05], [1.385, 0.04]], 88),
    ]],
    ['steel', bolts.steel], ['dark', bolts.dark], ['brass', studs.map((g) => g.scale(0.92, 0.95, 0.92))],
    ['neon', [at(new THREE.TorusGeometry(1.31, 0.01, 8, 96), 0, 0.2, 0, Math.PI / 2)]],
  ];
});
const plaque = (M) => part('cup-plaque', M, null, () => [
  ['gold', [rbox(0.86, 0.34, 0.05, 0, 0, 0, 0, 0, 0, 0.02)]],
  ['engraved', [new THREE.PlaneGeometry(0.8, 0.28).translate(0, 0, 0.0265)]],
  ['steel', [[-0.4, 0.13], [0.4, 0.13], [-0.4, -0.13], [0.4, -0.13]].map(([x, y]) => new THREE.SphereGeometry(0.014, 10, 6).translate(x, y, 0.027))],
]);

const stem = (M) => part('cup-stem', M, null, () => [
  ['gold', [
    turned([[0, 0.86], [0.56, 0.86], [0.58, 0.9], [0.5, 0.96], [0.3, 1.02], [0.17, 1.14], [0.13, 1.3], [0.13, 1.36], [0, 1.36]], 64),
    turned([[0.13, 1.34], [0.2, 1.36], [0.27, 1.42], [0.29, 1.49], [0.27, 1.56], [0.2, 1.62], [0.13, 1.64]], 64),
    turned([[0, 1.64], [0.13, 1.64], [0.14, 1.74], [0.2, 1.84], [0.34, 1.92], [0.36, 1.96], [0, 1.96]], 64),
  ]],
  ['brass', [...range(20, (k) => at(rbox(0.05, 0.16, 0.022, 0.283, 1.49, 0, 0, 0, 0, 0.01)).rotateY((k / 20) * TAU)), ...range(16, (k) => tube([[0.44, 0.975, 0], [0.3, 1.035, 0], [0.19, 1.13, 0]], 0.012, 12, 6).rotateY((k / 16) * TAU))]],
]);

// Bowl profile, measured from the hinge at the foot of the bowl
const BOWL = [[0.02, 0.0], [0.3, 0.05], [0.58, 0.2], [0.79, 0.46], [0.91, 0.8], [0.965, 1.18], [1.0, 1.5], [1.06, RIM]];
const HUB = 0.3;
const stave = (M) => part('cup-stave', M, null, () => {
  const w = (TAU / 8) * 0.988;
  const outer = BOWL.map(([r, y]) => V2(r + 0.06, y));
  const curve = new THREE.SplineCurve(outer).getPoints(26);
  const inner = curve.map((p) => V2(Math.max(0.03, p.x - 0.045), p.y + 0.012)).reverse();
  const shell = toCreasedNormals(new THREE.LatheGeometry([...curve, ...inner, curve[0]], 10, Math.PI / 2 - w / 2, w), 0.5);
  const at3 = (i, a, lift) => { const p = curve[i]; return [Math.cos(a) * (p.x + lift), p.y, Math.sin(a) * (p.x + lift)]; };
  const rib = (a, r) => tube(range(9, (k) => at3(5 + Math.round(k * 2.4), a, 0.004)), r, 34, 6);
  return [
    ['gold', [shell]],
    ['brass', [rib(w * 0.5 - 0.02, 0.012), rib(-w * 0.5 + 0.02, 0.012), tube(range(9, (k) => at3(18, lerp(-w * 0.48, w * 0.48, k / 8), 0.008)), 0.016, 24, 6)]],
    ['goldSatin', range(3, (k) => rib((k - 1) * 0.17, 0.02))],
  ].map(([m, list]) => [m, list.map((g) => g.translate(-HUB, 0, 0))]);
});
const rim = (M) => part('cup-rim', M, null, () => [
  ['gold', [turned([[1.09, 0], [1.16, 0.0], [1.2, 0.03], [1.21, 0.07], [1.17, 0.11], [1.1, 0.11], [1.07, 0.07], [1.09, 0]], 96)]],
  ['brass', range(56, (k) => new THREE.SphereGeometry(0.022, 10, 6).translate(1.205, 0.052, 0).rotateY((k / 56) * TAU))],
]);
const handle = (M) => part('cup-handle', M, null, () => {
  const path = [[1.04, 1.36, 0], [1.3, 1.5, 0], [1.62, 1.46, 0], [1.74, 1.16, 0], [1.6, 0.82, 0], [1.26, 0.56, 0], [1.02, 0.44, 0], [0.84, 0.46, 0]];
  const curl = range(18, (i) => { const a = -0.6 + i * 0.4; const r = 0.17 * (1 - i / 22); return [1.24 + Math.cos(a) * r, 1.62 + Math.sin(a) * r, 0]; });
  return [
    ['gold', [tube(path, 0.056, 64, 14), tube(curl, 0.028, 60, 10)]],
    ['brass', [[1.3, 1.5], [1.74, 1.16], [1.26, 0.56]].map(([x, y]) => new THREE.SphereGeometry(0.082, 20, 14).translate(x, y, 0))],
  ];
});

const heart = (M) => part('cup-star', M, null, () => [
  ['starlight', [star(0.46, 0.17)]],
  ['gold', [at(new THREE.TorusGeometry(0.58, 0.022, 10, 64)), at(new THREE.TorusGeometry(0.66, 0.012, 8, 64), 0, 0, 0, Math.PI / 2)]],
]);
const smallStar = (M) => part('cup-star-small', M, null, () => [['gold', [star(0.15, 0.055)]]]);

/** One branch of the laurel, curving up from the plinth. */
const laurel = (M, side) => part(`cup-laurel-${side}`, M, null, () => {
  const curve = new THREE.CatmullRomCurve3([V3(0.15, 0.42, 0), V3(1.1, 0.5, 0), V3(1.86, 1.05, 0), V3(2.14, 1.9, 0), V3(1.96, 2.76, 0), V3(1.5, 3.36, 0)]);
  const leaf = (len, w) => loft(range(9, (i) => {
    const t = i / 8;
    const half = w * Math.sin(Math.PI * Math.min(0.985, t * 0.93 + 0.05)) ** 0.8;
    const bend = Math.sin(t * Math.PI) * 0.05;
    return [[t * len, bend + 0.016, 0], [t * len, bend, half], [t * len, bend - 0.012, 0], [t * len, bend, -half]];
  }), 0.5);
  const leaves = range(14, (i) => {
    const t = 0.1 + i * 0.064;
    const p = curve.getPoint(t);
    const d = curve.getTangent(t);
    const angle = Math.atan2(d.y, d.x);
    const len = lerp(0.5, 0.34, i / 13);
    return [1, -1].map((s) => at(leaf(len, 0.1), p.x, p.y, 0, s * 0.5, 0, angle + s * 0.62));
  }).flat();
  const tip = curve.getPoint(1);
  leaves.push(at(leaf(0.34, 0.08), tip.x, tip.y, 0, 0, 0, 2.3));
  const berries = range(6, (i) => { const p = curve.getPoint(0.2 + i * 0.13); return new THREE.SphereGeometry(0.036, 12, 8).translate(p.x, p.y, 0.07); });
  const all = [['goldSatin', leaves], ['brass', [new THREE.TubeGeometry(curve, 70, 0.026, 8), ...berries]]];
  return side > 0 ? all : all.map(([m, list]) => [m, list.map((g) => g.rotateY(Math.PI))]);
});

const medal = (M, metal, key) => part(`cup-medal-${key}`, M, null, () => {
  const face = (pts) => at(turned(pts, 64), 0, 0, 0, Math.PI / 2);
  const strap = (s) => loft(range(7, (i) => {
    const t = i / 6;
    const x = s * lerp(0.03, 0.27, t);
    const y = lerp(0.4, 1.12, t);
    const z = s * 0.018;
    return [[x - 0.1, y - s * 0.034, z - 0.008], [x + 0.1, y + s * 0.034, z - 0.008], [x + 0.1, y + s * 0.034, z + 0.008], [x - 0.1, y - s * 0.034, z + 0.008]];
  }), 0.5);
  return [
    [metal, [face([[0, 0.028], [0.29, 0.028], [0.31, 0.05], [0.35, 0.05], [0.37, 0.03], [0.37, -0.03], [0.35, -0.05], [0.31, -0.05], [0.29, -0.028], [0, -0.028]]), at(star(0.2, 0.075), 0, 0, 0), at(new THREE.TorusGeometry(0.05, 0.014, 8, 24), 0, 0.405, 0)]],
    [metal, range(28, (k) => at(rbox(0.012, 0.034, 0.012, 0, 0.262, 0.034, 0, 0, 0, 0.003)).rotateZ((k / 28) * TAU))],
    ['ribbon', [strap(1), strap(-1)]],
  ];
});

export function trophyModel({ palette, lite }) {
  setGrain(0.46);
  const M = library({ lite });
  M.gold.color.set('#e0ac48');
  M.gold.roughness = 0.2;
  M.goldSatin = M.gold.clone();
  M.goldSatin.roughness = 0.38;
  M.silver = M.steel.clone();
  M.silver.color.set('#cfd4dc');
  M.silver.roughness = 0.2;
  M.lacquer = M.glass.clone();
  M.lacquer.color.set('#0b0e16');
  M.lacquer.roughness = 0.16;
  M.ribbon = new THREE.MeshStandardMaterial({ color: '#1f4fa8', roughness: 0.62 });
  M.starlight = new THREE.MeshStandardMaterial({ color: '#3a2606', emissive: '#ffb83d', emissiveIntensity: 1.5, roughness: 0.4, metalness: 0.4 });
  M.neon = new THREE.MeshStandardMaterial({ color: '#05080f', emissive: palette.glow.clone(), emissiveIntensity: 2.6 });
  M.engraved = new THREE.MeshStandardMaterial({
    metalness: 0.85, roughness: 0.34,
    map: paint('plaque', 800, 280, (g, w, h) => {
      g.fillStyle = '#d6a548'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#4d3510'; g.lineWidth = 5; g.strokeRect(22, 22, w - 44, h - 44);
      g.fillStyle = '#3a270a'; g.textAlign = 'center';
      g.font = '700 82px "JetBrains Mono Variable", monospace'; g.fillText('<PSB/>', w / 2, 132);
      g.font = '600 46px "JetBrains Mono Variable", monospace'; g.fillText('ACHIEVEMENTS', w / 2, 208);
    }),
  });

  const root = new THREE.Group();
  const cup = new THREE.Group();
  cup.position.y = FLOOR;
  cup.scale.setScalar(1.06);
  root.add(cup);
  const put = (object, x, y, z) => { object.position.set(x, y, z); cup.add(object); return object; };
  put(plinth(M), 0, 0, 0);
  const plate = put(plaque(M), 0, 0.5, 0.955);
  plate.rotation.x = -0.27;
  put(stem(M), 0, 0, 0);
  const BASE = 1.92;
  const staves = range(8, (k) => {
    const frame = new THREE.Group();
    frame.position.y = BASE;
    frame.rotation.y = ((k + 0.5) / 8) * TAU;
    const hinge = new THREE.Group();
    hinge.position.x = HUB;
    hinge.add(stave(M));
    frame.add(hinge);
    cup.add(frame);
    return hinge;
  });
  const lip = put(rim(M), 0, BASE + RIM - 0.02, 0);
  const handles = [0, Math.PI].map((a) => { const h = put(handle(M), 0, BASE, 0); h.rotation.y = a; return h; });
  const centre = put(heart(M), 0, BASE + 0.95, 0);
  const branches = [1, -1].map((s) => { const b = put(laurel(M, s), 0, 0, -0.62); return { b, s }; });
  const medals = [['silver', 'a', -1], ['gold', 'b', 1]].map(([metal, key, s]) => ({ m: put(medal(M, metal, key), 0, 0, 0), s }));
  const orbit = range(7, (k) => ({ s: put(smallStar(M), 0, 0, 0), k }));

  let open = 0;
  let shut = 0;
  return {
    root, M,
    /** e: the bowl opens. fold: laurel, handles and medals close in on the cup. */
    pose({ e = 0, fold = 0 }) {
      open = e;
      shut = smooth(0, 0.85, fold);
      staves.forEach((h, k) => { h.rotation.z = -smooth((k % 2) * 0.16, 0.8 + (k % 2) * 0.16, e) * 0.62; });
      lip.position.y = BASE + RIM - 0.02 + smooth(0, 0.9, e) * 0.62;
      handles.forEach((h, i) => {
        const away = smooth(0.1, 0.9, e) * 0.62 - shut * 0.45;
        h.position.x = (i ? -1 : 1) * away;
      });
      branches.forEach(({ b, s }) => { b.rotation.set(0, 0, s * shut * 0.42); b.position.x = -s * shut * 0.3; });
      centre.position.y = BASE + 0.95 + e * 0.35;
      centre.scale.setScalar(1 + e * 0.35);
      medals.forEach(({ m, s }) => { m.position.set(s * lerp(1.72, 1.2, shut), 0.42 + shut * 0.2, lerp(0.95, 0.9, shut)); m.rotation.set(-0.06, s * -0.2, 0); });
      orbit.forEach(({ s, k }) => { const a = (k / 7) * TAU; s.position.set(Math.cos(a) * 0.5, BASE + 0.8, Math.sin(a) * 0.5); });
    },
    tick(time, on, e) {
      centre.rotation.y = time * 0.9 * on;
      M.starlight.emissiveIntensity = 1.3 + open * 0.9 + Math.sin(time * 2.4) * 0.25;
      medals.forEach(({ m, s }) => { m.rotation.y += Math.sin(time * 1.1 + s) * 0.35 * on; m.position.y += Math.sin(time * 1.5 + s * 2) * 0.04 * on; });
      // Small stars rise out of the open cup and circle over it
      orbit.forEach(({ s, k }) => {
        const a = (k / 7) * TAU + time * 0.5;
        const up = smooth(k * 0.05, 0.6 + k * 0.05, e) * on;
        s.position.set(Math.cos(a) * lerp(0.5, 1.5, up), BASE + lerp(0.8, 2.15 + Math.sin(time * 1.3 + k) * 0.12, up), Math.sin(a) * lerp(0.5, 1.5, up));
        s.rotation.y = time * 1.4 + k;
      });
    },
    setPalette(p) { M.neon.emissive.copy(p.glow); },
  };
}
