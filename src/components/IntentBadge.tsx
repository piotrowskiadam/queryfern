import React from 'react';
import { intentColor, intentLabel } from '../lib/format';
import { useI18n } from '../i18n/I18nProvider';

export function IntentBadge({ intent, foreign, size = 'md' }: { intent: string | null | undefined; foreign?: string[]; size?: 'sm' | 'md' }) {
  const { t } = useI18n();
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
        {intentLabel(intent)}
      </span>
      {foreign && foreign.length > 0 ? (
        <span
          className="text-[11px] text-muted-2"
          title={t('Also shows {intents} intent', { intents: foreign.map(intentLabel).join(', ') })}
        >
          +{foreign.length}
        </span>
      ) : null}
    </span>
  );
}
