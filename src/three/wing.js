import * as THREE from 'three';
import { at, rbox, cyl, turned, tube, screws, loft, airfoil, blades, part, range, lerp, smooth, V3, TAU } from './geometry';
import { library } from './materials';
import { addLights } from './stage';

/**
 * The high-lift STOL wing from the Inter IIT project, rebuilt from wing-drawing.png,
 * wing-cad.png and Wing_Side_view.jpeg: slat, main element, three-stage slotted flaps
 * in three spans, two over-wing and four under-wing pods with eight-blade propellers,
 * flap fences and the swept winglet. One unit is one metre.
 *
 * x runs along the span, the air flows towards +z, y is up.
 */
const FOIL = airfoil(0.15, 0.055, 18);
const FLAP_FOIL = airfoil(0.17, 0.09, 12);

const rib = (x, { z = 0, y = 0, chord, tilt = 0, foil = FOIL, cut = 1 }) => foil.map(([u, v]) => {
  const c = Math.min(u, cut) * chord;
  const h = v * chord;
  return [x, y + h * Math.cos(tilt) - c * Math.sin(tilt), z + c * Math.cos(tilt) + h * Math.sin(tilt)];
});
const along = (x0, x1, n, spec) => loft(range(n + 1, (i) => rib(lerp(x0, x1, i / n), spec)), 0.6);

const CHORD = 0.62;
const SPANS = [[0.02, 1.03], [1.07, 1.92], [1.96, 2.76]];
const surfaceY = (u) => 0.055 * 4 * u * (1 - u) * CHORD + 0.075 * CHORD * Math.sin(Math.PI * Math.sqrt(u)) ** 0.8;

const mainWing = (M) => part('wing-main', M, null, () => {
  const tip = range(15, (i) => {
    // Winglet: the section turns up through a smooth curve and tapers back
    const t = i / 14;
    const bend = smooth(0, 0.55, t) * 1.25;
    const x = 2.8 + Math.sin(Math.min(1, t * 1.15) * 1.25) * 0.24;
    const y = 0.44 * Math.pow(t, 1.7);
    const chord = lerp(CHORD * 0.98, 0.3, t);
    const z = 0.02 + t * 0.3;
    return FOIL.map(([u, v]) => [x - v * chord * Math.sin(bend), y + v * chord * Math.cos(bend), z + u * chord]);
  });
  const seams = [0.52, 1.05, 1.5, 1.94, 2.35, 2.78].map((x) => tube(range(9, (k) => { const u = 0.03 + k * 0.088; return [x, surfaceY(u) + 0.004, u * CHORD]; }), 0.0022, 16, 5));
  const spanSeams = [0.2, 0.56].map((u) => tube([[0.03, surfaceY(u) + 0.0035, u * CHORD], [1.4, surfaceY(u) + 0.0035, u * CHORD], [2.78, surfaceY(u) + 0.0035, u * CHORD]], 0.002, 20, 5));
  const rivets = [0.22, 0.54].flatMap((u) => range(56, (i) => cyl(0.0034, 0.0034, 0.003, 7, 0.06 + i * 0.049, surfaceY(u) + 0.0035, u * CHORD)));
  const fences = [1.05, 1.94].map((x) => tube([...range(7, (k) => { const u = 0.3 + k * 0.105; return [x, surfaceY(Math.min(u, 0.96)) + 0.008, u * CHORD]; }), [x, -0.02, 0.72], [x, -0.1, 0.86]], 0.014, 40, 8));
  const brackets = SPANS.flatMap(([a, b]) => [0.18, 0.82].map((t) => {
    const x = lerp(a, b, t);
    return tube([[x, -0.035, 0.3], [x, -0.07, 0.5], [x, -0.12, 0.68], [x, -0.25, 0.86]], 0.013, 20, 8);
  }));
  return [
    ['skin', [along(0, 2.8, 10, { chord: CHORD }), loft(tip, 0.6)]],
    ['dark', [...seams, ...spanSeams]], ['steel', rivets], ['nylon', fences], ['gunmetal', brackets],
    ['ledGreen', [rbox(0.008, 0.012, 0.03, 3.058, 0.41, 0.36, 0, 0, 0, 0.003)]],
  ];
});

const slat = (M) => part('wing-slat', M, null, () => [
  ['skin2', [along(1.08, 2.76, 6, { chord: 0.17, tilt: 0.42, y: 0.005, z: -0.13, foil: airfoil(0.13, 0.13, 12) })]],
  ['gunmetal', range(5, (i) => tube([[1.2 + i * 0.36, 0.0, -0.05], [1.2 + i * 0.36, 0.03, 0.0], [1.2 + i * 0.36, 0.028, 0.06]], 0.008, 10, 6))],
]);

const flap = (M, span, stage) => part(`wing-flap-${span}-${stage}`, M, null, () => {
  const [a, b] = SPANS[span];
  const chord = [0.24, 0.2, 0.17][stage];
  return [
    [stage === 1 ? 'skin' : 'skin2', [along(a, b, 4, { chord, foil: FLAP_FOIL })]],
    ['black', [a + 0.004, b - 0.004].map((x) => loft([rib(x - 0.004, { chord: chord * 1.02, foil: FLAP_FOIL }), rib(x + 0.004, { chord: chord * 1.02, foil: FLAP_FOIL })]))],
  ];
});

const nacelle = (M, over) => part(`nacelle-${over ? 'over' : 'under'}`, M, null, () => {
  const bolts = screws(0.006, range(8, (k) => [Math.cos((k / 8) * TAU) * 0.068, 0.0, Math.sin((k / 8) * TAU) * 0.068]));
  const alongZ = (g) => at(g, 0, 0, 0, Math.PI / 2);
  const body = alongZ(turned([[0, -0.0], [0.05, 0], [0.066, 0.02], [0.082, 0.08], [0.088, 0.16], [0.084, 0.25], [0.066, 0.36], [0.038, 0.46], [0.012, 0.54], [0, 0.555]], 44));
  const exhausts = [-1, 1].map((s) => at(cyl(0.016, 0.02, 0.1, 16, 0, 0, 0, 1.25), s * 0.074, -0.02, 0.3));
  const intake = rbox(0.06, 0.03, 0.09, 0, -0.082, 0.07, 0, 0, 0, 0.012);
  const pylon = over ? [] : [loft(range(12, (i) => {
    const t = i / 11;
    const y = lerp(0.05, 0.3, t);
    const z = 0.13 + 0.2 * t * t + 0.05 * t;
    return airfoil(0.22, 0, 9).map(([u, v]) => [v * 0.17, y, z + u * lerp(0.2, 0.17, t)]);
  }), 0.8)];
  return [
    ['skin', [body, ...pylon]],
    ['black', [alongZ(turned([[0.0675, 0.018], [0.0695, 0.02], [0.0715, 0.034], [0.07, 0.036]], 44)), intake]],
    ['dark', [alongZ(turned([[0.0885, 0.15], [0.0892, 0.153], [0.0885, 0.156]], 44)), alongZ(turned([[0.073, 0.32], [0.0738, 0.323], [0.073, 0.326]], 44)), rbox(0.045, 0.018, 0.01, 0, -0.082, 0.022)]],
    ['gunmetal', exhausts], ['steel', bolts.steel.map(alongZ)],
  ];
});

const rotor = (M) => part('wing-rotor', M, null, () => {
  const alongZ = (g) => at(g, 0, 0, 0, -Math.PI / 2);
  return [
    ['black', blades({ count: 8, radius: 0.205, root: 0.03, chord: 0.036, pitch: [0.95, 0.42], sweep: 0.08, stations: 14, thickness: 0.12 }).map(alongZ)],
    ['steel', [alongZ(turned([[0, 0.1], [0.012, 0.094], [0.03, 0.07], [0.043, 0.035], [0.047, 0], [0.047, -0.02], [0, -0.02]], 36))]],
    ['gunmetal', range(8, (k) => { const a = (k / 8) * TAU; return at(turned([[0, 0.052], [0.009, 0.052], [0.011, 0.04], [0.011, 0.03]], 12, 0, 0, 0), 0, 0, 0, 0, 0, a); })],
  ];
});

export function wingView({ scene, camera, palette, reduced, lite }) {
  const M = library({ lite });
  const paint = (color, roughness) => {
    const m = M.shell.clone();
    m.color.set(color);
    m.roughness = roughness;
    m.metalness = 0.3;
    m.side = THREE.DoubleSide;
    return m;
  };
  M.skin = paint('#7b8088', 0.44);
  M.skin2 = paint('#a9adb4', 0.4);
  const lights = addLights(scene, palette, { lite, reach: 2.2, height: 6 });

  const wing = new THREE.Group();
  wing.add(mainWing(M), slat(M));
  const flaps = SPANS.flatMap((_, span) => [0, 1, 2].map((stage) => {
    const pivot = new THREE.Group();
    pivot.add(flap(M, span, stage));
    wing.add(pivot);
    return { pivot, span, stage };
  }));
  const rotors = [];
  const pods = [[0.3, true], [0.76, true], [1.28, false], [1.7, false], [2.14, false], [2.58, false]];
  pods.forEach(([x, over], i) => {
    const pod = nacelle(M, over);
    pod.position.set(x, over ? 0.085 : -0.27, over ? -0.17 : -0.36);
    const r = rotor(M);
    r.position.z = -0.02;
    pod.add(r);
    wing.add(pod);
    rotors.push({ r, dir: i % 2 ? 1 : -1, phase: i * 0.4 });
  });

  // Slipstream: the helices the blade tips leave behind
  const trails = [];
  pods.forEach(([x, over], i) => {
    [0, 1].forEach((k) => {
      const pts = range(90, (j) => {
        const t = j / 89;
        const a = t * 15 * (i % 2 ? 1 : -1) + k * Math.PI;
        const r = 0.2 * (1 + t * 0.12);
        return V3(Math.cos(a) * r, Math.sin(a) * r - (over ? 0.12 : 0.4) * t * t, t * 1.9);
      });
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      g.setAttribute('aT', new THREE.Float32BufferAttribute(range(90, (j) => j / 89), 1));
      const mat = new THREE.ShaderMaterial({
        uniforms: { uColor: { value: palette.line.clone() }, uTime: { value: 0 }, uOn: { value: 1 } },
        vertexShader: 'attribute float aT; varying float vT; void main() { vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying float vT; uniform vec3 uColor; uniform float uTime; uniform float uOn; void main() { float w = 0.55 + 0.45 * sin(vT * 26.0 - uTime * 9.0); gl_FragColor = vec4(uColor, (1.0 - vT) * (1.0 - vT) * w * 0.42 * uOn); }',
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const l = new THREE.Line(g, mat);
      l.position.set(x, over ? 0.085 : -0.27, over ? -0.2 : -0.39);
      wing.add(l);
      trails.push(mat);
    });
  });

  wing.position.set(-1.5, 0.05, -0.3);
  const rig = new THREE.Group();
  rig.add(wing);
  scene.add(rig);

  let deployed = false;
  let ease = reduced ? 1 : 0;
  let spin = 0;
  const lean = { x: 0, y: 0 };
  return {
    resize(w, h) {
      camera.fov = 24;
      const far = 0.88 * Math.max(1, 1.75 / (w / h));
      camera.position.set(4.5 * far, 1.85 * far, 1.7 * far);
      camera.lookAt(0.1, -0.1, 0.05);
    },
    setOpen(v) { deployed = v; },
    press() { deployed = !deployed; if (reduced) ease = deployed ? 1 : 0; },
    update(time, dt, pointer) {
      const k = 1 - Math.exp(-dt * 1.8);
      if (!reduced) ease = lerp(ease, deployed ? 1 : 0, k);
      flaps.forEach(({ pivot, span, stage }) => {
        const d = smooth(0, 1, ease * 1.25 - stage * 0.08 - span * 0.04);
        // Stowed under the trailing edge, then out and down as three slotted stages
        const z = lerp([0.4, 0.42, 0.44][stage], [0.6, 0.825, 0.985][stage], d);
        const y = lerp([-0.002, -0.012, -0.02][stage], [0.0, -0.105, -0.232][stage], d);
        pivot.position.set(0, y, z);
        pivot.rotation.x = lerp(0.06, [0.36, 0.62, 0.86][stage], d);
      });
      spin += dt * 17;
      rotors.forEach(({ r, dir, phase }) => { r.rotation.z = dir * (spin + phase); });
      trails.forEach((m) => { m.uniforms.uTime.value = time; m.uniforms.uOn.value = 0.35 + ease * 0.65; });
      const l = 1 - Math.exp(-dt * 3);
      lean.x = lerp(lean.x, pointer.inside ? pointer.y * 0.12 : 0, l);
      lean.y = lerp(lean.y, pointer.inside ? pointer.x * 0.25 : 0, l);
      rig.rotation.set(lean.x + Math.sin(time * 0.5) * 0.02, lean.y + Math.sin(time * 0.3) * 0.05, Math.sin(time * 0.42) * 0.02);
    },
    setPalette(p) { lights(p); trails.forEach((m) => m.uniforms.uColor.value.copy(p.line)); },
  };
}
