import * as THREE from 'three';
import { seeded } from './geometry';

/**
 * Turns a model built from `part()` joints into a machine that can rebuild itself as
 * another one.
 *
 * All pieces of a model are drawn by one mesh per material. The vertex shader looks up
 * the piece's box and its joint, so moving a joint costs nothing on the CPU beyond a few
 * floats, and a transformation is only a number between 0 and 1. During one, each piece
 * unlocks, folds over in hinge steps and travels to the place of its partner in the
 * other model while its box takes on the partner's proportions. Halfway, where the two
 * boxes coincide, the partner takes over and locks itself in.
 */
const WIDTH = 1024;
const dataTexture = (data) => {
  const height = Math.max(1, Math.ceil(data.length / 4 / WIDTH));
  const full = new Float32Array(WIDTH * height * 4);
  full.set(data);
  const t = new THREE.DataTexture(full, WIDTH, height, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
};
const EMPTY = dataTexture(new Float32Array(4));

const VERTEX_HEAD = /* glsl */`
  attribute float aPiece;
  uniform highp sampler2D tPiece; uniform highp sampler2D tNode;
  uniform highp sampler2D tPiece2; uniform highp sampler2D tNode2; uniform highp sampler2D tLink;
  uniform float uMode; uniform float uT; uniform float uSide; uniform float uBurst; uniform float uSwirl;
  varying float vHeat; varying vec3 vBox;
  vec3 mPos; vec3 mNormal;
  vec4 look(highp sampler2D t, int i) { return texelFetch(t, ivec2(i & 1023, i >> 10), 0); }
  vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  vec3 spinAround(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1.0 - cos(a)); }
  void assemble() {
    int id = int(aPiece + 0.5);
    vec4 boxA = look(tPiece, id * 2); vec4 boxB = look(tPiece, id * 2 + 1);
    int node = int(boxA.w + 0.5);
    vec4 at1 = look(tNode, node * 2); vec4 q1 = look(tNode, node * 2 + 1);
    vHeat = 0.0; vBox = vec3(0.0);
    if (uMode < 0.5) {
      mPos = turn(q1, position * at1.w) + at1.xyz;
      mNormal = turn(q1, normal);
      return;
    }
    float seed = boxB.w;
    vec3 c1 = turn(q1, boxA.xyz * at1.w) + at1.xyz;
    vec3 h1 = max(boxB.xyz * at1.w, vec3(0.0008));
    vec3 c2; vec3 h2; vec4 q2; float delay; float twin;
    if (uMode > 1.5) {
      // Opening: pieces arrive from all around
      vec3 dir = normalize(vec3(sin(seed * 91.7), 0.35 + 0.5 * sin(seed * 37.1), cos(seed * 57.3)));
      c2 = c1 * 1.4 + dir * (5.0 + 6.0 * fract(seed * 7.31));
      h2 = h1; q2 = vec4(dir * 0.7, 0.7); q2 = normalize(q2); twin = 1.0;
      delay = clamp(length(c1.xz) / 4.2, 0.0, 1.0) * 0.75 + 0.25 * seed;
    } else {
      vec4 link = look(tLink, id);
      int other = int(link.x + 0.5);
      vec4 b1 = look(tPiece2, other * 2); vec4 b2 = look(tPiece2, other * 2 + 1);
      int node2 = int(b1.w + 0.5);
      vec4 at2 = look(tNode2, node2 * 2);
      q2 = look(tNode2, node2 * 2 + 1);
      c2 = turn(q2, b1.xyz * at2.w) + at2.xyz;
      h2 = max(b2.xyz * at2.w, vec3(0.0008));
      delay = link.y; twin = link.z; seed = link.w;
    }
    float k = clamp(uT * 1.95 - delay * 0.95, 0.0, 1.0);
    bool arriving = uSide > 0.5;
    bool gone = uMode < 1.5 && (arriving ? k < 0.5 : k >= 0.5);
    // Pieces without a partner of their own fold into, or out of, their neighbour
    float grow = 1.0;
    if (twin < 0.5) grow = arriving ? smoothstep(0.5, 0.74, k) : 1.0 - smoothstep(0.26, 0.5, k);
    if (uMode > 1.5) grow = smoothstep(0.0, 0.3, k);
    vec3 cf = arriving ? c2 : c1; vec3 ct = arriving ? c1 : c2;
    vec3 hf = arriving ? h2 : h1; vec3 ht = arriving ? h1 : h2;
    vec4 qf = arriving ? q2 : q1; vec4 qt = arriving ? q1 : q2;
    if (dot(qf, qt) < 0.0) qt = -qt;

    float size = max(max(hf.x, max(hf.y, hf.z)), max(ht.x, max(ht.y, ht.z)));
    float bump = sin(3.14159265 * k);
    float go = smoothstep(0.12, 0.88, k); go = go * go * (3.0 - 2.0 * go);
    vec3 half3 = mix(hf, ht, smoothstep(0.22, 0.78, k)) * grow;
    vec4 q = normalize(mix(qf, qt, smoothstep(0.15, 0.85, k)));
    vec3 c = mix(cf, ct, go);
    vec3 out3 = normalize(c * vec3(1.0, 0.7, 1.0) + vec3(sin(seed * 40.0), 0.6 * cos(seed * 71.0), sin(seed * 23.0)) * 0.9 + 1e-4);
    c += out3 * bump * bump * (0.25 + 1.1 * seed) * uBurst / (1.0 + size * 0.6);
    // Locking in: a short pull back, then home
    float seat = clamp((k - 0.8) / 0.2, 0.0, 1.0);
    c += out3 * 0.1 * sin(seat * 6.2831853) * (1.0 - seat);
    float sw = uSwirl * bump * bump * (0.35 + 0.65 * seed);
    c = vec3(c.x * cos(sw) + c.z * sin(sw), c.y, -c.x * sin(sw) + c.z * cos(sw));

    vec3 unit = (position - boxA.xyz) / max(boxB.xyz, vec3(0.0008 / at1.w));
    vec3 local = unit * half3;
    vec3 nrm = normalize(normal * h1 / max(half3, vec3(0.0004)));
    // Four hinge steps of a quarter turn for small pieces, a tilt out and back for large ones
    float s4 = k * 4.0; float f4 = fract(s4);
    float steps = k >= 1.0 ? 1.0 : (floor(s4) + smoothstep(0.15, 0.85, f4)) * 0.25;
    vec3 axis = seed < 0.34 ? vec3(1.0, 0.0, 0.0) : (seed < 0.67 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, 0.0, 1.0));
    float angle = size < 0.55 ? steps * 6.2831853 * (fract(seed * 13.0) > 0.5 ? 1.0 : -1.0) : bump * bump * 1.1 * (seed - 0.5) * 2.0;
    local = spinAround(local, axis, angle); nrm = spinAround(nrm, axis, angle);
    mPos = gone ? c : turn(q, local) + c;
    mNormal = turn(q, nrm);
    vBox = unit;
    vHeat = (bump * 0.26 + smoothstep(0.8, 0.95, k) * (1.0 - smoothstep(0.95, 1.0, k))) / (1.0 + size * 0.9);
  }`;
const FRAGMENT_HEAD = /* glsl */`
  varying float vHeat; varying vec3 vBox; uniform vec3 uGlow;`;
const FRAGMENT_HEAT = /* glsl */`
  #include <emissivemap_fragment>
  if (vHeat > 0.001) {
    vec3 e = abs(vBox);
    float second = e.x + e.y + e.z - max(e.x, max(e.y, e.z)) - min(e.x, min(e.y, e.z));
    totalEmissiveRadiance += uGlow * vHeat * (0.05 + 2.2 * smoothstep(0.9, 1.0, second));
  }`;

const patch = (material, U, key) => {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `${VERTEX_HEAD}\nvoid main() {\n assemble();`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = mNormal;')
      .replace('#include <begin_vertex>', 'vec3 transformed = mPos;');
    if (key === 'solid') {
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `${FRAGMENT_HEAD}\nvoid main() {`)
        .replace('#include <emissivemap_fragment>', FRAGMENT_HEAT);
    }
  };
  material.customProgramCacheKey = () => `assembly-${key}`;
  return material;
};

export function assemble(root, glow) {
  root.updateMatrixWorld(true);
  const joints = [];
  const byMaterial = new Map();
  const boxes = [];
  const rnd = seeded(77);
  root.traverse((o) => {
    if (!o.userData.solids) return;
    const node = joints.push(o) - 1;
    o.userData.solids.forEach(({ material, geometry, pieces }) => {
      if (!byMaterial.has(material)) byMaterial.set(material, []);
      byMaterial.get(material).push({ geometry, offset: boxes.length / 8 });
      pieces.forEach(([x0, y0, z0, x1, y1, z1]) => boxes.push(
        (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, node, (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2, rnd(),
      ));
    });
  });
  const count = boxes.length / 8;
  const nodeData = dataTexture(new Float32Array(joints.length * 8));
  const U = {
    tPiece: { value: dataTexture(new Float32Array(boxes)) }, tNode: { value: nodeData },
    tPiece2: { value: EMPTY }, tNode2: { value: EMPTY }, tLink: { value: EMPTY },
    uMode: { value: 0 }, uT: { value: 0 }, uSide: { value: 0 }, uBurst: { value: 1 }, uSwirl: { value: 0 },
    uGlow: { value: glow },
  };
  const depth = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), U, 'depth');
  const group = new THREE.Group();
  let vertices = 0;
  byMaterial.forEach((list, material) => {
    const verts = list.reduce((n, l) => n + l.geometry.attributes.position.count, 0);
    const indices = list.reduce((n, l) => n + l.geometry.index.count, 0);
    vertices += verts;
    const merged = new THREE.BufferGeometry();
    const position = new Float32Array(verts * 3);
    const normal = new Float32Array(verts * 3);
    const uv = new Float32Array(verts * 2);
    const piece = new Float32Array(verts);
    const index = new Uint32Array(indices);
    let v = 0;
    let i = 0;
    list.forEach(({ geometry: g, offset }) => {
      const a = g.attributes;
      position.set(a.position.array, v * 3);
      normal.set(a.normal.array, v * 3);
      uv.set(a.uv.array, v * 2);
      for (let k = 0; k < a.aPiece.count; k += 1) piece[v + k] = a.aPiece.array[k] + offset;
      for (let k = 0; k < g.index.count; k += 1) index[i + k] = g.index.array[k] + v;
      v += a.position.count;
      i += g.index.count;
    });
    merged.setAttribute('position', new THREE.BufferAttribute(position, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    merged.setAttribute('aPiece', new THREE.BufferAttribute(piece, 1));
    merged.setIndex(new THREE.BufferAttribute(index, 1));
    material.side = THREE.DoubleSide;
    patch(material, U, 'solid');
    const mesh = new THREE.Mesh(merged, material);
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.customDepthMaterial = depth;
    group.add(mesh);
  });

  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const v = new THREE.Vector3();
  const model = {
    group, count, vertices, U,
    /** Reads where every joint is now. */
    sync() {
      root.updateMatrixWorld(true);
      const d = nodeData.image.data;
      joints.forEach((o, i) => {
        o.matrixWorld.decompose(p, q, s);
        d.set([p.x, p.y, p.z, s.x, q.x, q.y, q.z, q.w], i * 8);
      });
      nodeData.needsUpdate = true;
    },
    /** World centre and size of each piece, for pairing. */
    survey() {
      model.sync();
      const d = nodeData.image.data;
      return Array.from({ length: count }, (_, i) => {
        const b = i * 8;
        const n = boxes[b + 3] * 8;
        v.set(boxes[b], boxes[b + 1], boxes[b + 2]).multiplyScalar(d[n + 3])
          .applyQuaternion(q.set(d[n + 4], d[n + 5], d[n + 6], d[n + 7]));
        return { i, x: v.x + d[n], y: v.y + d[n + 1], z: v.z + d[n + 2], size: Math.hypot(boxes[b + 4], boxes[b + 5], boxes[b + 6]) * d[n + 3] };
      });
    },
    rest() { U.uMode.value = 0; },
    arrive(t) { U.uMode.value = 2; U.uSide.value = 1; U.uT.value = t; },
  };
  return model;
}

const BUCKETS = 14;
/** Large pieces pair with large, and neighbours stay neighbours, so plates move as plates. */
const ordered = (list) => {
  const span = (k) => { const a = list.map((e) => e[k]); const lo = Math.min(...a); return [lo, Math.max(...a) - lo || 1]; };
  const [X, Y, Z] = ['x', 'y', 'z'].map(span);
  const morton = (e) => {
    const c = [[e.x, X], [e.z, Z], [e.y, Y]].map(([val, [lo, w]]) => Math.min(31, Math.floor(((val - lo) / w) * 32)));
    let m = 0;
    for (let b = 4; b >= 0; b -= 1) c.forEach((n) => { m = m * 2 + ((n >> b) & 1); });
    return m;
  };
  const bySize = [...list].sort((a, b) => b.size - a.size);
  const out = [];
  for (let b = 0; b < BUCKETS; b += 1) {
    const slice = bySize.slice(Math.round((b / BUCKETS) * bySize.length), Math.round(((b + 1) / BUCKETS) * bySize.length));
    slice.forEach((e) => { e.m = morton(e); });
    out.push(...slice.sort((a, c) => a.m - c.m));
  }
  return out;
};

/** Pairs every piece of `a` with one of `b`. `wave(piece)` (0..1) sets who goes first. */
export function link(a, b, wave) {
  const A = ordered(a.survey());
  const B = ordered(b.survey());
  const rnd = seeded(31);
  const order = A.map((e) => ({ wave: wave(e), seed: rnd() }));
  const lo = Math.min(...order.map((o) => o.wave));
  const width = Math.max(...order.map((o) => o.wave)) - lo || 1;
  order.forEach((o) => { o.delay = ((o.wave - lo) / width) * 0.82 + o.seed * 0.18; });
  const forth = new Float32Array(a.count * 4);
  const back = new Float32Array(b.count * 4);
  const partner = (i, from, to) => Math.min(to - 1, Math.floor(((i + 0.5) * to) / from));
  A.forEach((e, i) => {
    const j = partner(i, A.length, B.length);
    forth.set([B[j].i, order[i].delay, partner(j, B.length, A.length) === i ? 1 : 0, order[i].seed], e.i * 4);
  });
  B.forEach((e, j) => {
    const i = partner(j, B.length, A.length);
    back.set([A[i].i, order[i].delay, partner(i, A.length, B.length) === j ? 1 : 0, order[i].seed], e.i * 4);
  });
  const tForth = dataTexture(forth);
  const tBack = dataTexture(back);
  return (t, { burst = 1, swirl = 0 } = {}) => {
    [[a, b, tForth, 0], [b, a, tBack, 1]].forEach(([self, other, table, side]) => {
      const u = self.U;
      u.uMode.value = 1; u.uSide.value = side; u.uT.value = t;
      u.tPiece2.value = other.U.tPiece.value; u.tNode2.value = other.U.tNode.value; u.tLink.value = table;
      u.uBurst.value = burst; u.uSwirl.value = swirl;
    });
  };
}
