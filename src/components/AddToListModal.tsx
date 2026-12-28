import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FolderPlus, ListPlus, Plus } from 'lucide-react';
import { api, ApiClientError } from '../lib/api';
import { useLists } from '../lib/hooks';
import { Modal } from './Modal';
import { useToast } from './Toast';
import { useI18n } from '../i18n/I18nProvider';

interface AddToListModalProps {
  open: boolean;
  onClose: () => void;
  keywords: string[];
}

export function AddToListModal({ open, onClose, keywords }: AddToListModalProps) {
  const { t } = useI18n();
  const listsQuery = useLists();
  const lists = listsQuery.data?.lists || [];
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [selectedId, setSelectedId] = useState<string>('');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!open) return;
    if (lists.length) {
      if (!selectedId || !lists.some((list) => list.id === selectedId)) {
        setSelectedId(lists[0].id);
      }
      setCreating(false);
    } else {
      setCreating(true);
    }
    setName('');
    setDescription('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, listsQuery.data]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (creating) {
        return api.createList({ name, description, keywords });
      }
      return api.addToList(selectedId, keywords);
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['lists'] });
      queryClient.invalidateQueries({ queryKey: ['list', data.list.id] });
      queryClient.invalidateQueries({ queryKey: ['status'] });
      queryClient.invalidateQueries({ queryKey: ['tracked-domains'] });
      toast(t('Added {count} keyword(s) to “{name}”.', { count: keywords.length, name: data.list.name }), 'success');
      onClose();
    },
    onError: (error) => {
      toast(error instanceof ApiClientError ? error.message : t('Could not add keywords to the list.'), 'error');
    },
  });

  const canSubmit = creating ? name.trim().length > 0 : Boolean(selectedId);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={keywords.length === 1 ? t('Add keyword to a list') : t('Add {count} keywords to a list', { count: keywords.length })}
      description={
        keywords.length <= 4
          ? keywords.map((keyword) => `“${keyword}”`).join(', ')
          : t('{list} and {count} more', { list: keywords.slice(0, 3).map((keyword) => `“${keyword}”`).join(', '), count: keywords.length - 3 })
      }
      breadcrumb={t('Keyword lists')}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            {t('Cancel')}
          </button>
          <button type="button" className="btn btn-primary" disabled={!canSubmit || mutation.isPending} onClick={() => mutation.mutate()}>
            {creating ? <FolderPlus size={16} /> : <ListPlus size={16} />}
            {mutation.isPending ? t('Saving…') : creating ? t('Create list & add') : t('Add to list')}
          </button>
        </>
      }
    >
      {lists.length > 0 && !creating ? (
        <div className="space-y-2">
          <div className="label">{t('Choose a list')}</div>
          <div className="scroll-thin max-h-[260px] space-y-2 overflow-y-auto pr-1">
            {lists.map((list) => {
              const active = selectedId === list.id;
              return (
                <button
                  key={list.id}
                  type="button"
                  onClick={() => setSelectedId(list.id)}
                  className={`focus-ring flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition ${
                    active ? 'border-ink bg-lime/20' : 'border-line bg-elevated hover:border-line-strong'
                  }`}
                >
                  <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${active ? 'border-ink bg-contrast text-lime' : 'border-line-strong bg-elevated'}`}>
                    {active ? <span className="h-2 w-2 rounded-full bg-lime" /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-semibold text-ink">{list.name}</span>
                    <span className="mt-0.5 block truncate text-[11.5px] text-muted">
                      {list.keywordCount} {list.keywordCount === 1 ? t('keyword') : t('keywords')}
                      {list.description ? ` · ${list.description}` : ''}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="focus-ring mt-1 inline-flex items-center gap-1.5 rounded-lg px-1 py-1 text-[12.5px] font-semibold text-ink underline decoration-line-strong underline-offset-4 transition hover:decoration-ink"
          >
            <Plus size={14} /> {t('Create a new list instead')}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <label className="label" htmlFor="new-list-name">
              {t('List name')}
            </label>
            <input
              id="new-list-name"
              className="input"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('e.g. Content sprint — March')}
              maxLength={80}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && canSubmit && !mutation.isPending) mutation.mutate();
              }}
            />
          </div>
          <div>
            <label className="label" htmlFor="new-list-description">
              {t('Description')} <span className="font-normal text-muted-2">({t('optional')})</span>
            </label>
            <input
              id="new-list-description"
              className="input"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder={t('What is this list for?')}
              maxLength={240}
            />
          </div>
          <p className="rounded-xl border border-line bg-surface-2/70 px-3 py-2.5 text-[12px] leading-relaxed text-muted">
            {t('Lists are saved locally in Queryfern. Up to 100 keywords per list.')}
          </p>
          {lists.length > 0 ? (
            <button
              type="button"
              onClick={() => setCreating(false)}
              className="focus-ring text-[12.5px] font-semibold text-ink underline decoration-line-strong underline-offset-4 transition hover:decoration-ink"
            >
              {t('Back to existing lists')}
            </button>
          ) : null}
        </div>
      )}
    </Modal>
  );
}
