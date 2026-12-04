import { useEffect, useRef, useState } from 'react';

const prefersReducedMotion = () =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Eases an SVG viewBox ("x y w h") to each new target so the map glides in and out of a zoom.
export default function useAnimatedViewBox(target, duration = 450) {
  const [viewBox, setViewBox] = useState(target);
  const current = useRef(target);

  useEffect(() => {
    if (current.current === target) return undefined;
    const from = current.current.split(' ').map(Number);
    const to = target.split(' ').map(Number);
    const show = (value) => {
      current.current = value;
      setViewBox(value);
    };

    if (prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      show(target);
      return undefined;
    }

    let frame;
    const start = performance.now();
    const step = () => {
      const t = Math.min((performance.now() - start) / duration, 1);
      const eased = 1 - (1 - t) ** 3;
      show(t === 1 ? target : from.map((f, i) => Math.round((f + (to[i] - f) * eased) * 10) / 10).join(' '));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);

  return viewBox;
}
