import { useEffect } from 'react';

/**
 * Premium pointer micro-interactions: 3D tilt on [data-tilt] surfaces and
 * parallax variables (--px/--py, -1..1) on <html> for layered backgrounds.
 * Purely decorative: disabled for prefers-reduced-motion and coarse
 * pointers, uses rAF-throttled passive listeners, and resets on leave.
 * No state, no re-renders, no effect on app function or auth.
 */
export function useTilt() {
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const fine = window.matchMedia('(pointer: fine)');
    if (reduced.matches || !fine.matches) return undefined;

    const root = document.documentElement;
    let raf = 0;
    let current = null;

    function reset(el) {
      if (!el) return;
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
      el.style.setProperty('--mx', '50%');
      el.style.setProperty('--my', '50%');
    }

    function onMove(event) {
      const x = event.clientX / window.innerWidth;
      const y = event.clientY / window.innerHeight;
      const target = event.target.closest ? event.target.closest('[data-tilt]') : null;
      if (current && current !== target) reset(current);
      current = target;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        root.style.setProperty('--px', String((x - 0.5) * 2));
        root.style.setProperty('--py', String((y - 0.5) * 2));
        if (target) {
          const r = target.getBoundingClientRect();
          const lx = (event.clientX - r.left) / r.width;
          const ly = (event.clientY - r.top) / r.height;
          const max = Number(target.dataset.tilt) || 6;
          target.style.setProperty('--ry', `${((lx - 0.5) * 2 * max).toFixed(2)}deg`);
          target.style.setProperty('--rx', `${((0.5 - ly) * 2 * max).toFixed(2)}deg`);
          target.style.setProperty('--mx', `${(lx * 100).toFixed(1)}%`);
          target.style.setProperty('--my', `${(ly * 100).toFixed(1)}%`);
        }
      });
    }
    function onLeave() { reset(current); current = null; }
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      if (raf) cancelAnimationFrame(raf);
      reset(current);
    };
  }, []);
}
