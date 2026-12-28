import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';

const TOOLTIP_WIDTH = 264;
const VIEWPORT_MARGIN = 10;

/**
 * Info tooltip rendered in a body-level portal with fixed positioning.
 * Portaling avoids clipping inside horizontal-scroll table wrappers, cards with
 * overflow hidden, and sticky headers, and keeps the bubble above every layer.
 */
export function Hint({ text, className = '' }: { text: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ left: number; top: number; placement: 'top' | 'bottom' } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const tooltipId = useId();

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const half = Math.min(TOOLTIP_WIDTH, window.innerWidth - VIEWPORT_MARGIN * 2) / 2;
    const left = Math.min(window.innerWidth - VIEWPORT_MARGIN - half, Math.max(VIEWPORT_MARGIN + half, rect.left + rect.width / 2));
    // Prefer above the trigger; flip below when there isn't enough room.
    const placement: 'top' | 'bottom' = rect.top < 150 ? 'bottom' : 'top';
    setCoords({ left, top: placement === 'top' ? rect.top - 8 : rect.bottom + 8, placement });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    // Capture-phase scroll catches scrolling inside the table wrapper as well as the page.
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) setCoords(null);
  }, [open]);

  const tooltip =
    open && coords
      ? createPortal(
          <div
            id={tooltipId}
            role="tooltip"
            className="pointer-events-none fixed z-[300] rounded-xl border border-white/10 bg-contrast px-3 py-2.5 text-left text-[11.5px] font-normal leading-relaxed text-contrast-text shadow-[var(--shadow-pop)] animate-fade-in"
            style={{
              left: coords.left,
              top: coords.top,
              width: 'max-content',
              maxWidth: `min(${TOOLTIP_WIDTH}px, calc(100vw - ${VIEWPORT_MARGIN * 2}px))`,
              transform: coords.placement === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
            }}
          >
            {text}
          </div>,
          document.body,
        )
      : null;

  return (
    <span className={`relative inline-flex ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={text}
        aria-describedby={open ? tooltipId : undefined}
        className="focus-ring grid h-5 w-5 place-items-center rounded-full text-muted-2 transition hover:text-ink"
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse' || event.pointerType === 'pen') setOpen(true);
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse' || event.pointerType === 'pen') setOpen(false);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        onPointerDown={(event) => {
          // Touch devices have no hover: tapping opens the bubble until focus moves away.
          if (event.pointerType !== 'mouse') setOpen(true);
        }}
      >
        <Info size={13} strokeWidth={1.9} />
      </button>
      {tooltip}
    </span>
  );
}

interface PanelProps {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
}

export function Panel({ title, subtitle, action, children, className = '', bodyClassName = '', id }: PanelProps) {
  return (
    <section id={id} className={`card overflow-hidden ${className}`}>
      {title || action ? (
        <header className="flex flex-wrap items-start justify-between gap-3 px-5 pb-1 pt-5 sm:px-6 sm:pt-6">
          <div className="min-w-0">
            {title ? <h2 className="font-display text-[19px] font-semibold leading-tight text-ink">{title}</h2> : null}
            {subtitle ? <div className="mt-1 text-[12.5px] leading-relaxed text-muted">{subtitle}</div> : null}
          </div>
          {action ? <div className="flex shrink-0 items-center gap-2">{action}</div> : null}
        </header>
      ) : null}
      <div className={`px-5 pb-5 pt-4 sm:px-6 sm:pb-6 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

export function CostChip({ cached, cost, cachedAtLabel, loading }: { cached?: boolean; cost?: number; cachedAtLabel?: string; loading?: boolean }) {
  const { t } = useI18n();
  if (loading) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-1 font-mono text-[10px] text-muted">
        <span className="h-1.5 w-1.5 animate-gentle-pulse rounded-full bg-sky" />
        {t('live API')}
      </span>
    );
  }
  if (cached) {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-1 font-mono text-[10px] text-muted"
        title={cachedAtLabel ? t('Served from local cache · {time}', { time: cachedAtLabel }) : t('Served from local cache')}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-good" />
        {t('cached')}{cachedAtLabel ? ` · ${cachedAtLabel}` : ''}
      </span>
    );
  }
  if (typeof cost === 'number') {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-1 font-mono text-[10px] text-muted"
        title={t('Actual DataForSEO cost of this request, in USD')}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-lime-2" />
        {t('live')} · ${cost < 0.01 ? cost.toFixed(4) : cost.toFixed(3)}
      </span>
    );
  }
  return null;
}

export function SectionNote({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <p className={`text-[12px] leading-relaxed text-muted ${className}`}>{children}</p>;
}
