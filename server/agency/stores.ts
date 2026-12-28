import crypto from 'node:crypto';
import type { KeywordList, KeywordListSummary, TrackedDomain, UsageSummary } from '../../shared/types';
import type { AgencyDatabase } from './db';
import { withAgencyTransaction } from './db';
import type { ProjectStore, UsageStore } from '../storage/types';
import { AppError } from '../errors';
import { parseTargetDomain, sanitizeKeyword, sanitizeKeywords } from '../store';
import { writeAudit } from './audit';

interface ProjectRow {
  id: string;
  workspace_id: string;
  name: string;
  description: string;
  target_domain: string | null;
  created_at: string;
  updated_at: string;
}

function readProjectRow(db: AgencyDatabase, workspaceId: string, id: string): ProjectRow {
  const row = db
    .prepare('SELECT id, workspace_id, name, description, target_domain, created_at, updated_at FROM projects WHERE id = ? AND workspace_id = ?')
    .get(id, workspaceId) as ProjectRow | undefined;
  if (!row) throw new AppError(404, 'Keyword list not found.', 'LIST_NOT_FOUND');
  return row;
}

function readProject(db: AgencyDatabase, workspaceId: string, id: string): KeywordList {
  const row = readProjectRow(db, workspaceId, id);
  const keywords = db
    .prepare('SELECT keyword FROM project_keywords WHERE project_id = ? ORDER BY sort_order ASC, created_at ASC')
    .all(id) as Array<{ keyword: string }>;
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    keywords: keywords.map((entry) => entry.keyword),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    targetDomain: row.target_domain ?? null,
  };
}

function toSummary(list: KeywordList): KeywordListSummary {
  return {
    id: list.id,
    name: list.name,
    description: list.description,
    keywordCount: list.keywords.length,
    createdAt: list.createdAt,
    updatedAt: list.updatedAt,
    preview: list.keywords.slice(0, 4),
    targetDomain: list.targetDomain ?? null,
  };
}

function allProjects(db: AgencyDatabase, workspaceId: string): KeywordList[] {
  const rows = db
    .prepare('SELECT id FROM projects WHERE workspace_id = ? ORDER BY updated_at DESC, created_at DESC')
    .all(workspaceId) as Array<{ id: string }>;
  return rows.map((row) => readProject(db, workspaceId, row.id));
}

function isDuplicateName(db: AgencyDatabase, workspaceId: string, name: string, excludeId?: string): boolean {
  const rows = db.prepare('SELECT id, name FROM projects WHERE workspace_id = ?').all(workspaceId) as Array<{
    id: string;
    name: string;
  }>;
  const needle = name.trim().toLowerCase();
  return rows.some((row) => row.id !== excludeId && row.name.trim().toLowerCase() === needle);
}

function validateListName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (!name) throw new AppError(400, 'Give your list a name.', 'INVALID_LIST_NAME');
  if (name.length > 80) throw new AppError(400, 'List names must be 80 characters or fewer.', 'INVALID_LIST_NAME');
  return name;
}

export function createAgencyProjectStore(
  db: AgencyDatabase,
  workspaceId: string,
  userId: string | null,
): ProjectStore {
  return {
    listSummaries(): KeywordListSummary[] {
      return allProjects(db, workspaceId).map(toSummary);
    },

    allKeywordLists(): KeywordList[] {
      return allProjects(db, workspaceId);
    },

    touchKeywordLists(ids: string[], timestamp = new Date().toISOString()): void {
      if (!ids.length) return;
      const statement = db.prepare('UPDATE projects SET updated_at = ? WHERE id = ? AND workspace_id = ?');
      withAgencyTransaction(db, () => {
        for (const id of ids) statement.run(timestamp, id, workspaceId);
      });
    },

    getKeywordList(id: string): KeywordList {
      return readProject(db, workspaceId, id);
    },

    listTrackedDomainsForKeyword(rawKeyword: unknown): TrackedDomain[] {
      const needle = typeof rawKeyword === 'string' ? sanitizeKeyword(rawKeyword).toLowerCase() : '';
      if (!needle) return [];
      const rows = db
        .prepare(
          `SELECT p.id AS list_id, p.name AS list_name, p.target_domain AS domain
           FROM projects p
           JOIN project_keywords pk ON pk.project_id = p.id
           WHERE p.workspace_id = ? AND p.target_domain IS NOT NULL AND pk.keyword_key = ?
           ORDER BY p.updated_at DESC`,
        )
        .all(workspaceId, needle) as Array<{ list_id: string; list_name: string; domain: string }>;
      const seen = new Set<string>();
      const result: TrackedDomain[] = [];
      for (const row of rows) {
        const domainKey = row.domain.toLowerCase();
        if (seen.has(domainKey)) continue;
        seen.add(domainKey);
        result.push({ domain: row.domain, listId: row.list_id, listName: row.list_name });
      }
      return result;
    },

    createKeywordList(input): KeywordList {
      const name = validateListName(input.name);
      const description = typeof input.description === 'string' ? input.description.trim().slice(0, 240) : '';
      const keywords = sanitizeKeywords(input.keywords).slice(0, 100);
      const targetDomain = parseTargetDomain(input.targetDomain);
      const id = `lst_${crypto.randomBytes(5).toString('hex')}`;
      const now = new Date().toISOString();
      withAgencyTransaction(db, () => {
        if (isDuplicateName(db, workspaceId, name)) {
          throw new AppError(409, `A list named “${name}” already exists.`, 'LIST_NAME_EXISTS');
        }
        db.prepare(
          `INSERT INTO projects (id, workspace_id, name, description, target_domain, created_by, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(id, workspaceId, name, description, targetDomain, userId, now, now);
        const insertKeyword = db.prepare(
          `INSERT INTO project_keywords (project_id, keyword, keyword_key, sort_order, added_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        );
        keywords.forEach((keyword, index) => {
          insertKeyword.run(id, keyword, keyword.toLowerCase(), index, userId, now);
        });
        writeAudit(db, {
          workspaceId,
          userId,
          action: 'project.created',
          entityType: 'project',
          entityId: id,
        });
      });
      return readProject(db, workspaceId, id);
    },

    updateKeywordList(id, patch): KeywordList {
      const current = readProject(db, workspaceId, id);
      let nextName = current.name;
      if (patch.name !== undefined) {
        nextName = validateListName(patch.name);
        if (isDuplicateName(db, workspaceId, nextName, id)) {
          throw new AppError(409, `A list named “${nextName}” already exists.`, 'LIST_NAME_EXISTS');
        }
      }
      const nextDescription =
        patch.description !== undefined ? (typeof patch.description === 'string' ? patch.description.trim().slice(0, 240) : '') : current.description;
      const nextTargetDomain =
        patch.targetDomain !== undefined ? parseTargetDomain(patch.targetDomain) : current.targetDomain ?? null;
      const now = new Date().toISOString();
      db.prepare(
        'UPDATE projects SET name = ?, description = ?, target_domain = ?, updated_at = ? WHERE id = ? AND workspace_id = ?',
      ).run(nextName, nextDescription, nextTargetDomain, now, id, workspaceId);
      writeAudit(db, {
        workspaceId,
        userId,
        action: 'project.updated',
        entityType: 'project',
        entityId: id,
      });
      return readProject(db, workspaceId, id);
    },

    deleteKeywordList(id: string): void {
      const result = db.prepare('DELETE FROM projects WHERE id = ? AND workspace_id = ?').run(id, workspaceId);
      if (Number(result.changes) === 0) throw new AppError(404, 'Keyword list not found.', 'LIST_NOT_FOUND');
      writeAudit(db, {
        workspaceId,
        userId,
        action: 'project.deleted',
        entityType: 'project',
        entityId: id,
      });
    },

    addKeywordsToList(id: string, rawKeywords: unknown): KeywordList {
      const incoming = sanitizeKeywords(rawKeywords);
      if (!incoming.length) throw new AppError(400, 'No valid keywords to add.', 'NO_KEYWORDS');
      withAgencyTransaction(db, () => {
        const list = readProject(db, workspaceId, id);
        const existing = new Set(list.keywords.map((keyword) => keyword.toLowerCase()));
        const maxOrderRow = db
          .prepare('SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM project_keywords WHERE project_id = ?')
          .get(id) as { max_order: number } | undefined;
        let nextOrder = Number(maxOrderRow?.max_order ?? -1) + 1;
        let added = 0;
        const now = new Date().toISOString();
        const insert = db.prepare(
          `INSERT INTO project_keywords (project_id, keyword, keyword_key, sort_order, added_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        );
        for (const keyword of incoming) {
          const key = keyword.toLowerCase();
          if (existing.has(key)) continue;
          if (list.keywords.length + added >= 100) {
            throw new AppError(400, 'Lists can hold up to 100 keywords.', 'LIST_LIMIT');
          }
          insert.run(id, keyword, key, nextOrder, userId, now);
          nextOrder += 1;
          existing.add(key);
          added += 1;
        }
        if (added > 0) {
          db.prepare('UPDATE projects SET updated_at = ? WHERE id = ? AND workspace_id = ?').run(now, id, workspaceId);
        }
      });
      return readProject(db, workspaceId, id);
    },

    removeKeywordsFromList(id: string, rawKeywords: unknown): KeywordList {
      const remove = new Set(sanitizeKeywords(rawKeywords).map((keyword) => keyword.toLowerCase()));
      if (!remove.size) return readProject(db, workspaceId, id);
      withAgencyTransaction(db, () => {
        const list = readProject(db, workspaceId, id);
        const removed = list.keywords.filter((keyword) => remove.has(keyword.toLowerCase()));
        if (!removed.length) return;
        const statement = db.prepare('DELETE FROM project_keywords WHERE project_id = ? AND keyword_key = ?');
        for (const keyword of removed) statement.run(id, keyword.toLowerCase());
        db.prepare('UPDATE projects SET updated_at = ? WHERE id = ? AND workspace_id = ?').run(
          new Date().toISOString(),
          id,
          workspaceId,
        );
      });
      return readProject(db, workspaceId, id);
    },

    renameKeywordInList(id: string, rawFrom: unknown, rawTo: unknown): KeywordList {
      const from = typeof rawFrom === 'string' ? sanitizeKeyword(rawFrom) : '';
      const to = typeof rawTo === 'string' ? sanitizeKeyword(rawTo) : '';
      if (!from) throw new AppError(400, 'Choose a keyword to edit.', 'NO_KEYWORD');
      if (!to) throw new AppError(400, 'Enter a new keyword.', 'INVALID_KEYWORD');
      if (to.length > 120) throw new AppError(400, 'Keywords must be 120 characters or fewer.', 'INVALID_KEYWORD');
      withAgencyTransaction(db, () => {
        const list = readProject(db, workspaceId, id);
        const index = list.keywords.findIndex((keyword) => keyword.toLowerCase() === from.toLowerCase());
        if (index < 0) throw new AppError(404, 'Keyword not found in this list.', 'KEYWORD_NOT_FOUND');
        if (list.keywords.some((keyword, position) => position !== index && keyword.toLowerCase() === to.toLowerCase())) {
          throw new AppError(409, `“${to}” is already in this list.`, 'KEYWORD_EXISTS');
        }
        if (list.keywords[index] === to) return;
        db.prepare('UPDATE project_keywords SET keyword = ?, keyword_key = ? WHERE project_id = ? AND keyword_key = ?').run(
          to,
          to.toLowerCase(),
          id,
          from.toLowerCase(),
        );
        db.prepare('UPDATE projects SET updated_at = ? WHERE id = ? AND workspace_id = ?').run(
          new Date().toISOString(),
          id,
          workspaceId,
        );
      });
      return readProject(db, workspaceId, id);
    },
  };
}

export function createAgencyUsageStore(db: AgencyDatabase, workspaceId: string): UsageStore {
  return {
    recordUsage(entry, userId = null): void {
      if (!entry.cost || entry.cost <= 0) return;
      db.prepare(
        `INSERT INTO usage_entries (id, workspace_id, user_id, endpoint, label, cost_usd, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        `use_${crypto.randomBytes(8).toString('hex')}`,
        workspaceId,
        userId,
        entry.endpoint,
        entry.label,
        Number(entry.cost.toFixed(6)),
        new Date().toISOString(),
      );
    },

    getMonthSpent(month = new Date().toISOString().slice(0, 7)): number {
      const row = db
        .prepare(
          `SELECT COALESCE(SUM(cost_usd), 0) AS total
           FROM usage_entries
           WHERE workspace_id = ? AND substr(created_at, 1, 7) = ?`,
        )
        .get(workspaceId, month) as { total?: number } | undefined;
      return Number(Number(row?.total || 0).toFixed(6));
    },

    getUsageSummary(): UsageSummary {
      const rows = db
        .prepare(
          `SELECT endpoint, label, cost_usd, created_at
           FROM usage_entries
           WHERE workspace_id = ?
           ORDER BY created_at DESC`,
        )
        .all(workspaceId) as Array<{ endpoint: string; label: string; cost_usd: number; created_at: string }>;
      const now = new Date();
      const today = now.toISOString().slice(0, 10);
      const month = now.toISOString().slice(0, 7);
      let total = 0;
      let todayTotal = 0;
      let monthTotal = 0;
      let monthCalls = 0;
      for (const row of rows) {
        total += row.cost_usd;
        if (row.created_at.startsWith(today)) todayTotal += row.cost_usd;
        if (row.created_at.startsWith(month)) {
          monthTotal += row.cost_usd;
          monthCalls += 1;
        }
      }
      return {
        today: Number(todayTotal.toFixed(6)),
        month: Number(monthTotal.toFixed(6)),
        total: Number(total.toFixed(6)),
        calls: rows.length,
        monthCalls,
        recent: rows.slice(0, 30).map((row) => ({
          ts: row.created_at,
          endpoint: row.endpoint,
          label: row.label,
          cost: row.cost_usd,
        })),
      };
    },
  };
}
