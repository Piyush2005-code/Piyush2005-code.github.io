import { clamp01, lerp, smooth } from './geometry';

/**
 * Reads the page layout once (and again on resize) and answers, for any scroll position,
 * where the machine is on screen, how the camera sees it and which transformation is
 * running. Every value is a pure function of the scroll position, so scrolling back
 * simply plays everything in reverse.
 */
const place = (el) => {
  let x = 0;
  let y = 0;
  for (let e = el; e; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
  return { x: x + el.offsetWidth / 2, y: y + el.offsetHeight / 2, w: el.offsetWidth, h: el.offsetHeight, top: y };
};

/**
 * Camera for each stop. `w`,`h`: world size that has to fit the slot; `y`: height looked
 * at; `az`,`el`: angle around and above; `floor`: strength of the studio floor;
 * `sweep`: showcases only, how far the camera travels round while the page scrolls by.
 */
const VIEWS = {
  hero: { az: 0.52, el: 0.36, w: 8.7, h: 5.2, y: 0.02, floor: 1 },
  about: { az: 0.95, el: 0.2, w: 10.4, h: 7.6, y: 0.75, floor: 0.35 },
  board: { az: -0.32, el: 0.62, w: 7.4, h: 6.1, y: -0.35, floor: 0 },
  arm: { az: 0.35, el: 0.2, w: 6.6, h: 4.3, y: -0.3, floor: 1, sweep: 0.75 },
  gpu: { az: 0.42, el: 0.5, w: 8.9, h: 6.6, y: 0.75, floor: 0 },
  engine: { az: -0.5, el: 0.2, w: 8.4, h: 7.0, y: 0.95, floor: 0.7, sweep: 0.9 },
  wing: { az: 1.18, el: 0.4, w: 6.5, h: 4.3, y: -0.2, floor: 0 },
  reactor: { az: 0.35, el: 0.24, w: 6.4, h: 4.9, y: 0.0, floor: 0.9, sweep: -0.7 },
  chip: { az: 0.64, el: 0.45, w: 8.2, h: 9.3, y: 0.05, floor: 0 },
  landing: { az: 0.38, el: 0.33, w: 9.0, h: 6.2, y: -0.55, floor: 0.7 },
};
// Slot on the page and the model shown there, in page order. One `.passage` between each pair after the first.
const STAGES = [
  ['hero', 'drone'], ['about', 'drone'], ['board', 'board'], ['arm', 'arm'], ['gpu', 'gpu'], ['engine', 'engine'],
  ['wing', 'wing'], ['reactor', 'reactor'], ['chip', 'chip'], ['landing', 'drone'],
];
/** Every transformation, as [from, to] model names. */
export const CHANGES = STAGES.slice(2).map(([, b], i) => [STAGES[i + 1][1], b]);
// How far the camera swings, and how the change sweeps through the model, per transformation
const SWING = [0.75, -0.8, 0.8, -0.8, 0.9, -0.85, 0.85, 0.8];

export function buildTimeline() {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const phone = vw <= 860;
  const max = Math.max(1, document.documentElement.scrollHeight - vh);
  const slots = Object.fromEntries(STAGES.map(([name]) => [name, place(document.querySelector(`[data-slot="${name}"]`))]));
  const passages = [...document.querySelectorAll('.passage')].map((el) => ({ top: place(el).top, h: el.offsetHeight }));

  const ppu = (r, v) => Math.min(r.w / v.w, r.h / v.h);
  const docked = (name) => {
    const r = slots[name];
    const v = VIEWS[name];
    const scale = Math.log(ppu(r, v));
    return (s) => ({ ...v, x: r.x, py: r.y - s, scale, dim: 1 });
  };
  // A showcase has the screen to itself: the machine stays put and the camera walks round it
  const showcase = (name, from, to) => {
    const { sweep, ...v } = VIEWS[name];
    const scale = Math.log(ppu({ w: vw * (phone ? 0.94 : 0.86), h: vh * 0.84 }, v));
    return (s) => ({ ...v, az: v.az + sweep * (clamp01((s - from) / (to - from)) - 0.5), x: vw / 2, py: vh * 0.52, scale, dim: 1 });
  };
  const centre = (a, b, i) => {
    const A = VIEWS[a];
    const B = VIEWS[b];
    // Folded up, the quadcopter stands much taller than anything else
    const tall = a === 'about' || b === 'landing';
    const v = { w: 8.6, h: tall ? 8.2 : 6.6 };
    const scale = Math.log(ppu({ w: vw * (phone ? 1.1 : 0.9), h: vh * 0.86 }, v));
    return () => ({ az: (A.az + B.az) / 2 + SWING[i], el: 0.3, y: tall ? 0.95 : 0.15, floor: 0.75, x: vw / 2, py: vh * 0.52, scale, dim: 1 });
  };
  // Behind the reading matter the machine steps back into the dark
  const behind = (name) => {
    const v = VIEWS[name];
    const scale = Math.log(ppu({ w: vw * 1.0, h: vh * 0.95 }, v));
    return () => ({ ...v, az: v.az + 0.5, x: vw * 0.5, py: vh * 0.52, scale, dim: phone ? 0.1 : 0.2, floor: 0 });
  };

  const stops = [
    { from: -1, to: vh * 0.1, at: docked('hero') },
    { from: slots.about.y - vh * 0.6, to: slots.about.y - vh * 0.3, at: docked('about') },
  ];
  const changes = [];
  passages.forEach((p, i) => {
    const [from, a] = STAGES[i + 1];
    const [name, b] = STAGES[i + 2];
    const start = p.top - vh * 0.78;
    const end = Math.min(p.top + p.h - vh * 0.06, max - vh * 0.12);
    const span = end - start;
    const last = stops[stops.length - 1];
    if (start - last.to > vh * 1.3) stops.push({ from: last.to + vh * 0.75, to: start - vh * 0.12, at: behind(from) });
    stops.push({ from: start + span * 0.3, to: start + span * (name === 'chip' ? 0.6 : 0.72), at: centre(from, name, i) });
    changes.push({ start, end, a, b, i });
    if (VIEWS[name].sweep) {
      const to = passages[i + 1].top - vh * 0.78;
      stops.push({ from: end, to, at: showcase(name, start, to + vh * 0.6) });
      return;
    }
    const slot = slots[name];
    const hold = name === 'landing' ? Infinity : Math.max(end + 1, slot.y - vh * (slot.h > vh * 0.7 ? 0.2 : 0.4));
    stops.push({ from: end, to: hold, at: docked(name) });
  });
  stops.forEach((s, i) => { if (i && s.from <= stops[i - 1].to) s.from = stops[i - 1].to + 1; if (s.to < s.from) s.to = s.from; });

  const aboutOpen = [vh * 0.25, slots.about.y - vh * 0.5];
  return {
    max, vw, vh,
    frame(s) {
      let k = stops.length - 1;
      while (k > 0 && s < stops[k].from) k -= 1;
      const here = stops[k];
      const now = here.at(s);
      const next = stops[k + 1];
      if (!next || s <= here.to) return now;
      const t = smooth(here.to, next.from, s);
      const then = next.at(s);
      Object.keys(then).forEach((key) => { now[key] = lerp(now[key], then[key], t); });
      return now;
    },
    /** The running (or most recent) transformation: from `a` to `b`, t in 0..1. */
    change(s) {
      let c = changes[0];
      changes.forEach((e) => { if (s >= e.start) c = e; });
      return { ...c, t: clamp01((s - c.start) / (c.end - c.start)) };
    },
    /** How far each model is opened up at this point. */
    open(s, i) {
      const seen = i === 0 ? smooth(aboutOpen[0], aboutOpen[1], s) : null;
      if (seen !== null) return seen;
      const c = changes[i - 1];
      return smooth(c.end - vh * 0.12, c.end + vh * (VIEWS[STAGES[i + 1][0]].sweep ? 0.55 : 0.32), s);
    },
  };
}
