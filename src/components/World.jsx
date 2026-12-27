import React, { useEffect, useRef } from 'react';
import Lenis from 'lenis';

const NAMES = { drone: 'Quadcopter', board: 'Flight controller', gpu: 'GPU', wing: 'STOL wing', chip: 'Accelerator', arm: 'Robotic arm', engine: 'Jet engine', reactor: 'JARVIS core' };

/**
 * The 3D machine behind the whole page. It sits on one fixed canvas, moves between the
 * elements marked `data-slot`, and transforms while a `.passage` scrolls by. three.js is
 * loaded separately so it never holds up the text. Without WebGL the page falls back to
 * plain sections (`no-3d` on the body).
 */
const World = () => {
  const canvasRef = useRef(null);
  const hudRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const hud = hudRef.current;
    const [hudText, hudCount, hudBar] = hud.children;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const touch = window.matchMedia('(pointer: coarse)').matches;
    let world;
    let timeline;
    let build;
    let raf = 0;
    let last = 0;
    let dead = false;
    let height = 0;
    const off = [];
    const on = (target, type, fn, options) => { target.addEventListener(type, fn, options); off.push(() => target.removeEventListener(type, fn, options)); };

    // Eased wheel scrolling, driven by the same clock as the 3D so the two never drift apart.
    // Touch screens keep their own scrolling.
    let lenis = null;
    if (!reduced && !touch) {
      lenis = new Lenis({ lerp: 0.105, wheelMultiplier: 0.95, prevent: (n) => n.closest?.('.proj-modal, .term-widget-window, .shortcuts-overlay') });
      document.documentElement.classList.add('has-lenis');
    }
    window.glideTo = (target) => {
      const el = typeof target === 'string' ? document.getElementById(target) : target;
      if (!el) return;
      if (lenis) {
        const far = Math.abs(el.getBoundingClientRect().top) / window.innerHeight;
        lenis.scrollTo(el, { duration: Math.min(4.5, 1 + far * 0.28), easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2) });
      } else el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
    };

    const measure = () => { if (build) timeline = build(); };
    const report = (c) => {
      hud.classList.toggle('is-on', !!c);
      if (!c) return;
      hudText.textContent = `${NAMES[c.from]} → ${NAMES[c.to]}`;
      hudCount.textContent = `${c.pieces.toLocaleString('en-IN')} parts`;
      hudBar.style.transform = `scaleX(${c.t.toFixed(3)})`;
    };

    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = last ? (now - last) / 1000 : 0;
      last = now;
      lenis?.raf(now);
      if (world) world.draw(window.scrollY, dt);
    };
    const run = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
      if (!document.hidden && !dead && !(reduced && world)) raf = requestAnimationFrame(frame);
    };
    const still = () => { if (reduced && world) world.draw(window.scrollY, 0); };

    const start = async () => {
      try {
        const [{ createWorld }, { buildTimeline }] = await Promise.all([import('../three/world'), import('../three/timeline')]);
        if (dead) return;
        build = buildTimeline;
        measure();
        world = createWorld(canvas, { getTimeline: () => timeline, onChange: report });
        window.portfolioWorld = world;
        run();
        still();
        canvas.classList.add('is-ready');
        await world.load();
        still();
      } catch (error) {
        if (dead) return;
        console.warn('3D view unavailable', error);
        world = null;
        document.body.classList.add('no-3d');
      }
    };
    run();
    start();

    const refit = () => { measure(); world?.resize(); still(); };
    on(window, 'resize', () => {
      // Phones resize the window whenever the address bar moves; only react to real changes
      if (touch && Math.abs(window.innerHeight - height) < 140 && canvas.width) { measure(); return; }
      height = window.innerHeight;
      refit();
    });
    const ro = new ResizeObserver(() => { measure(); still(); });
    ro.observe(document.body);
    on(document, 'visibilitychange', run);
    if (reduced) on(window, 'scroll', still, { passive: true });

    const interactive = 'a, button, input, [role="button"], .proj-modal, .term-widget-window, .skill-card, .ft-content-inner, .research-card';
    const cards = [...document.querySelectorAll('.skill-card')];
    const select = (index) => {
      cards.forEach((card, i) => card.classList.toggle('is-linked', i === index));
      world?.setActive(index);
    };
    let hovered = -1;
    on(window, 'pointermove', (e) => {
      if (!world || e.pointerType === 'touch') return;
      world.pointer(e.clientX, e.clientY, true);
      // Card n and chip layer n are the same thing seen twice, so each highlights the other
      const card = cards.indexOf(e.target.closest?.('.skill-card'));
      const index = card >= 0 ? card : (e.target.closest?.('.chip-stage') ? world.pick() : -1);
      if (index !== hovered) { hovered = index; select(index); still(); }
    }, { passive: true });
    on(document.documentElement, 'pointerleave', () => world?.pointer(0, 0, false));
    on(window, 'click', (e) => {
      if (!world?.formed || e.target.closest(interactive)) return;
      const f = world.frame;
      const slot = [...document.querySelectorAll('[data-slot]')].find((el) => {
        const r = el.getBoundingClientRect();
        return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
      });
      if (!slot || !f || f.dim < 0.7) return;
      world.pointer(e.clientX, e.clientY, true);
      if (slot.dataset.slot === 'chip') select(world.pick());
      else world.press();
      still();
    });

    const theme = new MutationObserver(() => { world?.recolour(); still(); });
    theme.observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });
    const lock = new MutationObserver(() => (document.body.classList.contains('modal-open') ? lenis?.stop() : lenis?.start()));
    lock.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      off.forEach((f) => f());
      ro.disconnect();
      theme.disconnect();
      lock.disconnect();
      lenis?.destroy();
      world?.dispose();
    };
  }, []);

  return (
    <>
      <canvas id="world" ref={canvasRef} aria-hidden="true" />
      <div className="morph-hud" ref={hudRef} aria-hidden="true"><span /><span /><i /></div>
    </>
  );
};

/** The stretch of scrolling in which one machine becomes the next. */
export const Passage = () => <div className="passage" aria-hidden="true" />;

/** A machine with the whole screen to itself, between two sections. */
export const Showcase = ({ name }) => (
  <>
    <div className="passage passage--short" aria-hidden="true" />
    <div className="showcase" data-slot={name} aria-hidden="true" />
    <div className="passage passage--short" aria-hidden="true" />
  </>
);

export default World;
