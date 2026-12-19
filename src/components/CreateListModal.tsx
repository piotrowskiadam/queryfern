import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { FolderPlus } from 'lucide-react';
import { api, ApiClientError } from '../lib/api';
import { parseBulkInput } from '../lib/keywords';
import { Modal } from './Modal';
import { useToast } from './Toast';

export function CreateListModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [keywordsText, setKeywordsText] = useState('');
  const [targetDomain, setTargetDomain] = useState('');
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { toast } = useToast();
  const parsed = useMemo(() => parseBulkInput(keywordsText), [keywordsText]);

  useEffect(() => {
    if (open) {
      setName('');
      setDescription('');
      setKeywordsText('');
      setTargetDomain('');
    }
  }, [open]);

  const mutation = useMutation({
    mutationFn: () => api.createList({ name, description, keywords: parsed.keywords, targetDomain: targetDomain.trim() || undefined }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['lists'] });
      queryClient.invalidateQueries({ queryKey: ['status'] });
      queryClient.invalidateQueries({ queryKey: ['tracked-domains'] });
      toast(`Created “${data.list.name}”.`, 'success');
      onClose();
      navigate(`/lists/${data.list.id}`);
    },
    onError: (error) => {
      toast(error instanceof ApiClientError ? error.message : 'Could not create the list.', 'error');
    },
  });

  const canSubmit = name.trim().length > 0 && keywordsText.trim().length === 0 ? true : name.trim().length > 0 && parsed.keywords.length > 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New keyword list"
      description="Group keywords around a project, client, or content sprint. Metrics are not fetched until you ask for them."
      breadcrumb="Keyword lists"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" disabled={!canSubmit || mutation.isPending} onClick={() => mutation.mutate()}>
            <FolderPlus size={16} />
            {mutation.isPending ? 'Creating…' : 'Create list'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="label" htmlFor="create-list-name">
            List name
          </label>
          <input
            id="create-list-name"
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Q1 content roadmap"
            maxLength={80}
          />
        </div>
        <div>
          <label className="label" htmlFor="create-list-description">
            Description <span className="font-normal text-muted-2">(optional)</span>
          </label>
          <input
            id="create-list-description"
            className="input"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="A short note about this list"
            maxLength={240}
          />
        </div>
        <div>
          <label className="label" htmlFor="create-list-domain">
            Your domain to track <span className="font-normal text-muted-2">(optional)</span>
          </label>
          <input
            id="create-list-domain"
            className="input"
            value={targetDomain}
            onChange={(event) => setTargetDomain(event.target.value)}
            placeholder="https://yourdomain.com/"
            spellCheck={false}
            autoComplete="off"
          />
          <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
            We&apos;ll check this domain&apos;s organic positions for the list&apos;s keywords and highlight its results in SERP overview. Subdomains are included.
          </p>
        </div>
        <div>
          <label className="label" htmlFor="create-list-keywords">
            Seed keywords <span className="font-normal text-muted-2">(optional — one per line)</span>
          </label>
          <textarea
            id="create-list-keywords"
            value={keywordsText}
            onChange={(event) => setKeywordsText(event.target.value)}
            rows={5}
            spellCheck={false}
            placeholder={'keyword research\nseo keyword research tool\nhow to do keyword research'}
            className="scroll-thin w-full resize-y rounded-2xl border border-line bg-input-bg px-4 py-3 text-[13.5px] leading-relaxed outline-none transition placeholder:text-muted-2 focus:border-ink focus:ring-[3px] focus:ring-ink/8"
          />
          <p className="mt-2 text-[11.5px] text-muted">
            {keywordsText.trim() ? `${parsed.keywords.length} valid keyword${parsed.keywords.length === 1 ? '' : 's'} · ` : ''}Up to 100 per list. You can add more later.
          </p>
        </div>
      </div>
    </Modal>
  );
}
