import * as THREE from 'three';
import { seeded } from './geometry';

const textures = new Map();
const paint = (key, w, h, draw, { srgb = true, repeat } = {}) => {
  if (!textures.has(key)) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (repeat) {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeat, repeat);
    }
    textures.set(key, t);
  }
  return textures.get(key);
};

/** 2×2 twill carbon fibre. */
export const carbonWeave = () => paint('weave', 128, 128, (g) => {
  const s = 32;
  for (let y = 0; y < 4; y += 1) {
    for (let x = 0; x < 4; x += 1) {
      const warp = (x + y) % 4 < 2;
      const grad = warp
        ? g.createLinearGradient(x * s, 0, (x + 1) * s, 0)
        : g.createLinearGradient(0, y * s, 0, (y + 1) * s);
      const [edge, mid] = warp ? ['#15171b', '#3b3f47'] : ['#0d0e11', '#25282e'];
      grad.addColorStop(0, edge); grad.addColorStop(0.5, mid); grad.addColorStop(1, edge);
      g.fillStyle = grad;
      g.fillRect(x * s, y * s, s, s);
      g.strokeStyle = 'rgba(0,0,0,0.25)';
      for (let k = 4; k < s; k += 5) {
        g.beginPath();
        if (warp) { g.moveTo(x * s + k, y * s); g.lineTo(x * s + k, (y + 1) * s); } else { g.moveTo(x * s, y * s + k); g.lineTo((x + 1) * s, y * s + k); }
        g.stroke();
      }
    }
  }
}, { repeat: 7 });

/** Solder mask with 45° routed traces, vias and silkscreen. `keepOut` is the centre part. */
export const circuitBoard = (key, { base, trace, size = 1024, seed = 7, density = 170, label }) => paint(`pcb-${key}`, size, size, (g, w) => {
  const rnd = seeded(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, w, w);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (let i = 0; i < density; i += 1) {
    // Buses: a few parallel traces that turn together
    const lanes = 1 + Math.floor(rnd() * 6);
    const pitch = 7;
    let x = rnd() * w;
    let y = rnd() * w;
    let dir = Math.floor(rnd() * 8);
    const path = [[x, y]];
    const turns = 2 + Math.floor(rnd() * 3);
    for (let k = 0; k < turns; k += 1) {
      const len = 30 + rnd() * 150;
      x += Math.cos((dir * Math.PI) / 4) * len;
      y += Math.sin((dir * Math.PI) / 4) * len;
      path.push([x, y]);
      dir += rnd() > 0.5 ? 1 : -1;
    }
    g.strokeStyle = trace;
    g.lineWidth = 2.4;
    for (let l = 0; l < lanes; l += 1) {
      const ox = l * pitch;
      const oy = l * pitch * 0.4;
      g.beginPath();
      path.forEach(([px, py], k) => (k ? g.lineTo(px + ox, py + oy) : g.moveTo(px + ox, py + oy)));
      g.stroke();
      [path[0], path[path.length - 1]].forEach(([px, py]) => {
        g.fillStyle = '#b98f4a';
        g.beginPath(); g.arc(px + ox, py + oy, 3.6, 0, 7); g.fill();
        g.fillStyle = '#0a0a0c';
        g.beginPath(); g.arc(px + ox, py + oy, 1.6, 0, 7); g.fill();
      });
    }
  }
  if (label) {
    g.fillStyle = 'rgba(232,236,242,0.85)';
    g.font = `600 ${w * 0.03}px "JetBrains Mono Variable", monospace`;
    label.forEach(([text, x, y]) => g.fillText(text, x * w, y * w));
  }
});

/** Laser-etched package top. */
export const chipTop = (key, lines) => paint(`chip-${key}`, 512, 512, (g, w) => {
  g.fillStyle = '#1a1b1e';
  g.fillRect(0, 0, w, w);
  const rnd = seeded(11);
  for (let i = 0; i < 9000; i += 1) {
    g.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,0'},0.05)`;
    g.fillRect(rnd() * w, rnd() * w, 2, 2);
  }
  g.fillStyle = 'rgba(190,196,206,0.72)';
  lines.forEach(([text, y, size]) => {
    g.font = `500 ${size}px "JetBrains Mono Variable", monospace`;
    g.textAlign = 'center';
    g.fillText(text, w / 2, y);
  });
  g.beginPath(); g.arc(62, 62, 22, 0, 7); g.fillStyle = '#0f1012'; g.fill();
});

/** GPU floorplan: rows of core clusters, cache strips and I/O around the edge. */
export const dieFloorplan = () => paint('die', 1024, 1024, (g, w) => {
  const rnd = seeded(5);
  g.fillStyle = '#101c33';
  g.fillRect(0, 0, w, w);
  const cell = (x, y, cw, ch, hue) => {
    g.fillStyle = `hsl(${hue} 45% ${17 + rnd() * 9}%)`;
    g.fillRect(x, y, cw, ch);
    const cols = Math.floor(cw / 11);
    const rows = Math.floor(ch / 11);
    for (let i = 0; i < cols; i += 1) {
      for (let j = 0; j < rows; j += 1) {
        g.fillStyle = `hsla(${hue + rnd() * 26} 60% ${32 + rnd() * 34}% / ${0.25 + rnd() * 0.5})`;
        g.fillRect(x + i * 11 + 2, y + j * 11 + 2, 8, rnd() > 0.35 ? 8 : 3);
      }
    }
  };
  for (let i = 0; i < 6; i += 1) {
    for (let j = 0; j < 8; j += 1) {
      const y = 70 + j * 102 + (j > 3 ? 70 : 0);
      cell(72 + i * 148, y, 138, 92, 212);
    }
  }
  cell(72, 480, 878, 60, 190);
  [[20, 0], [970, 0]].forEach(([x]) => cell(x, 60, 34, 904, 34));
  cell(60, 18, 904, 34, 34);
  cell(60, 972, 904, 34, 34);
});

export const softDot = () => paint('dot', 64, 64, (g) => {
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff'); r.addColorStop(0.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
});

/** Shared material library. `lite` (phones) skips the extra clear-coat layer. */
export function library({ lite, planes = [] } = {}) {
  const m = (color, metalness, roughness, extra = {}) => {
    const { clearcoat, iridescence, clearcoatRoughness, iridescenceIOR, ...rest } = extra;
    const fancy = !lite && (clearcoat || iridescence);
    const options = { color, metalness, roughness, clippingPlanes: planes, ...rest };
    return fancy
      ? new THREE.MeshPhysicalMaterial({ ...options, clearcoat: clearcoat || 0, clearcoatRoughness: clearcoatRoughness ?? 0.15, iridescence: iridescence || 0, iridescenceIOR: iridescenceIOR || 1.6 })
      : new THREE.MeshStandardMaterial(options);
  };
  const weave = carbonWeave();
  return {
    weave: m('#ffffff', 0.2, 0.5, { map: weave, clearcoat: 0.3, clearcoatRoughness: 0.3 }),
    nylon: m('#202226', 0.05, 0.56),
    black: m('#0f1012', 0.1, 0.42),
    rubber: m('#0b0b0c', 0, 0.9),
    canopy: m('#8c0f0c', 0.0, 0.5, { clearcoat: 0.45, clearcoatRoughness: 0.3, side: THREE.DoubleSide }),
    orange: m('#d1431f', 0, 0.5),
    steel: m('#b8bcc4', 1, 0.28),
    dark: m('#050506', 0.2, 0.7),
    gunmetal: m('#4a4e57', 1, 0.36),
    alu: m('#8d929b', 1, 0.42),
    brass: m('#c99a4b', 1, 0.27),
    copper: m('#b8602e', 1, 0.34),
    gold: m('#d8ab55', 1, 0.24),
    shell: m('#c9ccd0', 0.25, 0.38, { clearcoat: 0.4 }),
    glass: m('#05070c', 0.1, 0.05, { clearcoat: 1, clearcoatRoughness: 0.02 }),
    lens: m('#141b3c', 0.6, 0.04, { clearcoat: 1, clearcoatRoughness: 0.01, iridescence: 1, iridescenceIOR: 1.9 }),
    wireRed: m('#a3140f', 0, 0.45),
    wireBlack: m('#0c0c0d', 0, 0.45),
    yellow: m('#e0a10e', 0, 0.45),
    white: m('#d9d9d4', 0, 0.55),
    tan: m('#a5805a', 0.05, 0.6),
    solder: m('#c7cbd2', 1, 0.3),
    pcbBlack: m('#0d0f12', 0.15, 0.45),
    ledRed: m('#30100d', 0, 0.3, { emissive: '#ff3b26', emissiveIntensity: 3 }),
    ledGreen: m('#0d2a16', 0, 0.3, { emissive: '#37ff8a', emissiveIntensity: 2.2 }),
  };
}
