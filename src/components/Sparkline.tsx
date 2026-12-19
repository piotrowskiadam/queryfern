import React, { useId } from 'react';
import type { MonthlyPoint } from '../../shared/types';
import { cssColor, useTheme } from '../lib/ThemeProvider';

interface SparklineProps {
  points: MonthlyPoint[];
  width?: number;
  height?: number;
  stroke?: string;
  fill?: boolean;
  showDot?: boolean;
}

export function Sparkline({ points, width = 86, height = 28, stroke, fill = true, showDot = true }: SparklineProps) {
  useTheme();
  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const resolvedStroke = stroke || cssColor('--color-ink', '#17302c');
  const dotColor = cssColor('--color-coral', '#f56b4a');
  const dotStroke = cssColor('--color-surface', '#fffdf8');
  const values = points.slice(-12).map((point) => point.volume ?? 0);
  if (values.length < 2) {
    return <span className="font-mono text-[11px] text-muted-2">—</span>;
  }
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || Math.max(1, max);
  const padX = 3;
  const padY = 4;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const coords = values.map((value, index) => {
    const x = padX + (index / (values.length - 1)) * innerW;
    const y = max === min ? padY + innerH / 2 : padY + innerH - ((value - min) / span) * innerH;
    return [x, y] as const;
  });
  const line = coords.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const area = `${line} L${coords[coords.length - 1][0].toFixed(1)},${height} L${coords[0][0].toFixed(1)},${height} Z`;
  const last = coords[coords.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="overflow-visible">
      {fill ? (
        <>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={resolvedStroke} stopOpacity="0.18" />
              <stop offset="100%" stopColor={resolvedStroke} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill={`url(#${gradientId})`} />
        </>
      ) : null}
      <path d={line} fill="none" stroke={resolvedStroke} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      {showDot ? <circle cx={last[0]} cy={last[1]} r="2.3" fill={dotColor} stroke={dotStroke} strokeWidth="1.2" /> : null}
    </svg>
  );
}
