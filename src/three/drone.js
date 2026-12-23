import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, cyl, at, trussPlate, framePlate, propeller, part, lerp, smooth, clamp01 } from './geometry';

/**
 * Piyush's own quadcopter, rebuilt from the CAD renders in /public
 * (quadcopter-isometric.png, quadcopter-front.png) as live geometry. Every part
 * knows where it goes in the exploded view.
 */
const FLOOR = -2.02;
const ARM_ANGLES = [0, 1, 2, 3].map((i) => Math.PI / 4 + (i * Math.PI) / 2);

const FLOOR_VERTEX = `
  varying vec2 vP;
  void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// The CAD ground plane: fine and coarse grid, an ink ripple on click, light under the cursor.
const FLOOR_FRAGMENT = `
  varying vec2 vP;
  uniform vec3 uLine; uniform vec3 uSignal; uniform vec2 uCursor; uniform vec3 uRipple;
  uniform float uReveal; uniform float uFade;
  float grid(vec2 p, float s) {
    vec2 g = abs(fract(p / s - 0.5) - 0.5) / fwidth(p / s);
    return 1.0 - min(min(g.x, g.y), 1.0);
  }
  void main() {
    float d = length(vP);
    float fine = grid(vP, 0.5) * 0.16 + grid(vP, 2.5) * 0.34;
    float vis = (1.0 - smoothstep(uFade * 0.25, uFade, d)) * smoothstep(d - 1.0, d + 0.2, uReveal);
    float cursor = exp(-dot(vP - uCursor, vP - uCursor) * 0.35);
    float ring = length(vP - uRipple.xy) - uRipple.z * 7.0;
    float wave = exp(-ring * ring * 6.0) * (1.0 - uRipple.z);
    vec3 col = mix(uLine, uSignal, clamp(wave * 1.4, 0.0, 1.0));
    float a = fine * vis * (1.0 + cursor * 1.8 + wave * 5.0) + wave * vis * 0.12;
    gl_FragColor = vec4(col, a);
  }`;

export function buildDrone({ palette, clip }) {
  const planes = clip ? [clip] : [];
  const std = (color, metalness, roughness, extra) => new THREE.MeshStandardMaterial({
    color, metalness, roughness, clippingPlanes: planes, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...extra,
  });
  const M = {
    carbon: std('#273349', 0.55, 0.42),
    dark: std('#121a29', 0.5, 0.55),
    canopy: std('#e02a1c', 0.0, 0.55, { flatShading: true, envMapIntensity: 0.6 }),
    brass: std('#d3a24c', 0.9, 0.3),
    alloy: std('#c3cede', 0.85, 0.28),
    pod: std('#7f8da3', 0.7, 0.35),
    board: std('#17407a', 0.3, 0.5),
    blade: std('#8794a8', 0.5, 0.38, { side: THREE.DoubleSide }),
    lens: std('#06101f', 0.2, 0.06, { emissive: palette.glow, emissiveIntensity: 0.55 }),
  };
  const line = new THREE.LineBasicMaterial({ color: palette.line, transparent: true, opacity: 0.5 });
  const lineHot = new THREE.LineBasicMaterial({ color: '#ffc4bb', transparent: true, opacity: 0.55 });

  const root = new THREE.Group();
  const moving = [];
  const plan = [];
  const props = [];

  const add = (object, home, blast, order, rotY = 0) => {
    object.position.copy(home);
    object.rotation.y = rotY;
    root.add(object);
    moving.push({ object, home: home.clone(), blast, order });
    if (object.userData.lines) plan.push(object);
    return object;
  };
  const v = (x, y, z) => new THREE.Vector3(x, y, z);

  // ── Frame plates ──
  const standoffs = [];
  ARM_ANGLES.forEach((a) => [-0.2, 0.2].forEach((w) => {
    standoffs.push(cyl(0.022, 0.022, 0.4, 8, Math.cos(a) * 0.66 - Math.sin(a) * w, -0.2, Math.sin(a) * 0.66 + Math.cos(a) * w));
  }));
  add(part([[M.carbon, [framePlate()]], [M.brass, standoffs, false]], line), v(0, 0.22, 0), v(0, 0.75, 0), 0.35);
  add(part([[M.carbon, [framePlate()]]], line), v(0, -0.25, 0), v(0, -0.45, 0), 0.0);

  // ── Flight controller, ESC heatsink ──
  const chips = [];
  for (let i = 0; i < 9; i += 1) chips.push(box(0.09 + (i % 3) * 0.03, 0.03, 0.08, -0.24 + (i % 3) * 0.24, 0.035, -0.2 + Math.floor(i / 3) * 0.2));
  const headers = [];
  for (let i = 0; i < 10; i += 1) headers.push(box(0.022, 0.07, 0.022, -0.3 + i * 0.066, 0.05, 0.33));
  add(part([
    [M.board, [box(0.8, 0.025, 0.74)]],
    [M.dark, chips], [M.brass, headers, false],
    [M.canopy, [box(0.1, 0.05, 0.07, 0.3, 0.04, -0.3), box(0.1, 0.05, 0.07, 0.14, 0.04, -0.3)]],
  ], line), v(0, -0.17, 0), v(0, -0.1, 0), 0.08);
  const fins = [];
  for (let i = 0; i < 11; i += 1) fins.push(box(0.6, 0.15, 0.016, 0, 0.08, -0.22 + i * 0.044));
  add(part([[M.brass, [box(0.64, 0.03, 0.5), ...fins]]], line), v(0, -0.06, 0), v(0, 0.22, 0), 0.16);

  // ── Battery pods, front and back ──
  [1, -1].forEach((s) => {
    const ribs = [];
    for (let i = 0; i < 8; i += 1) ribs.push(box(0.03, 0.02, 0.13, -0.28 + i * 0.08, 0.165, 0));
    add(part([
      [M.pod, [at(new THREE.CapsuleGeometry(0.165, 0.66, 6, 18), 0, 0, 0, 0, 0, Math.PI / 2)], false],
      [M.dark, [
        at(new THREE.TorusGeometry(0.17, 0.02, 6, 24), 0.33, 0, 0, 0, Math.PI / 2),
        at(new THREE.TorusGeometry(0.17, 0.02, 6, 24), -0.33, 0, 0, 0, Math.PI / 2),
        ...ribs, box(0.84, 0.045, 0.2, 0, -0.17, 0),
      ]],
    ], line, 40), v(0, -0.02, s * 0.66), v(0, 0.04, s * 0.85), 0.2);
  });

  // ── GPS on its tray, under the canopy ──
  add(part([
    [M.dark, [box(0.56, 0.06, 0.4), box(0.05, 0.1, 0.4, 0.26, 0.05, 0), box(0.05, 0.1, 0.4, -0.26, 0.05, 0)]],
    [M.canopy, [box(0.3, 0.18, 0.28, 0, 0.13, 0), cyl(0.12, 0.17, 0.05, 4, 0, 0.24, 0, 0, Math.PI / 4)]],
  ], line), v(0, 0.3, 0), v(0, 1.2, 0), 0.5);

  // ── Faceted canopy ──
  const shell = new THREE.CylinderGeometry(0.44, 1.02, 0.34, 8, 1, true);
  const skirt = new THREE.CylinderGeometry(1.02, 0.98, 0.17, 8, 1, true);
  const turn = Math.PI / 8;
  const vents = [];
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    vents.push(box(0.12, 0.022, 0.026, Math.cos(a) * 0.25, 0.625, Math.sin(a) * 0.25, 0, -a, 0));
  }
  const canopy = new THREE.Group();
  canopy.add(
    part([[M.canopy, [at(shell, 0, 0.36, 0, 0, turn), at(skirt, 0, 0.105, 0, 0, turn), cyl(0.44, 0.44, 0.012, 8, 0, 0.53, 0, 0, turn)]]], lineHot, 8),
    part([[M.dark, [cyl(0.38, 0.42, 0.07, 32, 0, 0.565, 0), cyl(0.13, 0.13, 0.05, 20, 0, 0.62, 0), ...vents]],
      [M.alloy, [cyl(0.008, 0.012, 0.6, 6, 0.0, 0.9, 0), cyl(0.02, 0.02, 0.05, 8, 0, 1.2, 0)], false]], line),
  );
  canopy.userData.lines = canopy.children[0].userData.lines;
  add(canopy, v(0, 0.26, 0), v(0, 2.05, 0), 0.75);

  // ── Gimbal camera ──
  add(part([
    [M.dark, [box(0.44, 0.03, 0.34, 0, 0.3, 0), cyl(0.1, 0.12, 0.13, 20, 0, 0.22, 0), box(0.62, 0.05, 0.12, 0, 0.14, 0), box(0.05, 0.34, 0.13, 0.3, -0.02, 0), box(0.05, 0.34, 0.13, -0.3, -0.02, 0)]],
    [M.pod, [cyl(0.13, 0.13, 0.13, 24, 0.39, -0.08, 0, 0, 0, Math.PI / 2), cyl(0.13, 0.13, 0.13, 24, -0.39, -0.08, 0, 0, 0, Math.PI / 2), box(0.44, 0.3, 0.3, 0, -0.08, 0)]],
    [M.dark, [cyl(0.125, 0.14, 0.12, 28, 0, -0.08, 0.2, Math.PI / 2)]],
    [M.lens, [cyl(0.095, 0.095, 0.02, 28, 0, -0.08, 0.265, Math.PI / 2)]],
  ], line), v(0, -0.57, 0.05), v(0, -0.9, 0.1), 0.06);

  // ── Arms, motors, propellers, legs ──
  const armTop = (x) => lerp(0.17, 0.13, (x - 0.95) / 1.65);
  const armBottom = (x) => lerp(-0.17, 0.03, ((x - 0.95) / 1.65) ** 0.7);
  const legTruss = (len, w0, w1, cells) => [0.075, -0.075].map((z) => at(trussPlate({
    x0: 0, x1: len, cells, rim: 0.026, depth: 0.022,
    top: (x) => lerp(w0, w1, x / len), bottom: (x) => -lerp(w0, w1, x / len),
  }), 0, 0, z));

  ARM_ANGLES.forEach((a, i) => {
    const out = v(Math.cos(a), 0, Math.sin(a));
    const rot = -a;
    const ties = [];
    for (let k = 0; k < 6; k += 1) {
      const x = 1.1 + k * 0.26;
      ties.push(box(0.03, 0.02, 0.2, x, armBottom(x) + 0.015, 0));
    }
    const screws = [0, 1, 2, 3].map((k) => cyl(0.022, 0.022, 0.03, 8, 2.72 + Math.cos(k * 1.571 + 0.78) * 0.17, 0.155, Math.sin(k * 1.571 + 0.78) * 0.17));
    const arm = part([
      [M.carbon, [
        ...[0.1, -0.1].map((z) => at(trussPlate({ x0: 0.95, x1: 2.6, top: armTop, bottom: armBottom, cells: 8 }), 0, 0, z)),
        ...ties,
        cyl(0.255, 0.255, 0.05, 28, 2.72, 0.12, 0), cyl(0.2, 0.23, 0.05, 28, 2.72, 0.07, 0),
      ]],
      [M.dark, [box(0.34, 0.4, 0.44, 0.93, 0, 0), box(0.12, 0.22, 0.46, 0.93, 0, 0), box(0.1, 0.1, 0.3, 1.14, 0.1, 0)]],
      [M.brass, [box(1.42, 0.02, 0.1, 1.82, 0.162, 0, 0, 0, -0.024), ...screws], false],
    ], line);
    add(arm, v(0, 0, 0), out.clone().multiplyScalar(0.62), 0.3, rot);

    const slots = [];
    for (let k = 0; k < 12; k += 1) {
      const b = (k / 12) * Math.PI * 2;
      slots.push(box(0.012, 0.09, 0.035, Math.cos(b) * 0.183, 0.17, Math.sin(b) * 0.183, 0, -b, 0));
    }
    const motorHome = out.clone().multiplyScalar(2.72).setY(0.15);
    add(part([
      [M.dark, [box(0.42, 0.025, 0.07, 0, 0.015, 0, 0, 0.78), box(0.42, 0.025, 0.07, 0, 0.015, 0, 0, -0.78), ...slots]],
      [M.alloy, [cyl(0.185, 0.185, 0.14, 32, 0, 0.17, 0), cyl(0.02, 0.02, 0.24, 10, 0, 0.36, 0)]],
      [M.brass, [cyl(0.15, 0.15, 0.06, 28, 0, 0.065, 0), cyl(0.09, 0.183, 0.045, 32, 0, 0.262, 0)]],
    ], line, 40), motorHome, out.clone().multiplyScalar(0.62).setY(0.55), 0.55, rot);

    const prop = part([[M.blade, [propeller()]]], line, 50);
    if (i % 2) prop.scale.z = -1;
    const spinner = new THREE.Group();
    const disc = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 1.2, 64).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: palette.line, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
    );
    spinner.add(prop, disc);
    add(spinner, motorHome.clone().setY(0.56), out.clone().multiplyScalar(0.62).setY(1.15), 0.9);
    props.push({ prop, disc, dir: i % 2 ? -1 : 1, phase: 0.5 + i * 1.3 });

    const kneeX = 0.62;
    const kneeY = -0.62;
    const a1 = Math.atan2(kneeY, kneeX);
    const a2 = Math.atan2(-1.1, 0.36);
    const place = (list, angle, x, y) => list.map((g) => at(g, x, y, 0, 0, 0, angle));
    add(part([
      [M.carbon, [
        ...place(legTruss(0.88, 0.13, 0.1, 4), a1, 0, 0),
        ...place(legTruss(1.14, 0.1, 0.045, 5), a2, kneeX, kneeY),
      ]],
      [M.dark, [box(0.3, 0.12, 0.26, -0.02, 0.02, 0), box(0.12, 0.2, 0.2, kneeX, kneeY, 0, 0, 0, a2 + 0.5), box(0.14, 0.05, 0.19, kneeX + 0.37, kneeY - 1.12, 0)]],
    ], line), out.clone().multiplyScalar(0.95).setY(-0.27), out.clone().multiplyScalar(0.5).setY(-0.5), 0.12, rot);
  });

  // ── The plan drawing on the floor: every outline, flattened, sorted from the centre outwards ──
  root.updateMatrixWorld(true);
  const flat = plan.map((o) => {
    const l = o.userData.lines;
    return l.geometry.clone().applyMatrix4(l.matrixWorld);
  });
  ARM_ANGLES.forEach((a) => {
    const ring = new THREE.EdgesGeometry(new THREE.CircleGeometry(1.2, 72).rotateX(-Math.PI / 2));
    flat.push(ring.translate(Math.cos(a) * 2.72, 0, Math.sin(a) * 2.72));
  });
  const src = mergeGeometries(flat).attributes.position.array;
  const segments = [];
  for (let i = 0; i < src.length; i += 6) {
    const s = [src[i], src[i + 2], src[i + 3], src[i + 5]];
    if (Math.hypot(s[0] - s[2], s[1] - s[3]) > 0.02) segments.push(s);
  }
  segments.sort((p, q) => Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1]));
  const drawing = new THREE.BufferGeometry();
  drawing.setAttribute('position', new THREE.Float32BufferAttribute(segments.flatMap(([x0, z0, x1, z1]) => [x0, 0, z0, x1, 0, z1]), 3));
  const planLines = new THREE.LineSegments(drawing, new THREE.LineBasicMaterial({ color: palette.glow, transparent: true, opacity: 0.34 }));
  planLines.position.y = FLOOR + 0.004;
  flat.forEach((g) => g.dispose());

  let spin = 0;
  return {
    root, planLines, planCount: segments.length * 2,
    /** e: 0 assembled, 1 exploded. Parts leave in order, outermost first. */
    explode(e) {
      moving.forEach(({ object, home, blast, order }) => {
        const start = (1 - order) * 0.35;
        const k = smooth(start, start + 0.65, e);
        object.position.copy(home).addScaledVector(blast, k);
      });
    },
    spin(speed, dt) {
      spin += speed * dt;
      props.forEach(({ prop, disc, dir, phase }) => {
        prop.rotation.y = dir * (spin + phase);
        disc.material.opacity = clamp01(speed / 26) * 0.09;
      });
    },
    setPalette(p) {
      line.color.copy(p.line);
      planLines.material.color.copy(p.glow);
      M.lens.emissive.copy(p.glow);
      props.forEach(({ disc }) => disc.material.color.copy(p.line));
    },
  };
}

function buildFloor(palette, fade) {
  const uniforms = {
    uLine: { value: palette.line.clone() },
    uSignal: { value: palette.signal.clone() },
    uCursor: { value: new THREE.Vector2(99, 99) },
    uRipple: { value: new THREE.Vector3(0, 0, 1) },
    uReveal: { value: 0 },
    uFade: { value: fade },
  };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({ uniforms, vertexShader: FLOOR_VERTEX, fragmentShader: FLOOR_FRAGMENT, transparent: true, depthWrite: false }),
  );
  mesh.position.y = FLOOR;
  return { mesh, uniforms };
}

function addLights(scene, palette) {
  const key = new THREE.DirectionalLight('#ffffff', 2.1);
  key.position.set(4, 7, 5);
  const rim = new THREE.DirectionalLight(palette.glow, 2.4);
  rim.position.set(-5, 0.6, -8);
  const fill = new THREE.DirectionalLight(palette.line, 0.6);
  fill.position.set(-4, -2.5, 6);
  scene.add(key, rim, fill);
  return (p) => { rim.color.copy(p.glow); fill.color.copy(p.line); };
}

const raycaster = new THREE.Raycaster();
const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -FLOOR);
const hit = new THREE.Vector3();
const floorPoint = (p, camera) => {
  raycaster.setFromCamera(new THREE.Vector2(p.x, p.y), camera);
  return raycaster.ray.intersectPlane(ground, hit);
};

/**
 * Hero: the plan drawing is inked on the floor, the parts rise out of it in exploded
 * view, then the machine closes up and its rotors start.
 */
export function heroView({ scene, camera, palette, reduced }) {
  const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), FLOOR);
  const drone = buildDrone({ palette, clip });
  const floor = buildFloor(palette, 13);
  const lights = addLights(scene, palette);
  const rig = new THREE.Group();
  rig.add(drone.root);
  scene.add(rig, drone.planLines, floor.mesh);

  let scroll = 0;
  let opened = false;
  let blast = 1;
  let ripple = 1;
  let distance = 13;
  const lean = { x: 0, z: 0, yaw: 0 };

  const view = {
    resize(w, h) {
      const narrow = w < 900;
      distance = narrow ? (w < 560 ? 24.5 : 17) : 14.8;
      camera.fov = 30;
      // Shift the picture, not the model: right of the text on desktop, above it on phones.
      if (narrow) camera.setViewOffset(w, h, 0, h * (w < 560 ? 0.255 : 0.2), w, h);
      else camera.setViewOffset(w, h, -w * 0.24, h * 0.045, w, h);
    },
    setScroll(v) { scroll = v; },
    press(p) {
      opened = !opened;
      const f = floorPoint(p, camera);
      floor.uniforms.uRipple.value.set(f ? f.x : 0, f ? f.z : 0, 0);
      ripple = reduced ? 1 : 0;
    },
    update(time, dt, pointer) {
      const t = reduced ? 99 : time;
      const closeUp = smooth(1.5, 3.1, t);
      const target = Math.max(1 - closeUp, opened ? 0.92 : 0, smooth(0.08, 0.75, scroll) * 0.95);
      blast = reduced || t < 3.1 ? target : lerp(blast, target, 1 - Math.exp(-dt * 5));
      drone.explode(blast);

      clip.constant = lerp(FLOOR, 5, smooth(0.55, 1.9, t));
      drone.planLines.geometry.setDrawRange(0, Math.floor(drone.planCount * smooth(0, 1.2, t) / 2) * 2);
      floor.uniforms.uReveal.value = lerp(0, 24, smooth(0, 1.8, t));

      const flying = smooth(2.9, 4.4, t) * (1 - smooth(0.05, 0.5, blast));
      drone.spin(flying * 24, dt);

      const k = 1 - Math.exp(-dt * 3.5);
      const px = pointer.inside ? pointer.x : 0;
      const py = pointer.inside ? pointer.y : 0;
      lean.x = lerp(lean.x, -py * 0.12, k);
      lean.z = lerp(lean.z, -px * 0.14, k);
      lean.yaw = lerp(lean.yaw, px * 0.3, k);
      rig.rotation.set(lean.x * flying, lean.yaw * closeUp, lean.z * flying);
      rig.position.y = flying * (0.3 + Math.sin(t * 1.3) * 0.05);

      if (pointer.inside && floorPoint(pointer, camera)) floor.uniforms.uCursor.value.set(hit.x, hit.z);
      ripple = Math.min(1, ripple + dt * 0.75);
      floor.uniforms.uRipple.value.z = ripple;

      // Starts over the drawing board, settles to a three-quarter view.
      const swing = smooth(0.4, 3, t);
      const height = lerp(1.35, 0.38, swing);
      const around = lerp(0.1, 0.5, swing);
      const r = distance + blast * 1.6;
      camera.position.set(Math.sin(around) * Math.cos(height) * r, Math.sin(height) * r, Math.cos(around) * Math.cos(height) * r);
      camera.lookAt(0, lerp(-0.9, -0.25 + blast * 0.35, swing), 0);
    },
    setPalette(p) {
      drone.setPalette(p); lights(p);
      floor.uniforms.uLine.value.copy(p.line);
    },
  };
  return view;
}

/** Contact: the same machine comes in and lands on its pad. */
export function landingView({ scene, camera, palette, reduced }) {
  const drone = buildDrone({ palette });
  const floor = buildFloor(palette, 7);
  const lights = addLights(scene, palette);
  const padInk = new THREE.MeshBasicMaterial({ color: palette.line, transparent: true, opacity: 0.55, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.55, 2.63, 8, 1, Math.PI / 8).rotateX(-Math.PI / 2), padInk);
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(3.05, 3.08, 8, 1, Math.PI / 8).rotateX(-Math.PI / 2), padInk);
  const beacons = new THREE.Group();
  const beaconInk = new THREE.MeshBasicMaterial({ color: palette.signal });
  for (let i = 0; i < 8; i += 1) {
    const a = Math.PI / 8 + (i * Math.PI) / 4;
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.05, 10), beaconInk);
    b.position.set(Math.cos(a) * 2.84, 0.03, Math.sin(a) * 2.84);
    beacons.add(b);
  }
  [ring, ring2, beacons].forEach((o) => { o.position.y += FLOOR + 0.01; });
  drone.planLines.material.opacity = 0.14;
  const rig = new THREE.Group();
  rig.add(drone.root);
  scene.add(rig, floor.mesh, ring, ring2, beacons, drone.planLines);
  drone.explode(0);
  floor.uniforms.uReveal.value = 24;
  let ripple = 1;
  let start = null;

  return {
    resize(w, h) {
      camera.fov = 30;
      camera.position.set(4.6, 4.4, w / h < 1.15 ? 14.5 : 11.5);
      camera.lookAt(0, -0.75, 0);
    },
    begin() { if (start === null) start = 0; },
    press(p) {
      const f = floorPoint(p, camera);
      if (f) { floor.uniforms.uRipple.value.set(f.x, f.z, 0); ripple = reduced ? 1 : 0; }
      if (start !== null && start > 6) start = 0;
    },
    update(time, dt, pointer) {
      if (start !== null) start += dt;
      const t = reduced ? 99 : start ?? 0;
      const down = 1 - (1 - clamp01(t / 3.4)) ** 3;
      const air = 1 - down;
      rig.position.set(Math.sin(t * 1.1) * 0.25 * air, air * 2.6, 0);
      rig.rotation.set(Math.sin(t * 1.7) * 0.07 * air, 0.25 + air * 0.9, Math.cos(t * 1.3) * 0.07 * air);
      drone.spin(24 * (1 - smooth(3, 5.4, t)), dt);
      beaconInk.color.copy(palette.signal).multiplyScalar(reduced ? 1 : 0.45 + 0.55 * (Math.sin(time * 3) * 0.5 + 0.5));
      if (pointer.inside && floorPoint(pointer, camera)) floor.uniforms.uCursor.value.set(hit.x, hit.z);
      ripple = Math.min(1, ripple + dt * 0.75);
      floor.uniforms.uRipple.value.z = ripple;
    },
    setPalette(p) {
      drone.setPalette(p); lights(p);
      floor.uniforms.uLine.value.copy(p.line);
      padInk.color.copy(p.line);
    },
  };
}
