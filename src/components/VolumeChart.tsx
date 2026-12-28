import React, { useId, useMemo, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { MonthlyPoint } from '../../shared/types';
import { formatCompact, formatNumber, monthLabel, monthLabelLong } from '../lib/format';
import { cssColor, useTheme } from '../lib/ThemeProvider';
import { usePrefersReducedMotion } from './AnimatedNumber';
import { useI18n } from '../i18n/I18nProvider';

interface VolumeChartProps {
  monthly: MonthlyPoint[];
  height?: number;
}

interface ChartPoint {
  label: string;
  fullLabel: string;
  volume: number;
  raw: number | null;
  change: number | null;
}

export function VolumeChart({ monthly, height = 292 }: VolumeChartProps) {
  const { t } = useI18n();
  const { activeTheme } = useTheme();
  const reducedMotion = usePrefersReducedMotion();
  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const [range, setRange] = useState<12 | 24>(monthly.length > 12 ? 12 : 12);
  const colors = useMemo(
    () => ({
      ink: cssColor('--color-ink', '#17302c'),
      line: cssColor('--color-line', '#e9e4d8'),
      muted2: cssColor('--color-muted-2', '#7a817a'),
      accent: cssColor('--color-lime', '#d8f45b'),
      accent2: cssColor('--color-lime-2', '#bfe34a'),
      surface: cssColor('--color-surface', '#fffdf8'),
    }),
    [activeTheme.id],
  );

  const points = useMemo(() => {
    return monthly.slice(-range);
  }, [monthly, range]);

  const data: ChartPoint[] = useMemo(() => {
    return points.map((point, index) => {
      const previous = index > 0 ? points[index - 1].volume : null;
      const current = point.volume ?? 0;
      const change = previous && previous > 0 ? ((current - previous) / previous) * 100 : null;
      return {
        label: monthLabel(point.year, point.month),
        fullLabel: monthLabelLong(point.year, point.month),
        volume: current,
        raw: point.volume,
        change,
      };
    });
  }, [points]);

  if (!monthly.length) {
    return (
      <div className="flex h-[240px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-line bg-surface-2/60 text-center">
        <p className="text-[13px] font-medium text-ink">{t('No monthly history returned')}</p>
        <p className="max-w-xs text-[12px] leading-relaxed text-muted">{t('DataForSEO did not include month-by-month search volumes for this keyword.')}</p>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-3 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-ink" /> {t('Monthly searches')}
          </span>
          <span className="hidden sm:inline">{t('Hover a month for the exact volume')}</span>
        </div>
        {monthly.length > 12 ? (
          <div className="inline-flex rounded-full border border-line bg-surface-2 p-0.5" role="group" aria-label={t('Chart range')}>
            {([12, 24] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setRange(option)}
                className={`focus-ring rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                  range === option ? 'bg-contrast text-contrast-text' : 'text-muted hover:text-ink'
                }`}
              >
                {t('{count} mo', { count: option })}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 14, right: 8, left: -14, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={colors.accent2} stopOpacity="0.58" />
                <stop offset="55%" stopColor={colors.accent} stopOpacity="0.2" />
                <stop offset="100%" stopColor={colors.accent} stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={colors.line} strokeDasharray="3 6" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              interval="preserveStartEnd"
              minTickGap={22}
              tick={{ fontSize: 11, fill: colors.muted2, fontFamily: 'Geist Variable' }}
              dy={8}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tickFormatter={(value: number) => formatCompact(value)}
              tick={{ fontSize: 11, fill: colors.muted2, fontFamily: 'Geist Mono Variable' }}
              width={58}
            />
            <Tooltip
              cursor={{ stroke: colors.ink, strokeWidth: 1, strokeDasharray: '3 4' }}
              content={({ active, payload }) => {
                if (!active || !payload || !payload.length) return null;
                const point = payload[0].payload as ChartPoint;
                return (
                  <div className="rounded-2xl border border-white/10 bg-contrast px-3.5 py-3 text-contrast-text shadow-[var(--shadow-pop)]">
                    <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-white/55">{point.fullLabel}</div>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="font-display text-[21px] font-semibold leading-none tnum">{formatNumber(point.raw)}</span>
                      <span className="text-[11px] text-white/60">{t('searches / mo')}</span>
                    </div>
                    {point.change !== null ? (
                      <div className={`mt-1.5 text-[11px] font-medium ${point.change >= 0 ? 'text-lime' : 'text-coral'}`}>
                        {point.change >= 0 ? '+' : ''}
                        {point.change.toFixed(1)}% {t('vs previous month')}
                      </div>
                    ) : null}
                  </div>
                );
              }}
            />
            <Area
              type="monotone"
              dataKey="volume"
              stroke={colors.ink}
              strokeWidth={2.4}
              fill={`url(#${gradientId})`}
              dot={false}
              activeDot={{ r: 5, fill: colors.accent, stroke: colors.surface, strokeWidth: 2.2 }}
              isAnimationActive={!reducedMotion}
              animationBegin={40}
              animationDuration={560}
              animationEasing="ease-out"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
