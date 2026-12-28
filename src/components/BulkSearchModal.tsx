import React, { useMemo, useState } from 'react';
import { ListPlus } from 'lucide-react';
import type { LocationOption } from '../../shared/types';
import { Modal } from './Modal';
import { LocationSelect } from './LocationSelect';
import { parseBulkInput } from '../lib/keywords';
import { formatCurrency } from '../lib/format';
import { useI18n } from '../i18n/I18nProvider';

interface BulkSearchModalProps {
  open: boolean;
  onClose: () => void;
  locations: LocationOption[];
  locationCode: number;
  languageCode: string;
  onMarketChange: (locationCode: number, languageCode: string) => void;
  onSubmit: (keywords: string[]) => void;
}

const PER_KEYWORD_ESTIMATE = 0.01212;

export function BulkSearchModal({ open, onClose, locations, locationCode, languageCode, onMarketChange, onSubmit }: BulkSearchModalProps) {
  const { t } = useI18n();
  const [text, setText] = useState('');
  const parsed = useMemo(() => parseBulkInput(text), [text]);
  const estimate = parsed.keywords.length * PER_KEYWORD_ESTIMATE;
  const location = locations.find((entry) => entry.code === locationCode);

  const submit = () => {
    if (!parsed.keywords.length) return;
    onSubmit(parsed.keywords);
    setText('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Bulk keyword research')}
      description={t('Paste up to 100 keywords — one per line or comma-separated. Queryfern fetches an overview row for each keyword in a single DataForSEO request.')}
      size="lg"
      breadcrumb={t('Bulk explorer')}
      footer={
        <>
          <div className="mr-auto hidden text-left text-[11.5px] leading-snug text-muted sm:block">
            {parsed.keywords.length ? (
              <>
                <span className="font-medium text-ink">{parsed.keywords.length} {parsed.keywords.length === 1 ? t('keyword') : t('keywords')}</span> · {t('up to')} {formatCurrency(estimate, { cents: true })} {t('in API usage')}
                <br />
                <span className="text-muted-2">{t('Cached keywords are free.')}</span>
              </>
            ) : (
              t('Keywords are de-duplicated automatically.')
            )}
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {t('Cancel')}
          </button>
          <button type="button" className="btn btn-primary" disabled={!parsed.keywords.length} onClick={submit}>
            <ListPlus size={16} />
            {t('Analyze')} {parsed.keywords.length || ''} {parsed.keywords.length === 1 ? t('keyword') : t('keywords')}
          </button>
        </>
      }
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="label mb-0">{t('Market')}</span>
        <LocationSelect locations={locations} locationCode={locationCode} languageCode={languageCode} onSelect={onMarketChange} size="sm" align="left" />
      </div>
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={8}
        spellCheck={false}
        aria-label={t('Bulk keywords, one per line')}
        placeholder={'project management software\nbest coffee grinder for espresso\nhow to learn spanish fast\nremote team building activities'}
        className="scroll-thin w-full resize-y rounded-2xl border border-line bg-input-bg px-4 py-3.5 text-[14px] leading-relaxed text-ink outline-none transition placeholder:text-muted-2 focus:border-ink focus:ring-[3px] focus:ring-ink/8"
      />
      {parsed.error ? (
        <p className={`mt-2.5 text-[12px] leading-relaxed ${parsed.keywords.length > 100 ? 'text-amber' : 'text-muted'}`}>{parsed.error}</p>
      ) : (
        <p className="mt-2.5 text-[12px] leading-relaxed text-muted">
          {location ? `${t('Searching')} ${location.name} · ${languageCode.toUpperCase()}. ` : ''}
          {t('Keywords longer than 80 characters are skipped. After the overview loads you can sort, filter, export, and add them to a list.')}
        </p>
      )}
    </Modal>
  );
}
