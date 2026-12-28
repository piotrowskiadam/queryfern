import { test, expect } from '@playwright/test';
import { seedFreelancerData, startServer, type RunningServer } from './helpers';

let server: RunningServer;
const listId = 'lst_e2e';

test.beforeAll(async () => {
  server = await startServer('freelancer', (dataDir) => {
    seedFreelancerData(dataDir, {
      id: listId,
      name: 'E2E Client',
      description: 'Q1 content plan',
      keywords: ['seo tools', 'keyword research'],
      targetDomain: 'example.com',
    });
  });
});

test.afterAll(async () => {
  await server?.stop();
});

test('creates a local report snapshot from a list and opens the printable report', async ({ page }) => {
  await page.goto(`${server.base}/lists/${listId}`);
  await expect(page.getByRole('heading', { name: 'E2E Client' })).toBeVisible();

  await page.getByRole('button', { name: 'Create report' }).click();
  await expect(page.getByRole('heading', { name: 'Create report' })).toBeVisible();
  const titleInput = page.locator('#local-report-title');
  const brandInput = page.locator('#local-report-brand');
  await expect(titleInput).toBeFocused();
  await expect(titleInput).not.toHaveValue('');
  await expect(brandInput).toHaveValue('');
  await titleInput.fill('E2E SEO Report');
  await expect(titleInput).toHaveValue('E2E SEO Report');
  await brandInput.fill('E2E Studio');
  await expect(brandInput).toHaveValue('E2E Studio');
  await page.locator('#local-report-notes').fill('Focus on quick wins first.\nNext review in April.');
  await page.locator('button[form="publish-local-report-form"]').click();

  await expect(page.getByText('Report ready', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Open report' }).click();

  await expect(page.locator('.report-document')).toBeVisible();
  await expect(page.locator('.report-document h1')).toHaveText('E2E SEO Report');
  const reportText = await page.locator('body').innerText();
  for (const expected of [
    'E2E Studio',
    'E2E Client',
    'seo tools',
    'keyword research',
    'Focus on quick wins first.',
    'Next review in April.',
    'Print / Save as PDF',
    'Local report',
  ]) {
    expect(reportText).toContain(expected);
  }
  expect(reportText.indexOf('Organic positions')).toBeLessThan(reportText.indexOf('Keyword opportunities'));
  await expect(page.locator('.report-document')).toBeVisible();

  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.report-no-print').first()).toBeHidden();
  await page.emulateMedia({ media: 'screen' });

  await page.goto(`${server.base}/reports`);
  await expect(page.getByRole('heading', { name: 'Client-ready reports' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'E2E SEO Report', exact: true })).toBeVisible();
  const reportsText = await page.locator('body').innerText();
  for (const expected of ['E2E SEO Report', 'E2E Client', '2 keywords', 'Cached snapshot']) {
    expect(reportsText).toContain(expected);
  }
});

test('switches interface language and shows translated report and metric legend copy', async ({ page }) => {
  await page.goto(`${server.base}/settings`);
  await page.locator('#appearance-locale-select').waitFor();
  await page.locator('#appearance-locale-select').selectOption('pl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'pl');
  let body = await page.locator('body').innerText();
  for (const expected of [
    'Tłumaczenie maszynowe (niezweryfikowane)',
    'Jak metryki łączą się z DataForSEO',
    'Intencja wyszukiwania',
    'Dane słów kluczowych i pomysły: 1–720 godz. SERP: maks. 12 godz.',
  ]) {
    expect(body).toContain(expected);
  }

  await page.goto(`${server.base}/reports`);
  await expect(page.getByRole('heading', { name: 'Raporty gotowe dla klienta' })).toBeVisible();
  body = await page.locator('body').innerText();
  for (const expected of ['E2E SEO Report', 'Utwórz z listy', 'Eksport PDF']) {
    expect(body).toContain(expected);
  }

  await page.getByRole('link', { name: 'Otwórz raport' }).first().click();
  await expect(page.locator('.report-document')).toBeVisible();
  await expect(page.locator('.report-document h1')).toHaveText('E2E SEO Report');
  body = await page.locator('body').innerText();
  for (const expected of [
    'Podsumowanie',
    'Możliwości frazowe',
    'Notatki i rekomendacje',
    'Drukuj / Zapisz jako PDF',
    'Lokalna migawka raportu zapisana przez Queryfern',
  ]) {
    expect(body).toContain(expected);
  }

  for (const [locale, badge] of [
    ['es', 'Traducción automática (sin verificar)'],
    ['uk', 'Машинний переклад (неперевірений)'],
    ['en', ''],
  ] as const) {
    await page.goto(`${server.base}/settings`);
    await page.locator('#appearance-locale-select').waitFor();
    await page.locator('#appearance-locale-select').selectOption(locale);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    body = await page.locator('body').innerText();
    if (badge) expect(body).toContain(badge);
    else expect(body).not.toContain('Machine translation (unverified)');
  }
});
