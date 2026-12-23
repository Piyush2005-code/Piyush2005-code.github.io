import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const V = (x, y) => new THREE.Vector2(x, y);

export const lerp = THREE.MathUtils.lerp;
export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function at(geometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  geometry.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1),
  ));
  return geometry;
}

export const box = (w, h, d, ...p) => at(new THREE.BoxGeometry(w, h, d), ...p);
export const cyl = (r1, r2, h, seg, ...p) => at(new THREE.CylinderGeometry(r1, r2, h, seg), ...p);

/** Extruded side plate with triangular lightening cut-outs, like the arms in the CAD model. */
export function trussPlate({ x0, x1, top, bottom, cells, rim = 0.035, depth = 0.03 }) {
  const shape = new THREE.Shape([
    V(x0, bottom(x0)), V(x1, bottom(x1)), V(x1, top(x1)), V(x0, top(x0)),
  ]);
  const step = (x1 - x0 - rim) / cells;
  for (let i = 0; i < cells; i += 1) {
    const a = x0 + rim + i * step;
    const b = a + step - rim;
    const lo = (x) => bottom(x) + rim;
    const hi = (x) => top(x) - rim;
    const s = rim * 0.75;
    const flip = i % 2 === 0;
    const upper = flip
      ? [V(a, hi(a)), V(b - s, hi(b - s)), V(a, lo(a) + s)]
      : [V(a + s, hi(a + s)), V(b, hi(b)), V(b, lo(b) + s)];
    const lower = flip
      ? [V(a + s, lo(a + s)), V(b, lo(b)), V(b, hi(b) - s)]
      : [V(a, lo(a)), V(b - s, lo(b - s)), V(a, hi(a) - s)];
    shape.holes.push(new THREE.Path(upper), new THREE.Path(lower));
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  return at(g, 0, 0, -depth / 2);
}

/** The X-shaped frame plate. Its clipped corners are the corner used on cards and buttons. */
export function framePlate(thickness = 0.045) {
  const pts = [];
  for (let i = 0; i < 4; i += 1) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const dir = V(Math.cos(a), Math.sin(a));
    const side = V(-dir.y, dir.x);
    const p = (r, w) => V(dir.x * r + side.x * w, dir.y * r + side.y * w);
    pts.push(p(0.74, -0.34), p(1.2, -0.3), p(1.28, -0.2), p(1.28, 0.2), p(1.2, 0.3), p(0.74, 0.34));
  }
  const shape = new THREE.Shape(pts);
  for (let i = 0; i < 4; i += 1) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    [[1.12, 0.17], [1.12, -0.17], [0.86, 0.2], [0.86, -0.2]].forEach(([r, w]) => {
      const hole = new THREE.Path();
      hole.absarc(Math.cos(a) * r - Math.sin(a) * w, Math.sin(a) * r + Math.cos(a) * w, 0.03, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    });
  }
  [-0.24, 0, 0.24].forEach((y) => {
    shape.holes.push(new THREE.Path([V(-0.34, y - 0.075), V(-0.34, y + 0.075), V(0.34, y + 0.075), V(0.34, y - 0.075)]));
  });
  const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 6 });
  return at(g, 0, 0, 0, -Math.PI / 2);
}

/** Two-blade propeller, lofted from a cambered section with real washout (more twist at the hub). */
export function propeller(radius = 1.2) {
  const stations = 22;
  const around = 12;
  const pos = [];
  const idx = [];
  for (let i = 0; i <= stations; i += 1) {
    const t = i / stations;
    const r = lerp(0.07, radius, t);
    const chord = (0.09 + 0.2 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.12)) ** 0.8) * (t > 0.92 ? Math.sqrt(1 - ((t - 0.92) / 0.085) ** 2) : 1);
    const twist = lerp(0.62, 0.16, Math.sqrt(t));
    const thick = lerp(0.028, 0.008, t);
    const sweep = -0.05 * Math.sin(t * Math.PI);
    for (let j = 0; j < around; j += 1) {
      const a = (j / around) * Math.PI * 2;
      const c = Math.cos(a) * 0.5 * chord;
      const y = Math.sin(a) * thick + 0.05 * chord * (1 - (2 * c / chord) ** 2);
      pos.push(r, y * Math.cos(twist) - c * Math.sin(twist) + t * 0.05, c * Math.cos(twist) + y * Math.sin(twist) + sweep);
      if (i < stations) {
        const a0 = i * around + j;
        const a1 = i * around + ((j + 1) % around);
        idx.push(a0, a0 + around, a1, a1, a0 + around, a1 + around);
      }
    }
  }
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  blade.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  blade.setIndex(idx);
  blade.computeVertexNormals();
  const other = blade.clone().rotateY(Math.PI);
  return merge([blade, other, cyl(0.075, 0.085, 0.09, 16, 0, 0.01, 0), cyl(0.03, 0.05, 0.07, 12, 0, 0.09, 0)]);
}

export function merge(list) {
  return mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
}

/**
 * Builds one rigid part: geometries are merged per material (few draw calls), and
 * hard edges are drawn as CAD outlines on top.
 */
export function part(layers, lineMaterial, angle = 28) {
  const group = new THREE.Group();
  const edges = [];
  layers.forEach(([material, list, outline = true]) => {
    const g = merge(list);
    group.add(new THREE.Mesh(g, material));
    if (outline) edges.push(...list.map((x) => new THREE.EdgesGeometry(x, angle)));
  });
  if (edges.length) {
    const lines = new THREE.LineSegments(mergeGeometries(edges), lineMaterial);
    group.add(lines);
    group.userData.lines = lines;
  }
  return group;
}
