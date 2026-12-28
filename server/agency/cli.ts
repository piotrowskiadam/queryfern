import { openAgencyDatabase, withAgencyTransaction } from './db';
import { generateStrongTemporaryPassword, hashPassword } from './crypto';
import { findUserByEmail, getMembershipForUser, normalizeEmail } from './users';
import { writeAudit } from './audit';

async function main(): Promise<void> {
  const [command, rawEmail] = process.argv.slice(2);
  if (command !== 'reset-password' || !rawEmail) {
    console.error('Usage: tsx server/agency/cli.ts reset-password <email>');
    process.exit(1);
  }
  const db = openAgencyDatabase();
  const email = normalizeEmail(rawEmail);
  const user = findUserByEmail(db, email);
  if (!user) {
    console.error(`[queryfern-agency] No user found with email ${email}.`);
    process.exit(1);
  }
  const membership = getMembershipForUser(db, user.id);
  const temporaryPassword = generateStrongTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);
  const now = new Date().toISOString();
  withAgencyTransaction(db, () => {
    db.prepare(
      `UPDATE users
       SET password_hash = ?, must_change_password = 1, failed_login_count = 0, locked_until = NULL, updated_at = ?
       WHERE id = ?`,
    ).run(passwordHash, now, user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
    if (membership) {
      writeAudit(db, {
        workspaceId: membership.workspaceId,
        userId: null,
        action: 'user.password_reset_cli',
        entityType: 'user',
        entityId: user.id,
      });
    }
  });
  console.log(`[queryfern-agency] Temporary password for ${user.email}: ${temporaryPassword}`);
  console.log('They must change it at next sign-in; all active sessions were revoked.');
}

main().catch((error) => {
  console.error('[queryfern-agency] CLI error:', error instanceof Error ? error.message : error);
  process.exit(1);
});
