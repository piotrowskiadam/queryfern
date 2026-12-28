import React, { useEffect, useState } from 'react';
import { clamp, kdInfo } from '../lib/format';
import { AnimatedNumber, usePrefersReducedMotion } from './AnimatedNumber';

interface KdGaugeProps {
  kd: number | null | undefined;
  size?: number;
  stroke?: number;
}

export function KdGauge({ kd, size = 126, stroke = 10 }: KdGaugeProps) {
  const reduced = usePrefersReducedMotion();
  const [drawn, setDrawn] = useState(false);
  const value = kd === null || kd === undefined ? null : clamp(kd, 0, 100);
  const info = kdInfo(value);
  const radius = (size - stroke) / 2 - 1;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = value === null ? 0 : value / 100;
  const dashOffset = circumference * (1 - progress);

  useEffect(() => {
    if (reduced) {
      setDrawn(true);
      return;
    }
    const frame = requestAnimationFrame(() => setDrawn(true));
    return () => cancelAnimationFrame(frame);
  }, [reduced]);

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle cx={center} cy={center} r={radius} fill="none" style={{ stroke: 'var(--color-line)' }} strokeWidth={stroke} />
        {value !== null ? (
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={reduced || drawn ? dashOffset : circumference}
            style={{
              stroke: info.color,
              transition: reduced ? 'none' : 'stroke-dashoffset 620ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          />
        ) : null}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <AnimatedNumber
          value={value}
          format={(current) => String(Math.round(current))}
          fallback="—"
          duration={520}
          className="font-display font-semibold leading-none tracking-[-0.04em] text-ink tnum"
          style={{ fontSize: Math.round(size * 0.3) }}
        />
        <span className="mt-1 font-mono font-medium uppercase tracking-[0.12em] text-muted-2" style={{ fontSize: Math.max(8.5, size * 0.08) }}>
          KD / 100
        </span>
      </div>
    </div>
  );
}
