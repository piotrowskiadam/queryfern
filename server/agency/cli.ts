import path from 'node:path';
import { openAgencyDatabase, withAgencyTransaction } from './db';
import { assertEncryptionKeyConfigured, generateStrongTemporaryPassword, hashPassword } from './crypto';
import { findUserByEmail, getMembershipForUser, normalizeEmail } from './users';
import { writeAudit } from './audit';
import { importFreelancerData } from './import';
import { backupAgencyData, restoreAgencyDatabase } from './operations';
import { DATA_DIR } from '../paths';

const USAGE = `Queryfern Agency CLI

Usage:
  tsx server/agency/cli.ts reset-password <email>
  tsx server/agency/cli.ts import <freelancer-data-dir> [--credentials] [--replace-credentials] [--workspace <id>] [--actor <id>]
  tsx server/agency/cli.ts backup <output-dir>
  tsx server/agency/cli.ts restore <backup-agency.sqlite> --yes

In Docker the bundled server uses:
  docker compose exec app node dist-server/cli.mjs <command> ...
`;

async function resetPassword(emailRaw: string): Promise<void> {
  const db = openAgencyDatabase();
  const email = normalizeEmail(emailRaw);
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

function runImport(args: string[]): void {
  const positional: string[] = [];
  const flags = new Set<string>();
  let workspaceId: string | undefined;
  let actorId: string | undefined;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--workspace' || arg === '--actor') {
      const value = args[index + 1];
      if (!value) {
        console.error(`[queryfern-agency] Missing value for ${arg}.`);
        process.exit(1);
      }
      if (arg === '--workspace') workspaceId = value;
      else actorId = value;
      index += 1;
    } else if (arg.startsWith('--')) {
      flags.add(arg);
    } else {
      positional.push(arg);
    }
  }
  const dataDir = positional[0];
  if (!dataDir) {
    console.error('[queryfern-agency] Usage: import <freelancer-data-dir> [--credentials] [--replace-credentials] [--workspace <id>] [--actor <id>]');
    process.exit(1);
  }
  const importCredentials = flags.has('--credentials') || flags.has('--replace-credentials');
  const replaceCredentials = flags.has('--replace-credentials');
  if (importCredentials) assertEncryptionKeyConfigured();
  const db = openAgencyDatabase();
  const summary = importFreelancerData(db, {
    dataDir,
    workspaceId,
    actorId,
    importCredentials,
    replaceCredentials,
  });
  console.log(`[queryfern-agency] Import complete for workspace ${summary.workspaceId}.`);
  console.log(`  Projects imported: ${summary.projectsImported}`);
  console.log(`  Projects skipped (already exist): ${summary.projectsSkipped}`);
  console.log(`  Keywords imported: ${summary.keywordsImported}`);
  if (importCredentials) {
    console.log(`  DataForSEO credentials imported: ${summary.credentialsImported ? 'yes (encrypted)' : 'no'}`);
    if (summary.credentialsSkipped) console.log('  Existing workspace credentials were kept (use --replace-credentials to overwrite).');
  }
  for (const warning of summary.warnings) console.log(`  Warning: ${warning}`);
  console.log('  Freelancer data was only read; nothing in the source directory was modified.');
}

function runBackup(outputDir: string | undefined): void {
  if (!outputDir) {
    console.error('[queryfern-agency] Usage: backup <output-dir>');
    process.exit(1);
  }
  const db = openAgencyDatabase();
  const result = backupAgencyData(db, outputDir);
  console.log(`[queryfern-agency] Backup written to ${result.outputDir}.`);
  console.log(`  Database: ${result.databasePath}`);
  if (result.copied.length) console.log(`  Copied directories: ${result.copied.join(', ')}`);
  console.log('  Note: QUERYFERN_ENCRYPTION_KEY is not stored in backups — keep it safe separately.');
}

function runRestore(args: string[]): void {
  const positional = args.filter((arg) => !arg.startsWith('--'));
  const yes = args.includes('--yes');
  const backupFile = positional[0];
  if (!backupFile) {
    console.error('[queryfern-agency] Usage: restore <backup-agency.sqlite> --yes');
    process.exit(1);
  }
  const dpPath = path.join(DATA_DIR, 'agency.sqlite');
  const result = restoreAgencyDatabase(dpPath, backupFile, { yes });
  console.log(`[queryfern-agency] Database restored from ${path.resolve(backupFile)}.`);
  if (result.previousBackupPath) console.log(`[queryfern-agency] Previous database kept at ${result.previousBackupPath}.`);
  console.log('Start the Agency server again and verify the workspace and reports.');
}

async function main(): Promise<void> {
  const [command, ...args] = process.argv.slice(2);
  if (!command || command === '--help' || command === '-h') {
    console.log(USAGE);
    return;
  }
  if (command === 'reset-password') {
    if (!args[0]) {
      console.error(USAGE);
      process.exit(1);
    }
    await resetPassword(args[0]);
    return;
  }
  if (command === 'import') {
    runImport(args);
    return;
  }
  if (command === 'backup') {
    runBackup(args[0]);
    return;
  }
  if (command === 'restore') {
    runRestore(args);
    return;
  }
  console.error(`[queryfern-agency] Unknown command: ${command}\n`);
  console.error(USAGE);
  process.exit(1);
}

main().catch((error) => {
  console.error('[queryfern-agency] CLI error:', error instanceof Error ? error.message : error);
  process.exit(1);
});
