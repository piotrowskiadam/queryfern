import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { KeywordRow } from '../../shared/types';
import { copyKeywordsTable } from '../lib/clipboard';
import { useToast } from './Toast';
import { useI18n } from '../i18n/I18nProvider';

interface CopyTableButtonProps {
  rows: KeywordRow[];
  className?: string;
}

export function CopyTableButton({
  rows,
  className = 'btn btn-xs border border-white/15 bg-white/[0.07] text-white hover:bg-white/[0.14]',
}: CopyTableButtonProps) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [pulse, setPulse] = useState(0);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const handleCopy = async () => {
    if (!rows.length) return;
    try {
      const count = await copyKeywordsTable(rows);
      setCopied(true);
      setPulse((value) => value + 1);
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1700);
      toast(t('Copied {count} keywords with search volume to clipboard.', { count }), 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : t('Could not copy keywords to clipboard.'), 'error');
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`${className} ${copied ? 'border-lime/40 bg-lime/15 text-lime' : ''}`}
      title={t('Copy Keyword and Search volume as a table (no header row) for Sheets, Excel, or Docs')}
    >
      <span key={pulse} className={copied ? 'inline-flex animate-icon-pop' : 'inline-flex'}>
        {copied ? <Check size={13} strokeWidth={2.6} /> : <Copy size={13} />}
      </span>
      {copied ? t('Copied') : t('Copy as table')}
    </button>
  );
}
