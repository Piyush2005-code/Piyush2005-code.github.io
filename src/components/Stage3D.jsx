import React, { useEffect, useRef, useState } from 'react';

/**
 * Mounts one of the scenes in src/three on a canvas. three.js is loaded separately so
 * it never holds up the text. If WebGL is missing, the element gets `is-flat` and
 * shows its CSS fallback instead.
 *
 * `load` resolves to a scene builder, `idle` waits for the browser to be free first,
 * and `onReady(view, stage, canvas)` may return a cleanup function.
 */
const Stage3D = ({ load, onReady, className = '', idle = false, children }) => {
  const canvasRef = useRef(null);
  const [state, setState] = useState('loading');

  useEffect(() => {
    let cancelled = false;
    let stage;
    let cleanup;

    const start = async () => {
      try {
        const [{ createStage }, builder] = await Promise.all([import('../three/stage'), load()]);
        if (cancelled) return;
        stage = createStage(canvasRef.current, builder);
        cleanup = onReady?.(stage.view, stage, canvasRef.current);
        setState('ready');
      } catch {
        if (!cancelled) setState('flat');
      }
    };

    if (!idle) {
      start();
      return () => { cancelled = true; cleanup?.(); stage?.dispose(); };
    }
    const wait = window.requestIdleCallback
      ? window.requestIdleCallback(start, { timeout: 5000 })
      : setTimeout(start, 2500);
    return () => {
      cancelled = true;
      (window.cancelIdleCallback || clearTimeout)(wait);
      cleanup?.();
      stage?.dispose();
    };
  }, []);

  return (
    <div className={`stage3d is-${state} ${className}`} aria-hidden="true">
      <canvas ref={canvasRef} />
      {children}
    </div>
  );
};

export default Stage3D;
