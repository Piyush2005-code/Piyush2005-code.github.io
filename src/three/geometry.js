import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const V2 = (x, y) => new THREE.Vector2(x, y);
export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const TAU = Math.PI * 2;
export const lerp = THREE.MathUtils.lerp;
export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
/** Repeatable pseudo-random numbers, so a board looks the same on every visit. */
export const seeded = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

export function at(geometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Matrix4().compose(
    V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(1, 1, 1),
  );
  geometry.applyMatrix4(m);
  geometry.userData.wire?.applyMatrix4(m);
  return geometry;
}

/** Box with a softened edge. The highlight along that edge is what makes it look machined. */
export const rbox = (w, h, d, x, y, z, rx, ry, rz, r = 0.012) => {
  const g = new RoundedBoxGeometry(w, h, d, Math.max(w, h, d) < 0.13 ? 1 : 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
  g.userData.wire = new THREE.BoxGeometry(w, h, d);
  return at(g, x, y, z, rx, ry, rz);
};
export const box = (w, h, d, ...p) => at(new THREE.BoxGeometry(w, h, d), ...p);
export const cyl = (r1, r2, h, seg, ...p) => at(new THREE.CylinderGeometry(r1, r2, h, seg), ...p);

/** Turned part from a list of [radius, height] points, with crisp creases. */
export const turned = (points, seg = 40, ...p) => at(
  toCreasedNormals(new THREE.LatheGeometry(points.map(([r, y]) => V2(Math.max(r, 0.0001), y)), seg), 0.5), ...p);

/** Extrudes a shape lying flat (y up), with a small bevel. */
export function slab(shape, thickness, bevel = 0.006, curveSegments = 10) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: thickness - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments,
  });
  return at(g, 0, bevel, 0, -Math.PI / 2);
}

export function stadium(halfLength, r) {
  const s = new THREE.Shape();
  s.absarc(halfLength, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.absarc(-halfLength, 0, r, Math.PI / 2, Math.PI * 1.5, false);
  s.closePath();
  return s;
}
export function hole(x, y, r) {
  const p = new THREE.Path();
  p.absarc(x, y, r, 0, TAU, true);
  return p;
}
export const slot = (x, y, halfLength, r, angle = 0) => {
  const pts = stadium(halfLength, r).getPoints(5).map((p) => p.rotateAround(V2(0, 0), angle).add(V2(x, y)));
  return new THREE.Path(pts.reverse());
};

export const tube = (points, r, seg = 24, radial = 8) => new THREE.TubeGeometry(
  new THREE.CatmullRomCurve3(points.map((p) => V3(...p))), seg, r, radial);

/** Socket-head cap screw: [head, dark hex socket]. */
export const screw = (r, x, y, z) => ({
  steel: turned([[0, r * 1.1], [r * 0.52, r * 1.1], [r * 0.9, r * 1.1], [r, r * 0.95], [r, 0]], 18, x, y, z),
  dark: cyl(r * 0.52, r * 0.52, r * 0.16, 6, x, y + r * 1.06, z),
});
export const screws = (r, list) => {
  const all = list.map(([x, y, z]) => screw(r, x, y, z));
  return { steel: all.map((s) => s.steel), dark: all.map((s) => s.dark) };
};

/** Extruded side plate with triangular lightening cut-outs. `bottom` and `top` are curves. */
export function trussPlate({ x0, x1, top, bottom, cells, rim = 0.035, depth = 0.03 }) {
  const n = 14;
  const xs = range(n + 1, (i) => lerp(x0, x1, i / n));
  const shape = new THREE.Shape([...xs.map((x) => V2(x, bottom(x))), ...xs.reverse().map((x) => V2(x, top(x)))]);
  const step = (x1 - x0 - rim) / cells;
  for (let i = 0; i < cells; i += 1) {
    const a = x0 + rim + i * step;
    const b = a + step - rim;
    const lo = (x) => bottom(x) + rim;
    const hi = (x) => top(x) - rim;
    const s = rim * 0.85;
    const flip = i % 2 === 0;
    const upper = flip
      ? [V2(a, hi(a)), V2(b - s, hi(b - s)), V2(a, lo(a) + s)]
      : [V2(a + s, hi(a + s)), V2(b, hi(b)), V2(b, lo(b) + s)];
    const lower = flip
      ? [V2(a + s, lo(a + s)), V2(b, lo(b)), V2(b, hi(b) - s)]
      : [V2(a, lo(a)), V2(b - s, lo(b - s)), V2(a, hi(a) - s)];
    shape.holes.push(new THREE.Path(upper), new THREE.Path(lower));
  }
  const b = 0.004;
  const g = new THREE.ExtrudeGeometry(shape, { depth: depth - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 1 });
  return at(g, 0, 0, -depth / 2 + b);
}

/**
 * Skins a surface through a list of closed sections (arrays of [x, y, z], same length).
 * Ends are capped.
 */
export function loft(sections, crease = 0.7) {
  const n = sections[0].length;
  const pos = sections.flat(2);
  const idx = [];
  for (let i = 0; i < sections.length - 1; i += 1) {
    for (let j = 0; j < n; j += 1) {
      const a = i * n + j;
      const b = i * n + ((j + 1) % n);
      idx.push(a, a + n, b, b, a + n, b + n);
    }
  }
  [0, sections.length - 1].forEach((s) => {
    const c = pos.length / 3;
    pos.push(...sections[s].reduce((m, p) => [m[0] + p[0] / n, m[1] + p[1] / n, m[2] + p[2] / n], [0, 0, 0]));
    for (let j = 0; j < n; j += 1) {
      const a = s * n + j;
      const b = s * n + ((j + 1) % n);
      idx.push(...(s ? [a, c, b] : [b, c, a]));
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return toCreasedNormals(g, crease);
}

/** NACA-style section as [chordwise 0..1, height] pairs, blunt at the nose, thin at the tail. */
export function airfoil(thickness = 0.12, camber = 0.04, n = 14) {
  const half = (sign) => range(n, (i) => {
    const x = (1 - Math.cos((i / (n - 1)) * Math.PI)) / 2;
    const t = 5 * thickness * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4);
    const c = camber * 4 * x * (1 - x);
    return [x, c + sign * (t + 0.0015)];
  });
  return [...half(1), ...half(-1).reverse().slice(1, -1)];
}

/** Propeller blades around y: any count, with washout, sweep and a rounded tip. */
export function blades({ count, radius, root, chord, pitch = [0.62, 0.17], sweep = 0.05, stations = 22, thickness = 0.13 }) {
  const foil = airfoil(thickness, 0.05, 8);
  const sections = range(stations + 1, (i) => {
    const t = i / stations;
    const r = lerp(root, radius, t);
    const tip = t > 0.88 ? Math.sqrt(Math.max(0.02, 1 - ((t - 0.88) / 0.121) ** 2)) : 1;
    const c = chord * (0.45 + 0.75 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.12)) ** 0.9) * tip;
    const a = lerp(pitch[0], pitch[1], Math.sqrt(t));
    const thin = lerp(1.7, 0.7, t);
    return foil.map(([x, y]) => {
      const cx = (0.35 - x) * c;
      const cy = y * c * thin;
      return [r, cy * Math.cos(a) + cx * Math.sin(a) + t * t * 0.03 * radius, -cx * Math.cos(a) + cy * Math.sin(a) + sweep * radius * Math.sin(t * Math.PI) - sweep * radius * t];
    });
  });
  const one = loft(sections, 1.1);
  return range(count, (i) => one.clone().rotateY((i / count) * TAU));
}

/** Mirrors a solid across z, keeping its faces pointing outwards. */
export function mirrorZ(g) {
  const out = g.index ? g.toNonIndexed() : g.clone();
  out.scale(1, 1, -1);
  Object.values(out.attributes).forEach(({ array, itemSize: w }) => {
    for (let t = 0; t < array.length; t += w * 3) {
      for (let k = 0; k < w; k += 1) { const a = array[t + w + k]; array[t + w + k] = array[t + 2 * w + k]; array[t + 2 * w + k] = a; }
    }
  });
  return out;
}

export const merge = (list) => mergeGeometries(list.map((g) => {
  const out = g.index ? g.toNonIndexed() : g.clone();
  Object.keys(out.attributes).forEach((k) => { if (!['position', 'normal', 'uv', 'aPiece'].includes(k)) out.deleteAttribute(k); });
  return out;
}));

/* ── Pieces ────────────────────────────────────────────────────────────────
 * Every solid that goes into a part (a screw, a fin, a blade) stays a separate piece,
 * so the models can come apart and rebuild themselves as one another. Large solids are
 * cut into chunks about `grain` units across.
 */
let grain = 0.8;
export const setGrain = (g) => { grain = g; };

/** Tags every triangle of `g` with a piece number and records each piece's box. */
function cut(g, pieces) {
  const p = g.attributes.position.array;
  const tris = p.length / 9;
  g.computeBoundingBox();
  const { min, max } = g.boundingBox;
  const cells = [max.x - min.x, max.y - min.y, max.z - min.z].map((d) => Math.max(1, Math.round(d / grain)));
  const origin = [min.x, min.y, min.z];
  const size = [max.x - min.x, max.y - min.y, max.z - min.z].map((d, i) => (d || 1) / cells[i]);
  const local = new Map();
  const tag = new Float32Array(tris * 3);
  for (let t = 0; t < tris; t += 1) {
    const o = t * 9;
    let key = 0;
    for (let a = 0; a < 3; a += 1) {
      const c = (p[o + a] + p[o + 3 + a] + p[o + 6 + a]) / 3;
      key = key * 64 + Math.min(cells[a] - 1, Math.max(0, Math.floor((c - origin[a]) / size[a])));
    }
    let id = local.get(key);
    if (id === undefined) {
      id = pieces.length;
      local.set(key, id);
      pieces.push([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
    }
    const b = pieces[id];
    for (let v = 0; v < 9; v += 1) {
      const a = v % 3;
      if (p[o + v] < b[a]) b[a] = p[o + v];
      if (p[o + v] > b[a + 3]) b[a + 3] = p[o + v];
    }
    tag.fill(id, t * 3, t * 3 + 3);
  }
  g.setAttribute('aPiece', new THREE.BufferAttribute(tag, 1));
  return g;
}

/** Shares identical vertices again after cutting: roughly a quarter of the work per frame. */
function weld(g) {
  const { position, normal, uv, aPiece } = g.attributes;
  const n = position.count;
  const q = new Int32Array(n * 9);
  for (let i = 0; i < n; i += 1) {
    for (let k = 0; k < 3; k += 1) {
      q[i * 9 + k] = Math.round(position.array[i * 3 + k] * 20000);
      q[i * 9 + 3 + k] = Math.round(normal.array[i * 3 + k] * 200);
    }
    q[i * 9 + 6] = Math.round(uv.array[i * 2] * 2000);
    q[i * 9 + 7] = Math.round(uv.array[i * 2 + 1] * 2000);
    q[i * 9 + 8] = aPiece.array[i];
  }
  let bits = 4;
  while (1 << bits < n * 2) bits += 1;
  const mask = (1 << bits) - 1;
  const table = new Int32Array(1 << bits).fill(-1);
  const index = new Uint32Array(n);
  const keep = new Uint32Array(n);
  let count = 0;
  for (let i = 0; i < n; i += 1) {
    let h = 7;
    for (let k = 0; k < 9; k += 1) h = Math.imul(h ^ q[i * 9 + k], 0x5bd1e995) ^ (h >>> 13);
    h &= mask;
    for (;;) {
      const s = table[h];
      if (s < 0) { table[h] = count; keep[count] = i; index[i] = count; count += 1; break; }
      const j = keep[s] * 9;
      let same = true;
      for (let k = 0; k < 9; k += 1) if (q[i * 9 + k] !== q[j + k]) { same = false; break; }
      if (same) { index[i] = s; break; }
      h = (h + 1) & mask;
    }
  }
  const out = new THREE.BufferGeometry();
  Object.entries({ position, normal, uv, aPiece }).forEach(([name, a]) => {
    const w = a.itemSize;
    const data = new Float32Array(count * w);
    for (let i = 0; i < count; i += 1) for (let k = 0; k < w; k += 1) data[i * w + k] = a.array[keep[i] * w + k];
    out.setAttribute(name, new THREE.BufferAttribute(data, w));
  });
  out.setIndex(new THREE.BufferAttribute(index, 1));
  return out;
}

const cache = new Map();
/**
 * One rigid part. `make()` lists [materialName, geometries, outline?] and runs once per
 * key, so copies (four arms, eight rotors) share the work. The group holds no meshes: it
 * is a joint, and assembly.js draws everything attached to it.
 */
export function part(key, materials, line, make) {
  if (!cache.has(key)) {
    const byMaterial = new Map();
    const edges = [];
    make().forEach(([name, list, outline]) => {
      byMaterial.set(name, [...(byMaterial.get(name) || []), ...list]);
      if (outline && line) edges.push(...list.map((g) => new THREE.EdgesGeometry(g.userData.wire || g, 32)));
    });
    cache.set(key, {
      solids: [...byMaterial].map(([name, list]) => {
        const pieces = [];
        const geometry = weld(merge(list.map((g) => {
          const flat = g.index ? g.toNonIndexed() : g.clone();
          return cut(flat, pieces);
        })));
        return { name, geometry, pieces };
      }),
      lines: edges.length ? mergeGeometries(edges) : null,
    });
  }
  const { solids, lines } = cache.get(key);
  const group = new THREE.Group();
  group.userData.solids = solids.map((s) => ({ ...s, material: materials[s.name] }));
  if (lines) group.userData.lines = lines;
  return group;
}
export const forgetParts = () => cache.clear();
