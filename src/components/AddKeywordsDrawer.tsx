import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ListPlus, X } from 'lucide-react';
import type { KeywordList } from '../../shared/types';
import { api, ApiClientError } from '../lib/api';
import { parseBulkInput } from '../lib/keywords';
import { useToast } from './Toast';

interface AddKeywordsDrawerProps {
  open: boolean;
  onClose: () => void;
  list: KeywordList;
}

export function AddKeywordsDrawer({ open, onClose, list }: AddKeywordsDrawerProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (open) setText('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => textareaRef.current?.focus(), 30);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(timer);
      previousFocus?.focus?.();
    };
  }, [open]);

  const existing = useMemo(() => new Set(list.keywords.map((keyword) => keyword.toLowerCase())), [list.keywords]);
  const remaining = Math.max(0, 100 - list.keywords.length);
  const parsed = useMemo(() => parseBulkInput(text, 100), [text]);
  const newKeywords = useMemo(
    () => parsed.keywords.filter((keyword) => !existing.has(keyword.toLowerCase())),
    [parsed.keywords, existing],
  );
  const duplicateCount = parsed.keywords.length - newKeywords.length;
  const tooMany = newKeywords.length > remaining;

  const mutation = useMutation({
    mutationFn: (keywords: string[]) => api.addToList(list.id, keywords),
    onSuccess: (data, submitted) => {
      queryClient.setQueryData(['list', list.id], { list: data.list });
      queryClient.invalidateQueries({ queryKey: ['lists'] });
      queryClient.invalidateQueries({ queryKey: ['status'] });
      queryClient.invalidateQueries({ queryKey: ['tracked-domains'] });
      toast(`Added ${submitted.length} keyword${submitted.length === 1 ? '' : 's'} to “${data.list.name}”.`, 'success');
      onClose();
    },
    onError: (error) => toast(error instanceof ApiClientError ? error.message : 'Could not add keywords.', 'error'),
  });

  if (!open) return null;

  const canSubmit = newKeywords.length > 0 && !tooMany && remaining > 0 && !mutation.isPending;
  const submit = () => {
    if (canSubmit) mutation.mutate(newKeywords);
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex justify-end" role="presentation">
      <div
        className="animate-fade-in absolute inset-0 bg-black/55 backdrop-blur-[3px]"
        onClick={() => {
          if (!mutation.isPending) onClose();
        }}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Quick add keywords"
        className="animate-slide-in-right relative flex h-full w-full max-w-[470px] flex-col border-l border-line bg-surface shadow-[var(--shadow-pop)]"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 pb-4 pt-5 sm:px-6">
          <div className="min-w-0">
            <div className="eyebrow mb-1.5">Keyword list</div>
            <h2 className="font-display text-[24px] font-semibold leading-tight text-ink">Quick add keywords</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
              Add keywords to <span className="font-semibold text-ink-2">“{list.name}”</span>. {remaining} slot{remaining === 1 ? '' : 's'} left.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={mutation.isPending}
            className="focus-ring -mr-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink disabled:opacity-40"
            aria-label="Close quick add drawer"
          >
            <X size={18} />
          </button>
        </header>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <div className="scroll-thin flex-1 overflow-y-auto px-5 py-5 sm:px-6">
            <label htmlFor="quick-add-keywords" className="label">
              Keywords
            </label>
            <textarea
              id="quick-add-keywords"
              ref={textareaRef}
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                  event.preventDefault();
                  submit();
                }
              }}
              rows={10}
              spellCheck={false}
              placeholder={'keyword research\nseo keyword research tool\nhow to do keyword research'}
              className="scroll-thin w-full resize-y rounded-2xl border border-line bg-input-bg px-4 py-3.5 text-[14px] leading-relaxed text-ink outline-none transition placeholder:text-muted-2 focus:border-ink focus:ring-[3px] focus:ring-ink/8"
            />
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted-2">
              Paste one keyword per line or separate with commas. Duplicates are skipped automatically; metrics for the updated list load automatically.
            </p>

            {text.trim() && parsed.error ? (
              <p className="mt-3 flex items-start gap-2 rounded-xl border border-amber/35 bg-amber/10 px-3 py-2 text-[11.5px] leading-relaxed text-warn-text">
                <AlertTriangle size={13} className="mt-0.5 shrink-0" /> {parsed.error}
              </p>
            ) : null}

            {text.trim() ? (
              <div className="mt-4 rounded-2xl border border-line bg-surface-2/60 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                  <span className="font-semibold text-ink">
                    {newKeywords.length} new keyword{newKeywords.length === 1 ? '' : 's'}
                  </span>
                  {duplicateCount > 0 ? (
                    <span className="text-muted-2">
                      {duplicateCount} duplicate{duplicateCount === 1 ? '' : 's'} skipped
                    </span>
                  ) : null}
                </div>
                {newKeywords.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {newKeywords.slice(0, 16).map((keyword) => (
                      <span
                        key={keyword}
                        className="max-w-full break-words rounded-lg border border-line bg-surface px-2 py-1 text-[11px] text-muted [overflow-wrap:anywhere]"
                        title={keyword}
                      >
                        {keyword}
                      </span>
                    ))}
                    {newKeywords.length > 16 ? (
                      <span className="rounded-lg px-1.5 py-1 font-mono text-[10.5px] text-muted-2">+{newKeywords.length - 16} more</span>
                    ) : null}
                  </div>
                ) : (
                  <p className="mt-1.5 text-[11.5px] text-muted">All parsed keywords are already in this list.</p>
                )}
                {tooMany ? (
                  <p className="mt-2.5 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-bad">
                    <AlertTriangle size={13} className="mt-0.5 shrink-0" /> Only {remaining} slot{remaining === 1 ? '' : 's'} left — remove {newKeywords.length - remaining} keyword{newKeywords.length - remaining === 1 ? '' : 's'} or split them into batches.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          <footer className="flex items-center justify-between gap-2.5 border-t border-line bg-surface-2/70 px-5 py-4 sm:px-6">
            <span className="text-[11px] text-muted-2">
              {remaining} slot{remaining === 1 ? '' : 's'} left
            </span>
            <div className="flex items-center gap-2">
              <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={mutation.isPending}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={!canSubmit}>
                <ListPlus size={14} />
                {mutation.isPending ? 'Adding…' : `Add ${newKeywords.length || ''} keyword${newKeywords.length === 1 ? '' : 's'}`}
              </button>
            </div>
          </footer>
        </form>
      </aside>
    </div>,
    document.body,
  );
}
