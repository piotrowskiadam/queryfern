import crypto from 'node:crypto';
import type { AgencyDatabase } from './db';

export function writeAudit(
  db: AgencyDatabase,
  input: {
    workspaceId: string;
    userId?: string | null;
    action: string;
    entityType?: string | null;
    entityId?: string | null;
    metadata?: Record<string, unknown> | null;
  },
): void {
  try {
    db.prepare(
      `INSERT INTO audit_log (id, workspace_id, user_id, action, entity_type, entity_id, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      `aud_${crypto.randomBytes(8).toString('hex')}`,
      input.workspaceId,
      input.userId ?? null,
      input.action,
      input.entityType ?? null,
      input.entityId ?? null,
      input.metadata ? JSON.stringify(input.metadata) : null,
      new Date().toISOString(),
    );
  } catch (error) {
    // Audit logging must never break the primary action; surface it to server logs instead.
    console.error('[queryfern-agency] Could not write audit entry:', error);
  }
}
