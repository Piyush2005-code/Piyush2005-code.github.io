import React, { useEffect, useRef, useState } from 'react';

// Scenes further down are built one at a time, so they never compete for the main thread.
let queue = Promise.resolve();
const pause = () => new Promise((done) => {
  if (window.requestIdleCallback) window.requestIdleCallback(done, { timeout: 1200 });
  else setTimeout(done, 200);
});

/**
 * Mounts one of the scenes in src/three on a canvas. three.js is loaded separately so
 * it never holds up the text. If WebGL is missing, the element gets `is-flat` and
 * shows its CSS fallback instead.
 *
 * `load` resolves to a scene builder. With `lazy`, the scene is built when the visitor
 * is about two screens away, so it is in place before it is seen. `onReady(view, stage,
 * canvas)` may return a cleanup function.
 */
const Stage3D = ({ load, onReady, className = '', lazy = false }) => {
  const canvasRef = useRef(null);
  const [state, setState] = useState('loading');

  useEffect(() => {
    const canvas = canvasRef.current;
    let cancelled = false;
    let stage;
    let cleanup;
    let near;

    const start = async () => {
      try {
        const [{ createStage }, builder] = await Promise.all([import('../three/stage'), load()]);
        if (lazy) await pause();
        if (cancelled) return;
        stage = createStage(canvas, builder);
        cleanup = onReady?.(stage.view, stage, canvas);
        setState('ready');
      } catch {
        if (!cancelled) setState('flat');
      }
    };

    if (lazy) {
      near = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        queue = queue.then(start);
      }, { rootMargin: '200% 0px' });
      near.observe(canvas);
    } else {
      queue = start();
    }
    return () => {
      cancelled = true;
      near?.disconnect();
      cleanup?.();
      stage?.dispose();
    };
  }, []);

  return (
    <div className={`stage3d is-${state} ${className}`} aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  );
};

export default Stage3D;
