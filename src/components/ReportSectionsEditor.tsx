import React, { useState } from 'react';
import { GripVertical } from 'lucide-react';
import type { ReportSectionId } from '../../shared/types';
import { useI18n } from '../i18n/I18nProvider';

export const REPORT_SECTION_OPTIONS: Array<{ id: ReportSectionId; label: string; description: string }> = [
  { id: 'summary', label: 'Summary', description: 'KPI cards and tracked-domain snapshot' },
  { id: 'positions', label: 'Organic positions', description: 'Tracked domain positions for the selected keywords' },
  { id: 'keywords', label: 'Keyword table', description: 'Volume, difficulty, CPC, intent, trend, and SERP features' },
  { id: 'notes', label: 'Notes & recommendations', description: 'Your plain-text notes for the client' },
];

export const DEFAULT_REPORT_SECTION_ORDER: ReportSectionId[] = ['summary', 'positions', 'keywords', 'notes'];

export function defaultReportSections(hasTargetDomain: boolean): ReportSectionId[] {
  return hasTargetDomain ? ['summary', 'positions', 'keywords', 'notes'] : ['summary', 'keywords', 'notes'];
}

interface ReportSectionsEditorProps {
  sections: ReportSectionId[];
  order: ReportSectionId[];
  hasPositions: boolean;
  onToggle: (id: ReportSectionId) => void;
  onReorder: (next: ReportSectionId[]) => void;
}

export function ReportSectionsEditor({ sections, order, hasPositions, onToggle, onReorder }: ReportSectionsEditorProps) {
  const { t } = useI18n();
  const [draggedId, setDraggedId] = useState<ReportSectionId | null>(null);
  const [dragOverId, setDragOverId] = useState<ReportSectionId | null>(null);

  const moveSection = (from: ReportSectionId, to: ReportSectionId) => {
    if (from === to) return;
    const fromIndex = order.indexOf(from);
    const toIndex = order.indexOf(to);
    if (fromIndex < 0 || toIndex < 0) return;
    const next = [...order];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    onReorder(next);
  };

  const moveByKeyboard = (id: ReportSectionId, delta: -1 | 1) => {
    const index = order.indexOf(id);
    const nextIndex = index + delta;
    if (index < 0 || nextIndex < 0 || nextIndex >= order.length) return;
    const next = [...order];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    onReorder(next);
  };

  return (
    <fieldset>
      <legend className="label">{t('Sections')}</legend>
      <p className="mt-1 text-[11px] leading-relaxed text-muted-2">{t('Drag the handle to change the order of sections in the report.')}</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {order.map((id) => {
          const option = REPORT_SECTION_OPTIONS.find((entry) => entry.id === id);
          if (!option) return null;
          const disabled = id === 'positions' && !hasPositions;
          const checked = sections.includes(id);
          const isDragging = draggedId === id;
          const isOver = dragOverId === id && draggedId !== id;
          return (
            <label
              key={id}
              onDragOver={(event) => {
                if (!draggedId || disabled) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                setDragOverId(id);
              }}
              onDragLeave={() => {
                if (dragOverId === id) setDragOverId(null);
              }}
              onDrop={(event) => {
                event.preventDefault();
                const from = (draggedId || event.dataTransfer.getData('text/plain')) as ReportSectionId;
                if (from && from !== id) moveSection(from, id);
                setDraggedId(null);
                setDragOverId(null);
              }}
              className={`flex items-start gap-2.5 rounded-2xl border px-3 py-3 transition ${
                disabled
                  ? 'cursor-not-allowed border-line/60 bg-surface-2/30 opacity-55'
                  : isOver
                    ? 'border-lime/70 bg-surface-2/70 ring-2 ring-lime/25'
                    : 'cursor-pointer border-line bg-surface-2/45 hover:border-line-strong'
              } ${isDragging ? 'opacity-55' : ''}`}
            >
              <span
                role="button"
                tabIndex={disabled ? -1 : 0}
                draggable={!disabled}
                data-section-drag-handle={id}
                aria-label={t('Drag to reorder section')}
                title={t('Drag to reorder')}
                onDragStart={(event) => {
                  if (disabled) return;
                  setDraggedId(id);
                  event.dataTransfer.effectAllowed = 'move';
                  event.dataTransfer.setData('text/plain', id);
                  const card = event.currentTarget.closest('label');
                  if (card) event.dataTransfer.setDragImage(card, 24, 24);
                }}
                onDragEnd={() => {
                  setDraggedId(null);
                  setDragOverId(null);
                }}
                onKeyDown={(event) => {
                  if (disabled) return;
                  if (event.key === 'ArrowUp') {
                    event.preventDefault();
                    moveByKeyboard(id, -1);
                  } else if (event.key === 'ArrowDown') {
                    event.preventDefault();
                    moveByKeyboard(id, 1);
                  }
                }}
                className={`focus-ring mt-0.5 inline-flex h-5 w-4 shrink-0 items-center justify-center rounded text-muted-2 transition hover:text-ink ${
                  disabled ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'
                }`}
              >
                <GripVertical size={15} />
              </span>
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--color-lime)]"
                checked={checked}
                disabled={disabled}
                onChange={() => onToggle(option.id)}
              />
              <span className="min-w-0">
                <span className="block text-[12.5px] font-semibold text-ink">{t(option.label)}</span>
                <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">
                  {disabled ? t('Set a tracked domain on this list to include positions.') : t(option.description)}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      {!sections.length ? <p className="mt-1.5 text-[11px] text-bad">{t('Choose at least one section.')}</p> : null}
    </fieldset>
  );
}
