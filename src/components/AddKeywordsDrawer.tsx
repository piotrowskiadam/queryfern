import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, ListPlus, Pencil, Trash2, X } from 'lucide-react';
import type { KeywordList } from '../../shared/types';
import { api, ApiClientError } from '../lib/api';
import { parseBulkInput } from '../lib/keywords';
import { useToast } from './Toast';
import { useI18n } from '../i18n/I18nProvider';

interface AddKeywordsDrawerProps {
  open: boolean;
  onClose: () => void;
  list: KeywordList;
}

export function AddKeywordsDrawer({ open, onClose, list }: AddKeywordsDrawerProps) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [text, setText] = useState('');
  const [editingKeyword, setEditingKeyword] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [flashKeyword, setFlashKeyword] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  const flashTimer = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    setText('');
    setEditingKeyword(null);
    setEditText('');
    setEditError(null);
    setFlashKeyword(null);
  }, [open]);

  useEffect(() => {
    return () => {
      if (flashTimer.current) window.clearTimeout(flashTimer.current);
    };
  }, []);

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

  const syncList = (nextList: KeywordList) => {
    queryClient.setQueryData(['list', list.id], { list: nextList });
    queryClient.invalidateQueries({ queryKey: ['lists'] });
    queryClient.invalidateQueries({ queryKey: ['status'] });
    queryClient.invalidateQueries({ queryKey: ['tracked-domains'] });
  };

  const addMutation = useMutation({
    mutationFn: (keywords: string[]) => api.addToList(list.id, keywords),
    onSuccess: (data, submitted) => {
      syncList(data.list);
      toast(t('Added {count} keyword(s) to “{name}”.', { count: submitted.length, name: data.list.name }), 'success');
      onClose();
    },
    onError: (error) => toast(error instanceof ApiClientError ? error.message : t('Could not add keywords.'), 'error'),
  });

  const removeMutation = useMutation({
    mutationFn: (keyword: string) => api.removeFromList(list.id, [keyword]),
    onSuccess: (result, keyword) => {
      syncList(result.list);
      if (editingKeyword?.toLowerCase() === keyword.toLowerCase()) cancelEdit();
      toast(t('Removed “{keyword}” from the list.', { keyword }), 'success');
    },
    onError: (error) => toast(error instanceof ApiClientError ? error.message : t('Could not remove the keyword.'), 'error'),
  });

  const renameMutation = useMutation({
    mutationFn: (payload: { from: string; to: string }) => api.renameKeyword(list.id, payload.from, payload.to),
    onSuccess: (result, payload) => {
      syncList(result.list);
      cancelEdit();
      setFlashKeyword(payload.to);
      if (flashTimer.current) window.clearTimeout(flashTimer.current);
      flashTimer.current = window.setTimeout(() => setFlashKeyword(null), 1100);
      toast(t('Renamed keyword to “{keyword}”.', { keyword: payload.to }), 'success');
    },
    onError: (error) => {
      const message = error instanceof ApiClientError ? error.message : t('Could not rename the keyword.');
      setEditError(message);
      toast(message, 'error');
    },
  });

  function cancelEdit() {
    setEditingKeyword(null);
    setEditText('');
    setEditError(null);
  }

  function startEdit(keyword: string) {
    setEditingKeyword(keyword);
    setEditText(keyword);
    setEditError(null);
    window.setTimeout(() => {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    }, 20);
  }

  function saveEdit() {
    if (!editingKeyword) return;
    const next = editText.replace(/\s+/g, ' ').trim();
    if (!next) {
      setEditError(t('Enter a new keyword.'));
      return;
    }
    if (next.length > 120) {
      setEditError(t('Keywords must be 120 characters or fewer.'));
      return;
    }
    if (next === editingKeyword) {
      cancelEdit();
      return;
    }
    renameMutation.mutate({ from: editingKeyword, to: next });
  }

  if (!open) return null;

  const busy = addMutation.isPending || removeMutation.isPending || renameMutation.isPending;
  const canSubmit = newKeywords.length > 0 && !tooMany && remaining > 0 && !busy;
  const submit = () => {
    if (canSubmit) addMutation.mutate(newKeywords);
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex justify-end" role="presentation">
      <div
        className="animate-fade-in absolute inset-0 bg-black/55 backdrop-blur-[3px]"
        onClick={() => {
          if (!busy) onClose();
        }}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t('Quick add and edit keywords')}
        className="animate-slide-in-right relative flex h-full w-full max-w-[470px] flex-col border-l border-line bg-surface shadow-[var(--shadow-pop)]"
      >
        <header className="flex items-start justify-between gap-3 border-b border-line px-5 pb-4 pt-5 sm:px-6">
          <div className="min-w-0">
            <div className="eyebrow mb-1.5">{t('Keyword list')}</div>
            <h2 className="font-display text-[24px] font-semibold leading-tight text-ink">{t('Quick add & edit keywords')}</h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
              {t('Add or edit keywords in')} <span className="font-semibold text-ink-2">“{list.name}”</span>. {remaining} {remaining === 1 ? t('slot left') : t('slots left')}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="focus-ring -mr-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface-2 hover:text-ink disabled:opacity-40"
            aria-label={t('Close quick add drawer')}
          >
            <X size={18} />
          </button>
        </header>

        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          <label htmlFor="quick-add-keywords" className="label">
            {t('Add new keywords')}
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
            rows={5}
            spellCheck={false}
            placeholder={'keyword research\nseo keyword research tool\nhow to do keyword research'}
            className="scroll-thin w-full resize-y rounded-2xl border border-line bg-input-bg px-4 py-3 text-[13.5px] leading-relaxed text-ink outline-none transition placeholder:text-muted-2 focus:border-ink focus:ring-[3px] focus:ring-ink/8"
          />
          <p className="mt-2 text-[11.5px] leading-relaxed text-muted-2">
            {t('Paste one keyword per line or separate with commas. Duplicates are skipped automatically; metrics for the updated list load automatically.')}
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
                  {newKeywords.length} {newKeywords.length === 1 ? t('new keyword') : t('new keywords')}
                </span>
                {duplicateCount > 0 ? (
                  <span className="text-muted-2">
                    {duplicateCount} {duplicateCount === 1 ? t('duplicate skipped') : t('duplicates skipped')}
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
                    <span className="rounded-lg px-1.5 py-1 font-mono text-[10.5px] text-muted-2">+{newKeywords.length - 16} {t('more')}</span>
                  ) : null}
                </div>
              ) : (
                <p className="mt-1.5 text-[11.5px] text-muted">{t('All parsed keywords are already in this list.')}</p>
              )}
              {tooMany ? (
                <p className="mt-2.5 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-bad">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" /> Only {remaining} slot{remaining === 1 ? '' : 's'} left — remove {newKeywords.length - remaining} keyword{newKeywords.length - remaining === 1 ? '' : 's'} or split them into batches.
                </p>
              ) : null}
            </div>
          ) : null}

          <section className="mt-6 border-t border-line pt-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[13px] font-semibold text-ink">{t('In this list')}</h3>
              <span className="text-[11px] text-muted-2">
                {list.keywords.length} {list.keywords.length === 1 ? t('keyword') : t('keywords')}
              </span>
            </div>
            {list.keywords.length === 0 ? (
              <p className="mt-2 text-[12px] text-muted">{t('No keywords yet — add some above.')}</p>
            ) : (
              <div className="mt-2.5 space-y-1.5">
                {list.keywords.map((keyword) => {
                  const editing = editingKeyword === keyword;
                  return (
                    <div
                      key={keyword}
                      className={`flex items-start gap-2 rounded-xl border border-line bg-surface-2/50 px-2.5 py-2 ${
                        flashKeyword === keyword ? 'animate-row-confirm' : ''
                      }`}
                    >
                      {editing ? (
                        <>
                          <input
                            ref={editInputRef}
                            value={editText}
                            onChange={(event) => {
                              setEditText(event.target.value);
                              if (editError) setEditError(null);
                            }}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.preventDefault();
                                saveEdit();
                              } else if (event.key === 'Escape') {
                                event.preventDefault();
                                event.stopPropagation();
                                cancelEdit();
                              }
                            }}
                            maxLength={120}
                            aria-label={`Edit ${keyword}`}
                            className="input input-sm min-w-0 flex-1"
                          />
                          <button
                            type="button"
                            onClick={saveEdit}
                            disabled={busy || !editText.trim()}
                            className="focus-ring grid h-7 w-7 shrink-0 place-items-center rounded-full bg-lime text-on-accent transition hover:brightness-95 disabled:opacity-40"
                            aria-label={`Save ${keyword}`}
                            title={t('Save keyword')}
                          >
                            <Check size={13} strokeWidth={2.4} />
                          </button>
                          <button
                            type="button"
                            onClick={cancelEdit}
                            disabled={renameMutation.isPending}
                            className="focus-ring grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface hover:text-ink disabled:opacity-40"
                            aria-label={t('Cancel editing')}
                            title={t('Cancel')}
                          >
                            <X size={13} strokeWidth={2.2} />
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="min-w-0 flex-1 break-words pt-1 text-[12.5px] font-medium text-ink-2 [overflow-wrap:anywhere]">
                            {keyword}
                          </span>
                          <button
                            type="button"
                            onClick={() => startEdit(keyword)}
                            disabled={busy}
                            className="focus-ring grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted transition hover:bg-surface hover:text-ink disabled:opacity-40"
                            aria-label={`Edit ${keyword}`}
                            title={t('Edit keyword')}
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeMutation.mutate(keyword)}
                            disabled={busy}
                            className="focus-ring grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted transition hover:bg-danger-hover hover:text-bad disabled:opacity-40"
                            aria-label={`Remove ${keyword} from list`}
                            title={t('Remove from list')}
                          >
                            <Trash2 size={13} />
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {editError ? <p className="mt-2 text-[11.5px] font-medium text-bad">{editError}</p> : null}
          </section>
        </div>

        <footer className="flex items-center justify-between gap-2.5 border-t border-line bg-surface-2/70 px-5 py-4 sm:px-6">
          <span className="text-[11px] text-muted-2">
            {remaining} {remaining === 1 ? t('slot left') : t('slots left')}
          </span>
          <div className="flex items-center gap-2">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>
              {t('Cancel')}
            </button>
            <button type="button" className="btn btn-primary btn-sm" disabled={!canSubmit} onClick={submit}>
              <ListPlus size={14} />
              {addMutation.isPending ? t('Adding…') : t('Add {count} keyword(s)', { count: newKeywords.length })}
            </button>
          </div>
        </footer>
      </aside>
    </div>,
    document.body,
  );
}
