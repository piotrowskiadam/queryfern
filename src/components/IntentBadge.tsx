import React from 'react';
import { capitalize, intentColor } from '../lib/format';

export function IntentBadge({ intent, foreign, size = 'md' }: { intent: string | null | undefined; foreign?: string[]; size?: 'sm' | 'md' }) {
  if (!intent) {
    return <span className="text-[12px] text-muted-2">—</span>;
  }
  const palette = intentColor(intent);
  const compact = size === 'sm';
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`inline-flex items-center gap-1.5 rounded-full font-medium ${compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[12px]'}`}
        style={{ color: palette.color, background: palette.bg }}
      >
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: palette.color }} />
        {capitalize(intent)}
      </span>
      {foreign && foreign.length > 0 ? (
        <span
          className="text-[11px] text-muted-2"
          title={`Also shows ${foreign.map((item) => capitalize(item)).join(', ')} intent`}
        >
          +{foreign.length}
        </span>
      ) : null}
    </span>
  );
}
