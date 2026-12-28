import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'md' | 'lg' | 'xl';
  breadcrumb?: string;
}

const SIZES: Record<NonNullable<ModalProps['size']>, string> = {
  md: 'max-w-[520px]',
  lg: 'max-w-[680px]',
  xl: 'max-w-[860px]',
};

export function Modal({ open, onClose, title, description, children, footer, size = 'md', breadcrumb }: ModalProps) {
  const { t } = useI18n();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => {
      const focusable = panelRef.current?.querySelector<HTMLElement>('input, textarea, select, button:not([data-modal-close])');
      focusable?.focus();
    }, 30);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
      window.clearTimeout(timer);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-6" role="presentation">
      <div className="animate-fade-in absolute inset-0 bg-black/55 backdrop-blur-[3px]" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`animate-slide-up relative flex max-h-[92vh] w-full ${SIZES[size]} flex-col overflow-hidden rounded-t-[26px] border border-line bg-surface shadow-[var(--shadow-pop)] sm:rounded-[26px]`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 pb-4 pt-5 sm:px-7">
          <div className="min-w-0">
            {breadcrumb ? <div className="eyebrow mb-1.5">{breadcrumb}</div> : null}
            <h2 className="font-display text-[24px] font-semibold leading-tight text-ink">{title}</h2>
            {description ? <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{description}</p> : null}
          </div>
          <button
            data-modal-close
            onClick={onClose}
            className="focus-ring -mr-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink"
            aria-label={t('Close dialog')}
          >
            <X size={18} />
          </button>
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto px-6 py-5 sm:px-7">{children}</div>
        {footer ? <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line bg-surface-2/70 px-6 py-4 sm:px-7">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}
