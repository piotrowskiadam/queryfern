import React from 'react';
import { intentColor, intentLabel } from '../lib/format';

export function IntentBadge({ intent, foreign, size = 'md' }: { intent: string | null | undefined; foreign?: string[]; size?: 'sm' | 'md' }) {
  if (!intent) {
    return <span className="text-[12px] text-muted-2">—</span>;
  }
  const compact = size === 'sm';
  const intents: string[] = [];
  for (const value of [intent, ...(foreign || [])]) {
    if (!value) continue;
    const trimmed = value.trim();
    if (!trimmed) continue;
    if (intents.some((existing) => existing.toLowerCase() === trimmed.toLowerCase())) continue;
    intents.push(trimmed);
  }
  return (
    <span className="inline-flex flex-wrap items-center justify-end gap-1.5">
      {intents.map((value) => {
        const palette = intentColor(value);
        return (
          <span
            key={value.toLowerCase()}
            className={`inline-flex items-center gap-1.5 rounded-full font-medium ${compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[12px]'}`}
            style={{ color: palette.color, background: palette.bg }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: palette.color }} />
            {intentLabel(value)}
          </span>
        );
      })}
    </span>
  );
}
