import path from 'node:path';
import { test, expect } from '@playwright/test';
import { seedCachedKeywords, startServer, type RunningServer } from './helpers';

let server: RunningServer;
let projectId = '';

const ADMIN_EMAIL = 'admin@example.com';
const ADMIN_PASSWORD = 'admin password 12345';

async function setupWorkspace(page: import('@playwright/test').Page): Promise<void> {
  await page.goto(server.base);
  await expect(page.getByText('First-time setup')).toBeVisible();
  await page.locator('#setup-workspace').fill('Example SEO Studio');
  await page.locator('#setup-name').fill('Admin One');
  await page.locator('#setup-email').fill(ADMIN_EMAIL);
  await page.locator('#setup-password').fill(ADMIN_PASSWORD);
  await page.locator('#setup-confirm').fill(ADMIN_PASSWORD);
  await page.locator('button[type="submit"]').click();
  await expect(page.getByRole('link', { name: 'Keyword research' })).toBeVisible();
}

test.beforeEach(async () => {
  server = await startServer('agency');
});

test.afterEach(async () => {
  await server?.stop();
});

test('setup, agency logo, password-protected report with logo, and per-project schedule', async ({ page, browser }) => {
  page.on('dialog', (dialog) => dialog.accept());
  await setupWorkspace(page);

  const project = await page.evaluate(async () => {
    const me = await (await fetch('/api/auth/me')).json();
    const res = await fetch('/api/lists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': me.csrfToken },
      body: JSON.stringify({
        name: 'Client Project',
        description: 'Q1 content plan',
        keywords: ['seo tools', 'keyword research'],
        targetDomain: 'example.com',
      }),
    });
    return res.json();
  });
  projectId = project.list.id as string;
  seedCachedKeywords(server.dataDir, projectId, ['seo tools', 'keyword research'], 'example.com');

  await page.goto(`${server.base}/settings`);
  await expect(page.getByRole('heading', { name: 'Workspace, team & usage' })).toBeVisible();
  await page.locator('#agency-logo-upload').setInputFiles(path.join(process.cwd(), 'desktop', 'icon.png'));
  await expect(page.getByText('Agency logo updated.', { exact: true })).toBeVisible();
  const sidebarLogo = page.locator('aside').getByRole('img', { name: 'Example SEO Studio' });
  await expect(sidebarLogo).toBeVisible();
  await expect(sidebarLogo).toHaveAttribute('src', /\/api\/workspace\/logo\?v=/);
  await expect.poll(() => page.evaluate(async () => {
    const me = await (await fetch('/api/auth/me')).json();
    return Boolean(me.workspace?.hasLogo && me.workspace?.logoUrl);
  })).toBe(true);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Workspace, team & usage' })).toBeVisible();
  await expect(page.locator('aside').getByRole('img', { name: 'Example SEO Studio' })).toBeVisible();

  await page.goto(`${server.base}/lists/${projectId}`);
  await expect(page.getByRole('heading', { name: 'Client Project' })).toBeVisible();
  await page.getByRole('button', { name: 'Publish report' }).click();
  await expect(page.getByRole('heading', { name: 'Publish client report' })).toBeVisible();
  await expect(page.locator('#report-title')).toBeFocused();
  await page.locator('#report-title').fill('Q1 SEO Keyword Report');
  await page.locator('#report-notes').fill('Focus on quick wins first.');
  await page.locator('#report-password').fill('client-pass');
  await page.locator('button[form="publish-report-form"]').click();
  await expect(page.getByText('Report published', { exact: true })).toBeVisible();
  const shareUrl = await page.locator('#published-report-url').inputValue();
  expect(shareUrl).toMatch(/\/r\/[A-Za-z0-9_-]+$/);
  await page.getByRole('button', { name: 'Done' }).click();

  await page.goto(`${server.base}/reports`);
  await expect(page.getByRole('heading', { name: 'Client reports', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Q1 SEO Keyword Report', exact: true })).toBeVisible();
  const reportsText = await page.locator('body').innerText();
  for (const expected of ['Q1 SEO Keyword Report', 'Client Project', 'Password', 'Snapshot v1']) {
    expect(reportsText).toContain(expected);
  }

  const publicContext = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const publicPage = await publicContext.newPage();
  await publicPage.goto(shareUrl);
  await expect(publicPage.getByRole('heading', { name: 'Enter report password' })).toBeVisible();
  await publicPage.locator('#public-report-password').fill('wrong-pass');
  await publicPage.getByRole('button', { name: 'View report' }).click();
  await expect(publicPage.getByText('Incorrect report password.')).toBeVisible();
  await publicPage.locator('#public-report-password').fill('client-pass');
  await publicPage.getByRole('button', { name: 'View report' }).click();
  await expect(publicPage.getByRole('heading', { name: 'Q1 SEO Keyword Report' })).toBeVisible();
  const publicText = await publicPage.locator('body').innerText();
  for (const expected of [
    'Client Project',
    'Q1 content plan',
    'Focus on quick wins first.',
    'Summary',
    'Keyword opportunities',
    'Organic positions',
    'Notes & recommendations',
    'Example SEO Studio',
    'seo tools',
    'Print / Save as PDF',
  ]) {
    expect(publicText).toContain(expected);
  }
  expect(publicText.indexOf('Organic positions')).toBeLessThan(publicText.indexOf('Keyword opportunities'));
  const reportLogo = publicPage.locator('.report-document').getByRole('img', { name: 'Example SEO Studio' });
  await expect(reportLogo).toBeVisible();
  await expect(reportLogo).toHaveAttribute('src', /^data:image\/png;base64,/);
  for (const forbidden of ['Sign out', 'Manage keywords', 'Publish report']) {
    expect(publicText).not.toContain(forbidden);
  }
  await publicPage.emulateMedia({ media: 'print' });
  await expect(publicPage.locator('.report-no-print').first()).toBeHidden();
  await publicPage.emulateMedia({ media: 'screen' });

  await publicPage.locator('select').first().selectOption('pl');
  await expect(publicPage.getByText('Podsumowanie', { exact: true }).first()).toBeVisible();
  const publicPl = await publicPage.locator('body').innerText();
  for (const expected of ['Drukuj / Zapisz jako PDF', 'Notatki i rekomendacje', 'Możliwości frazowe']) {
    expect(publicPl).toContain(expected);
  }
  await publicContext.close();

  await page.goto(`${server.base}/lists/${projectId}`);
  await page.getByRole('button', { name: 'Schedule' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Scheduled refresh' })).toBeVisible();
  await dialog.getByRole('switch', { name: 'Enable scheduled refresh' }).click();
  await dialog.locator('#project-schedule-runs').selectOption('2');
  await dialog.locator('#project-schedule-hour').selectOption('3');
  await dialog.getByRole('button', { name: 'Save schedule' }).click();
  await expect(page.getByText('Scheduled refresh settings saved.')).toBeVisible();
  await expect(dialog.getByText('Enabled', { exact: true })).toBeVisible();
  await expect(dialog.getByText('03:00 UTC · 15:00 UTC')).toBeVisible();
  await dialog.getByRole('button', { name: 'Run now' }).click();
  await expect(dialog.getByText('Skipped', { exact: true })).toBeVisible({ timeout: 25_000 });
  expect(await dialog.innerText()).toContain('credentials are not configured');
  await page.keyboard.press('Escape');
});

test('admin creates an editor with a temporary password and editor stays restricted', async ({ page }) => {
  page.on('dialog', (dialog) => dialog.accept());
  await setupWorkspace(page);
  const project = await page.evaluate(async () => {
    const me = await (await fetch('/api/auth/me')).json();
    const res = await fetch('/api/lists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': me.csrfToken },
      body: JSON.stringify({
        name: 'Client Project',
        description: 'Q1 content plan',
        keywords: ['seo tools', 'keyword research'],
        targetDomain: 'example.com',
      }),
    });
    return res.json();
  });
  projectId = project.list.id as string;
  await page.goto(`${server.base}/settings`);
  await expect(page.getByRole('heading', { name: 'Workspace, team & usage' })).toBeVisible();
  await page.getByRole('button', { name: 'Add user' }).click();
  await page.getByLabel('Email').last().fill('editor@example.com');
  await page.getByLabel('Name').last().fill('Editor One');
  await page.getByRole('button', { name: 'Create user' }).click();
  const secretCode = page.locator('code').filter({ hasText: /^[A-Za-z0-9_-]{12,}$/ }).first();
  await expect(secretCode).toBeVisible();
  const tempPassword = (await secretCode.innerText()).trim();
  expect(tempPassword.length).toBeGreaterThanOrEqual(12);
  await expect(page.getByText('Temporary password created')).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).first().click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.getByLabel('Email').fill('editor@example.com');
  await page.locator('#login-password').fill(tempPassword);
  await page.getByRole('button', { name: /Sign in/ }).click();
  await expect(page.getByRole('heading', { name: 'Choose your own password' })).toBeVisible();
  await page.getByLabel('Temporary password').fill(tempPassword);
  await page.getByLabel('New password (min. 12 characters)').fill('editor chosen password 9');
  await page.getByLabel('Confirm new password').fill('editor chosen password 9');
  await page.getByRole('button', { name: /Save password/ }).click();
  await expect(page.getByRole('link', { name: 'Keyword research' })).toBeVisible();

  await page.goto(`${server.base}/settings`);
  await expect(page.getByRole('heading', { name: 'Settings & account' })).toBeVisible();
  const editorSettings = await page.locator('body').innerText();
  expect(editorSettings).not.toContain('Add user');
  expect(editorSettings).not.toContain('Upload logo');
  expect(editorSettings).not.toContain('DataForSEO connection');
  expect(editorSettings).toContain('Your account');

  await page.locator('#appearance-locale-select').selectOption('pl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'pl');
  expect(await page.locator('body').innerText()).toContain('Tłumaczenie maszynowe (niezweryfikowane)');

  await page.goto(`${server.base}/lists/${projectId}`);
  await expect(page.getByRole('heading', { name: 'Client Project' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Opublikuj raport' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Harmonogram' })).toHaveCount(0);
});
