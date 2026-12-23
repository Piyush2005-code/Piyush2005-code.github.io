import React, { useEffect, useRef } from 'react';

/**
 * Live potential flow around a Joukowski airfoil: the real closed-form solution, not a
 * particle effect. Speeds colour the streaks, the cursor sets the angle of attack, and
 * a click releases a puff of smoke upstream.
 */
const MU = { x: -0.09, y: 0.085 };
const R = Math.hypot(1 - MU.x, MU.y);
const BETA = Math.asin(MU.y / R);

const hexToRgb = (hex, fallback) => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return fallback;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const Airflow = () => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas.parentElement;
    const ctx = canvas.getContext('2d');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w = 0;
    let h = 0;
    let scale = 1;
    let cx = 0;
    let cy = 0;
    let alpha = 0.12;
    let alphaTarget = 0.12;
    let raf = 0;
    let bins = [];
    let particles = [];

    const palette = () => {
      const css = getComputedStyle(document.body);
      const slow = hexToRgb(css.getPropertyValue('--blue'), [30, 58, 138]);
      const mid = hexToRgb(css.getPropertyValue('--cyan'), [147, 197, 253]);
      const fast = hexToRgb(css.getPropertyValue('--flow-peak'), [214, 72, 62]);
      const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
      // Eight speed bands: slow air is deep blue, free stream is ice, the suction peak is signal red.
      bins = Array.from({ length: 8 }, (_, i) => {
        const t = i / 7;
        const c = t < 0.55 ? mix(slow, mid, t / 0.55) : mix(mid, fast, (t - 0.55) / 0.45);
        return `rgba(${c.join(',')},${0.4 + t * 0.5})`;
      });
    };

    const seed = (p, anywhere) => {
      const halfW = w / 2 / scale;
      const halfH = h / 2 / scale;
      p.x = anywhere ? (Math.random() * 2 - 1) * halfW * 1.7 - 0.4 : -(cx / scale) / Math.cos(alpha) - 0.6 - Math.random() * 0.6;
      p.y = (Math.random() * 2 - 1) * halfH * 1.35;
      // The stream runs level on screen, so the seed line is turned into the airfoil's frame.
      const c = Math.cos(alpha);
      const s = Math.sin(alpha);
      const x = p.x * c - p.y * s;
      p.y = p.x * s + p.y * c;
      p.x = x;
      p.life = 260 + Math.random() * 500;
      p.puff = false;
      if (Math.hypot(p.x - MU.x, p.y - MU.y) < R * 1.02) seed(p, false);
    };

    // Advances a point in the circle plane; returns the local air speed.
    const step = (p, dt) => {
      const zx = p.x - MU.x;
      const zy = p.y - MU.y;
      const r2 = zx * zx + zy * zy;
      const ix = zx / r2;
      const iy = -zy / r2;
      const i2x = ix * ix - iy * iy;
      const i2y = 2 * ix * iy;
      const ca = Math.cos(alpha);
      const sa = Math.sin(alpha);
      const g = 2 * R * Math.sin(alpha + BETA);
      const wx = ca - R * R * (ca * i2x - sa * i2y) - g * iy;
      const wy = -sa - R * R * (ca * i2y + sa * i2x) + g * ix;
      // Derivative of the map z + 1/z
      const q2 = (p.x * p.x + p.y * p.y) ** 2 || 1e-6;
      const dx = 1 - (p.x * p.x - p.y * p.y) / q2;
      const dy = (2 * p.x * p.y) / q2;
      const d2 = dx * dx + dy * dy + 0.004;
      const ux = (wx * dx + wy * dy) / d2;
      const uy = (wy * dx - wx * dy) / d2;
      const vx = ux;
      const vy = -uy;
      p.x += ((vx * dx + vy * dy) / d2) * dt;
      p.y += ((vy * dx - vx * dy) / d2) * dt;
      return Math.hypot(ux, uy);
    };

    const toScreen = (x, y) => {
      const r2 = x * x + y * y || 1e-6;
      const X = x + x / r2;
      const Y = y - y / r2;
      const c = Math.cos(alpha);
      const s = Math.sin(alpha);
      return [cx + (X * c + Y * s) * scale, cy - (Y * c - X * s) * scale];
    };

    const airfoil = () => {
      ctx.beginPath();
      for (let i = 0; i <= 140; i += 1) {
        const a = (i / 140) * Math.PI * 2 - BETA;
        const [x, y] = toScreen(MU.x + R * Math.cos(a), MU.y + R * Math.sin(a));
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000';
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(38, 47, 64, 0.95)';
      ctx.fill();
      ctx.strokeStyle = bins[4];
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // Spar and chord line, as on the wing drawing
      const [lx, ly] = toScreen(MU.x - R, MU.y);
      const [tx, ty] = toScreen(1, 0);
      ctx.save();
      ctx.setLineDash([10, 5, 2, 5]);
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.moveTo(lx - (tx - lx) * 0.08, ly - (ty - ly) * 0.08);
      ctx.lineTo(tx + (tx - lx) * 0.14, ty + (ty - ly) * 0.14);
      ctx.stroke();
      ctx.restore();
    };

    const advance = (fade) => {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = `rgba(0,0,0,${fade})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
      const paths = bins.map(() => new Path2D());
      const puffs = new Path2D();
      particles.forEach((p) => {
        const [x0, y0] = toScreen(p.x, p.y);
        const speed = step(p, 0.021);
        const [x1, y1] = toScreen(p.x, p.y);
        p.life -= 1;
        const inside = Math.hypot(p.x - MU.x, p.y - MU.y) < R;
        if (p.life < 0 || x1 > w + 30 || inside) { seed(p, false); return; }
        if (Math.hypot(x1 - x0, y1 - y0) > 40) return;
        const path = p.puff ? puffs : paths[Math.max(0, Math.min(7, Math.round((speed - 0.35) * 5.2)))];
        path.moveTo(x0, y0);
        path.lineTo(x1, y1);
      });
      ctx.lineWidth = 1.25;
      paths.forEach((path, i) => { ctx.strokeStyle = bins[i]; ctx.stroke(path); });
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.8;
      ctx.stroke(puffs);
      airfoil();
    };

    const frame = () => {
      raf = requestAnimationFrame(frame);
      alpha += (alphaTarget - alpha) * 0.05;
      advance(0.055);
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      if (!w || !h) return;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const narrow = w < 900;
      scale = narrow ? w / 4.9 : Math.min(w / 8.6, h / 2.5);
      cx = narrow ? w * 0.5 : w * 0.68;
      cy = narrow ? h * 0.72 : h * 0.52;
      particles = Array.from({ length: Math.round(Math.min(900, (w * h) / 620)) }, () => ({}));
      particles.forEach((p) => seed(p, true));
      // Start with developed streaks instead of a blank field.
      for (let i = 0; i < (reduced ? 90 : 40); i += 1) advance(reduced ? 0.012 : 0.055);
    };

    const onMove = (e) => {
      if (e.pointerType === 'touch') return;
      const r = canvas.getBoundingClientRect();
      const t = (e.clientY - r.top) / r.height;
      if (t < 0 || t > 1) return;
      alphaTarget = 0.26 - t * 0.3;
    };
    const onPress = (e) => {
      if (e.target.closest('a, button')) return;
      const r = canvas.getBoundingClientRect();
      const px = (e.clientX - r.left - cx) / scale;
      const py = -(e.clientY - r.top - cy) / scale;
      const c = Math.cos(alpha);
      const s = Math.sin(alpha);
      const X = px * c - py * s;
      const Y = px * s + py * c;
      particles.slice(0, 90).forEach((p) => {
        const a = Math.random() * 6.283;
        const d = Math.sqrt(Math.random()) * 0.28;
        // Inverse map, far-field branch
        const zx = X + Math.cos(a) * d;
        const zy = Y + Math.sin(a) * d;
        const ax = (zx * zx - zy * zy) / 4 - 1;
        const ay = (zx * zy) / 2;
        const m = Math.hypot(ax, ay);
        let sx = Math.sqrt(Math.max(0, (m + ax) / 2));
        let sy = Math.sign(ay || 1) * Math.sqrt(Math.max(0, (m - ax) / 2));
        if (sx * zx + sy * zy < 0) { sx = -sx; sy = -sy; }
        p.x = zx / 2 + sx;
        p.y = zy / 2 + sy;
        p.life = 500;
        p.puff = true;
      });
    };

    palette();
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (entry.isIntersecting && !reduced) raf = requestAnimationFrame(frame);
    });
    io.observe(canvas);
    const theme = new MutationObserver(palette);
    theme.observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });
    if (!reduced) {
      window.addEventListener('pointermove', onMove, { passive: true });
      host.addEventListener('click', onPress);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      theme.disconnect();
      window.removeEventListener('pointermove', onMove);
      host.removeEventListener('click', onPress);
    };
  }, []);

  return <canvas className="airflow" ref={canvasRef} aria-hidden="true" />;
};

export default Airflow;
