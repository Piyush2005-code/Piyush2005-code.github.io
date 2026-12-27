import * as THREE from 'three';

/** Reads the live site palette, so the terminal's theme switcher recolours the scenes too. */
export function readPalette() {
  const css = getComputedStyle(document.body);
  const v = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  return {
    line: new THREE.Color(v('--cyan', '#93c5fd')),
    glow: new THREE.Color(v('--accent', '#60a5fa')),
    deep: new THREE.Color(v('--blue', '#1e3a8a')),
  };
}

/** A product-photography studio: soft boxes in a dark room, baked into the reflections. */
export function studio(renderer) {
  const room = new THREE.Scene();
  const panel = (w, h, x, y, z, power, tint = '#ffffff') => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(power), side: THREE.DoubleSide }));
    p.position.set(x, y, z);
    p.lookAt(0, 0, 0);
    room.add(p);
  };
  room.add(new THREE.Mesh(new THREE.SphereGeometry(30, 24, 12), new THREE.MeshBasicMaterial({ color: '#1b2029', side: THREE.BackSide })));
  room.add(new THREE.Mesh(new THREE.CircleGeometry(26, 32).rotateX(-Math.PI / 2).translate(0, -7, 0), new THREE.MeshBasicMaterial({ color: '#2a303b' })));
  panel(20, 16, 1, 12, 1, 0.62);
  panel(7, 3.5, 3, 10, 5, 2.4);
  panel(3, 14, -12, 3, 4, 5, '#dbe8ff');
  panel(2.2, 12, 12, 2, -3, 5.5, '#cfe0ff');
  panel(14, 1.4, 0, 5, -13, 1.7, '#bcd4ff');
  panel(7, 3, 8, 1.5, 11, 1.6);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0.015);
  pmrem.dispose();
  room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return target;
}

/** Key light with soft shadows, plus cool rims. Returns a palette setter. */
export function addLights(scene, palette, { lite, reach = 6, height = 9 }) {
  const key = new THREE.DirectionalLight('#fff6ea', 2.0);
  key.position.set(3.5, height, 4.5);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(lite ? 1024 : 2048);
  key.shadow.radius = 5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.012;
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 26 });
  const rim = new THREE.DirectionalLight('#cfe0ff', 0.45);
  rim.position.set(-5, 2.5, -7);
  scene.add(key, rim);
  rim.color.copy(palette.line).lerp(new THREE.Color('#ffffff'), 0.5);
  return (p) => rim.color.copy(p.line).lerp(new THREE.Color('#ffffff'), 0.5);
}
