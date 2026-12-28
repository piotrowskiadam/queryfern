import React, { useEffect, useRef, useState } from 'react';

/** Tracks the user's reduced-motion preference and reacts to system changes. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

interface AnimatedNumberProps {
  value: number | null | undefined;
  format: (value: number) => string;
  fallback?: string;
  duration?: number;
  className?: string;
  title?: string;
  style?: React.CSSProperties;
}

/**
 * Counts a metric from its previous value to the new value with a quick ease-out.
 * Respects prefers-reduced-motion and renders the final value immediately when reduced.
 */
export function AnimatedNumber({ value, format, fallback = '—', duration = 480, className, title, style }: AnimatedNumberProps) {
  const reduced = usePrefersReducedMotion();
  const [display, setDisplay] = useState(value ?? 0);
  const displayRef = useRef(display);
  const hasAnimated = useRef(false);

  useEffect(() => {
    displayRef.current = display;
  }, [display]);

  useEffect(() => {
    if (value === null || value === undefined || !Number.isFinite(value)) return;
    if (reduced) {
      hasAnimated.current = true;
      setDisplay(value);
      return;
    }
    const from = hasAnimated.current ? displayRef.current : 0;
    hasAnimated.current = true;
    if (from === value) {
      setDisplay(value);
      return;
    }
    const started = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(from + (value - from) * eased);
      if (progress < 1) frame = requestAnimationFrame(tick);
      else setDisplay(value);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration, reduced]);

  if (value === null || value === undefined || !Number.isFinite(value)) {
    return (
      <span className={className} title={title} style={style}>
        {fallback}
      </span>
    );
  }

  return (
    <span className={className} title={title} style={style}>
      {format(reduced ? value : display)}
    </span>
  );
}
