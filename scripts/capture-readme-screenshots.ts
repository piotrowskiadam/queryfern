import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import {
  EN_LANGUAGE,
  US_LOCATION,
  sampleKeywordRow,
  startServer,
  writeCacheEntry,
  type RunningServer,
} from '../e2e/helpers';

const ROOT = process.cwd();
const SHOTS = path.join(ROOT, 'docs', 'screenshots');
const THEMES = path.join(ROOT, 'docs', 'themes');
const GRID_TMP = '/tmp/opencode/readme-grid';
const HERO_APP_TMP = '/tmp/opencode/readme-hero-app.png';
const NOW = new Date().toISOString();

const LOCATIONS = [{ code: 2840, name: 'United States', iso: 'US', languages: [{ code: 'en', name: 'English' }] }];
const US = LOCATIONS[0];
const EN = { code: 'en', name: 'English' };

function monthlyHistory(): Array<{ year: number; month: number; volume: number }> {
  const values = [
    120000, 118000, 125000, 140000, 175000, 240000, 300000, 320000, 260000, 200000, 165000, 150000,
    145000, 140000, 150000, 172000, 210000, 285000, 330000, 350000, 290000, 225000, 188000, 165000,
  ];
  const points: Array<{ year: number; month: number; volume: number }> = [];
  let year = 2025;
  let month = 1;
  for (const volume of values) {
    points.push({ year, month, volume });
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return points;
}

function keywordRow(keyword: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    ...sampleKeywordRow(keyword),
    monthly: monthlyHistory(),
    lastUpdated: NOW,
    ...overrides,
  };
}

function seedDemoData(dataDir: string): void {
  fs.mkdirSync(dataDir, { recursive: true });
  const lists = [
    {
      id: 'lst_sample',
      name: 'Sample Projects',
      description: 'Active client keyword research',
      keywords: ['keyword research', 'keyword research tools', 'seo keyword research'],
      targetDomain: 'example.com',
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: 'lst_studio',
      name: 'Example Studio',
      description: 'Studio site content plan',
      keywords: ['local seo', 'technical seo'],
      targetDomain: 'example.org',
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: 'lst_content',
      name: 'Content Sprint Q1',
      description: 'Editorial calendar and topic clusters',
      keywords: ['content strategy', 'editorial calendar', 'topic clusters'],
      targetDomain: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: 'lst_ecom',
      name: 'E-commerce SEO',
      description: 'Category and product pages',
      keywords: ['product page seo', 'category page seo'],
      targetDomain: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: 'lst_local',
      name: 'Local SEO — Łódź',
      description: 'Local landing pages',
      keywords: ['pozycjonowanie lokalne', 'lokalne seo'],
      targetDomain: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];
  fs.writeFileSync(path.join(dataDir, 'lists.json'), JSON.stringify({ lists }, null, 2), 'utf8');

  const mainRow = keywordRow('keyword research', {
    volume: 165000,
    kd: 81,
    cpc: 17.75,
    competition: 0.04,
    competitionLevel: 'LOW',
    intent: 'informational',
    foreignIntents: [],
    trendMonthly: -15,
    trendQuarterly: -8,
    trendYearly: 36.7,
    serpFeatures: ['ai_overview', 'people_also_ask'],
    coreKeyword: 'keyword research',
    lowTopBid: 3.87,
    highTopBid: 28.26,
    avgBacklinks: 8000,
    avgReferringDomains: 2200,
    avgMainDomainRank: 78,
    trafficPotential: 35900,
    tpKeywordsCount: 1578,
    tpTargetUrl: 'https://www.semrush.com/blog/keyword-research/',
  });
  writeCacheEntry(dataDir, 'overview', ['keyword research', US_LOCATION, EN_LANGUAGE], { keyword: 'keyword research', row: mainRow, fetchedAt: NOW }, NOW);

  writeCacheEntry(
    dataDir,
    'overview',
    ['keyword research tools', US_LOCATION, EN_LANGUAGE],
    {
      keyword: 'keyword research tools',
      row: keywordRow('keyword research tools', {
        volume: 74000,
        kd: 68,
        cpc: 9.4,
        competition: 0.18,
        competitionLevel: 'LOW',
        intent: 'commercial',
        foreignIntents: ['informational'],
        trendMonthly: 6,
        trendQuarterly: 14,
        trendYearly: 42,
        serpFeatures: ['people_also_ask'],
        lowTopBid: 2.1,
        highTopBid: 14.5,
        avgBacklinks: 4100,
        avgReferringDomains: 1100,
        avgMainDomainRank: 71,
      }),
      fetchedAt: NOW,
    },
    NOW,
  );
  writeCacheEntry(
    dataDir,
    'overview',
    ['seo keyword research', US_LOCATION, EN_LANGUAGE],
    {
      keyword: 'seo keyword research',
      row: keywordRow('seo keyword research', {
        volume: 18100,
        kd: 54,
        cpc: 7.8,
        competition: 0.22,
        competitionLevel: 'LOW',
        intent: 'commercial',
        trendMonthly: 3,
        trendQuarterly: 9,
        trendYearly: 27,
        serpFeatures: ['people_also_ask'],
        lowTopBid: 1.8,
        highTopBid: 11.2,
        avgBacklinks: 2600,
        avgReferringDomains: 740,
        avgMainDomainRank: 66,
      }),
      fetchedAt: NOW,
    },
    NOW,
  );

  writeCacheEntry(
    dataDir,
    'list-positions',
    ['lst_sample', 'example.com', US_LOCATION, EN_LANGUAGE, ['keyword research', 'keyword research tools', 'seo keyword research'].join('\n')],
    {
      items: [
        { keyword: 'keyword research', position: 7 },
        { keyword: 'keyword research tools', position: 14 },
        { keyword: 'seo keyword research', position: null },
      ],
      foundCount: 2,
      totalCount: 3,
    },
    NOW,
  );

  writeCacheEntry(
    dataDir,
    'global-volume',
    ['keyword research'],
    {
      searchVolume: 154200,
      countries: [
        { code: 'IN', name: 'India', volume: 70628, percentage: 45.8 },
        { code: 'US', name: 'United States', volume: 19121, percentage: 12.4 },
        { code: 'GB', name: 'United Kingdom', volume: 7864, percentage: 5.1 },
        { code: 'CA', name: 'Canada', volume: 5243, percentage: 3.4 },
        { code: 'AU', name: 'Australia', volume: 4318, percentage: 2.8 },
        { code: 'DE', name: 'Germany', volume: 3392, percentage: 2.2 },
        { code: 'FR', name: 'France', volume: 2776, percentage: 1.8 },
        { code: 'NL', name: 'Netherlands', volume: 2005, percentage: 1.3 },
      ],
    },
    NOW,
  );

  const topUrl = 'https://www.semrush.com/blog/keyword-research/';
  writeCacheEntry(dataDir, 'traffic-potential', [topUrl, US_LOCATION, EN_LANGUAGE], { etv: 35900, keywordCount: 1578 }, NOW);

  const serpItems = [
    { domain: 'semrush.com', url: 'https://www.semrush.com/blog/keyword-research/', title: "Keyword Research: The Beginner's Guide by Semrush", description: 'Learn how to find the terms people type into search engines, analyze demand, and prioritize topics that can grow organic traffic.', dr: 92, pr: 78, bl: 15200 },
    { domain: 'ahrefs.com', url: 'https://ahrefs.com/blog/keyword-research/', title: 'How to Do Keyword Research for SEO: A Beginner’s Guide', description: 'A practical walkthrough of finding keywords, checking difficulty, and grouping them into useful clusters.', dr: 91, pr: 74, bl: 11800 },
    { domain: 'moz.com', url: 'https://moz.com/learn/seo/keyword-research', title: 'Keyword Research: An In-Depth Beginner’s Guide', description: 'Understand how keyword research connects search demand with content, conversions, and measurable SEO outcomes.', dr: 93, pr: 81, bl: 9400 },
    { domain: 'backlinko.com', url: 'https://backlinko.com/hub/seo/keyword-research', title: 'Keyword Research: The Definitive Guide', description: 'Step-by-step keyword research tactics for finding low-competition opportunities and search intent.', dr: 84, pr: 69, bl: 5200 },
    { domain: 'hubspot.com', url: 'https://blog.hubspot.com/marketing/keyword-research', title: 'The Ultimate Guide to Keyword Research', description: 'Learn how to brainstorm seed keywords, validate volume, and map terms to every stage of the funnel.', dr: 92, pr: 71, bl: 8100 },
    { domain: 'wordstream.com', url: 'https://www.wordstream.com/keyword-research', title: 'Keyword Research for SEO: The Definitive Guide', description: 'Use keyword data to choose profitable topics and understand what searchers expect to find.', dr: 78, pr: 61, bl: 3100 },
    { domain: 'searchenginejournal.com', url: 'https://www.searchenginejournal.com/keyword-research/', title: 'Keyword Research: A Complete Guide', description: 'A fresh look at keyword research workflows, tools, and intent analysis for modern search results.', dr: 86, pr: 63, bl: 4700 },
    { domain: 'mailchimp.com', url: 'https://mailchimp.com/resources/keyword-research/', title: 'How to Do Keyword Research for Your Website', description: 'A simple introduction to keyword planning for small businesses and content teams.', dr: 91, pr: 59, bl: 2900 },
    { domain: 'yoast.com', url: 'https://yoast.com/keyword-research/', title: 'Keyword Research: The Complete Guide', description: 'Find the right focus keywords and structure your content around real search behavior.', dr: 89, pr: 67, bl: 5600 },
    { domain: 'searchengineland.com', url: 'https://searchengineland.com/guide/keyword-research', title: 'Keyword Research Guide for Search Marketers', description: 'Strategies for uncovering demand, evaluating competition, and building a keyword roadmap.', dr: 88, pr: 64, bl: 3900 },
  ];
  const serp = {
    keyword: 'keyword research',
    items: serpItems.map((entry, index) => ({
      position: index + 1,
      title: entry.title,
      url: entry.url,
      displayUrl: `${entry.domain} › ${index === 0 ? 'blog' : 'seo'}`,
      domain: entry.domain,
      description: entry.description,
      domainRank: entry.dr,
      pageRank: entry.pr,
      backlinks: entry.bl,
      estTraffic: Math.round(35900 / (index + 1.6)),
      trafficValue: Math.round((35900 / (index + 1.6)) * 17.75),
      isFeaturedSnippet: index === 0,
      breadcrumb: null,
    })),
    itemTypes: ['organic', 'ai_overview', 'people_also_ask', 'related_searches'],
    seResultsCount: 128000000,
    peopleAlsoAsk: [
      'What is keyword research?',
      'How do I start keyword research for SEO?',
      'Is Google Keyword Planner good for keyword research?',
      'What are the main types of keywords?',
    ],
    relatedSearches: ['keyword research tools', 'keyword research template', 'how to do keyword research', 'keyword research for seo', 'seo keyword research'],
    topUrl,
    fetchedAt: NOW,
    datetime: NOW,
    checkUrl: null,
    location: US,
    language: EN,
  };
  writeCacheEntry(dataDir, 'serp-fast', ['keyword research', US_LOCATION, EN_LANGUAGE], serp, NOW);
  writeCacheEntry(dataDir, 'serp-full', ['keyword research', US_LOCATION, EN_LANGUAGE], serp, NOW);

  const ideaKeywords = [
    'keyword research', 'keyword research tools', 'seo keyword research', 'keyword research for seo', 'free keyword research tool',
    'keyword research methods', 'how to do keyword research', 'keyword research example', 'keyword research template', 'keyword research process',
    'keyword research google', 'best keyword research tools', 'keyword research for beginners', 'keyword research steps', 'keyword research strategy',
    'keyword research course', 'keyword research software', 'keyword research ai', 'keyword research pdf', 'keyword research 2026',
    'keyword research checklist', 'keyword research services', 'keyword research agency', 'keyword research report', 'keyword research tool free',
  ];
  const intentCycle = ['informational', 'commercial', 'commercial', 'informational', 'commercial'];
  const ideaItems = ideaKeywords.map((keyword, index) =>
    keywordRow(keyword, {
      volume: [165000, 74000, 18100, 12100, 9900, 8100, 6600, 5400, 4400, 3600, 2900, 2400, 1900, 1600, 1300, 1000, 880, 720, 590, 480, 390, 320, 260, 210, 190][index],
      kd: [81, 68, 54, 45, 39, 51, 42, 35, 28, 44, 55, 62, 33, 26, 49, 37, 58, 41, 24, 22, 29, 46, 52, 38, 31][index],
      cpc: [17.75, 9.4, 7.8, 6.2, 5.4, 7.1, 4.8, 5.9, 3.2, 6.6, 8.3, 10.2, 2.8, 2.4, 7.9, 4.1, 11.4, 3.6, 1.9, 2.2, 2.6, 8.7, 12.1, 5.2, 3.4][index],
      competition: [0.04, 0.18, 0.22, 0.24, 0.19, 0.27, 0.16, 0.21, 0.12, 0.25, 0.31, 0.36, 0.14, 0.1, 0.28, 0.18, 0.42, 0.15, 0.08, 0.09, 0.11, 0.29, 0.38, 0.17, 0.13][index],
      competitionLevel: index % 3 === 0 ? 'LOW' : 'MEDIUM',
      intent: intentCycle[index % intentCycle.length],
      foreignIntents: index % 4 === 0 ? ['commercial'] : [],
      serpFeatures: index % 3 === 0 ? ['ai_overview', 'people_also_ask'] : index % 3 === 1 ? ['people_also_ask'] : [],
      trendMonthly: [4, 8, 2, -3, 6, 11, 15, 7, 3, 9, 1, -2, 14, 18, 5, 8, 12, 22, 17, 25, 9, 4, 6, 10, 19][index],
      coreKeyword: index % 2 === 0 ? keyword.replace(/ (tools|for seo|template|process|steps|strategy|course|software|ai|pdf|2026|checklist|services|agency|report|tool free|methods|example|google)$/, '') || keyword : keyword,
    }),
  );
  writeCacheEntry(
    dataDir,
    'ideas-matching',
    ['keyword research', US_LOCATION, EN_LANGUAGE, 300, 'terms'],
    { items: ideaItems, totalAvailable: 1248, itemsCount: ideaItems.length },
    NOW,
  );
}

function statusFixture() {
  let version = '0.0.0';
  try {
    version = (JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { version: string }).version;
  } catch {
    // ignore
  }
  const recent = [
    { ts: NOW, endpoint: '/v3/dataforseo_labs/google/keyword_overview/live', label: 'Keyword overview · keyword research', cost: 0.012 },
    { ts: new Date(Date.now() - 4 * 60_000).toISOString(), endpoint: '/v3/dataforseo_labs/google/keyword_suggestions/live', label: 'Matching terms · keyword research', cost: 0.03642 },
    { ts: new Date(Date.now() - 11 * 60_000).toISOString(), endpoint: '/v3/serp/google/organic/live/advanced', label: 'SERP overview · keyword research', cost: 0.002 },
    { ts: new Date(Date.now() - 26 * 60_000).toISOString(), endpoint: '/v3/serp/competitors/live', label: 'Domain positions · Sample Projects', cost: 0.01212 },
  ];
  return {
    auth: { configured: true, source: 'settings', loginMasked: 'de•••••@example.com' },
    settings: { budgetCap: 50, cacheTtlHours: 168 },
    usage: { today: 0.06254, month: 1.842, total: 18.42, calls: 24, monthCalls: 24, recent },
    cache: { entries: 1483, bytes: 48234496 },
    listsCount: 5,
    version,
  };
}

function accountFixture() {
  return {
    account: {
      loginMasked: 'de•••••@example.com',
      balance: 24.8,
      totalDeposited: 50,
      currency: 'USD',
      fetchedAt: NOW,
    },
  };
}

function initScript(locale: string, themePrefs: Record<string, unknown>) {
  return `(() => {
    try {
      localStorage.setItem('queryfern.locale.v1', ${JSON.stringify(locale)});
      localStorage.setItem('queryfern.reduceMotion.v1', 'true');
      localStorage.setItem('queryfern.theme.v2', ${JSON.stringify(JSON.stringify(themePrefs))});
      localStorage.setItem('queryfern.recentSearches.v1', ${JSON.stringify(
        JSON.stringify([
          { keyword: 'keyword research', locationCode: 2840, locationName: 'United States', languageCode: 'en', languageName: 'English', timestamp: NOW },
          { keyword: 'seo tools', locationCode: 2840, locationName: 'United States', languageCode: 'en', languageName: 'English', timestamp: NOW },
        ]),
      )});
      localStorage.setItem('queryfern.market.v1', ${JSON.stringify(JSON.stringify({ locationCode: 2840, languageCode: 'en' }))});
    } catch {}
  })();`;
}

async function setupContext(browser: Browser, locale = 'en', themePrefs: Record<string, unknown> = { mode: 'light', light: 'original', dark: 'queryfern-dark' }): Promise<BrowserContext> {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
    colorScheme: 'light',
  });
  await context.addInitScript(initScript(locale, themePrefs));
  await context.route('**/api/status', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(statusFixture()) }));
  await context.route('**/api/account*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(accountFixture()) }));
  await context.route('**/api/favicon*', (route) => route.fulfill({ status: 404, body: '' }));
  return context;
}

async function settle(page: Page): Promise<void> {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(700);
}

async function shot(page: Page, url: string, file: string, options: { fullPage?: boolean; waitForText?: string; waitForSelector?: string; viewport?: { width: number; height: number } } = {}): Promise<void> {
  if (options.viewport) await page.setViewportSize(options.viewport);
  await page.goto(url, { waitUntil: 'networkidle' });
  if (options.waitForText) await page.getByText(options.waitForText, { exact: false }).first().waitFor({ timeout: 15_000 });
  if (options.waitForSelector) await page.locator(options.waitForSelector).first().waitFor({ timeout: 15_000 });
  await settle(page);
  await page.screenshot({ path: file, fullPage: Boolean(options.fullPage) });
}

async function main(): Promise<void> {
  fs.mkdirSync(SHOTS, { recursive: true });
  fs.mkdirSync(THEMES, { recursive: true });
  fs.rmSync(GRID_TMP, { recursive: true, force: true });
  fs.mkdirSync(GRID_TMP, { recursive: true });

  const server: RunningServer = await startServer('freelancer', seedDemoData);
  const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const reportRes = await fetch(`${server.base}/api/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: 'lst_sample',
        title: 'Keyword Research — Q1 Content Plan',
        notes: 'Prioritize the quick wins first. Build a pillar page for “keyword research” and supporting guides for commercial modifiers, then review positions in four weeks.',
        branding: { agencyName: 'Example Studio' },
        sections: ['summary', 'keywords', 'positions', 'notes'],
      }),
    });
    if (!reportRes.ok) throw new Error(`Could not create demo report: ${reportRes.status} ${await reportRes.text()}`);
    const reportData = (await reportRes.json()) as { report: { id: string } };

    const context = await setupContext(browser);
    const page = await context.newPage();
    const overviewUrl = `${server.base}/?q=keyword+research&loc=2840&lang=en`;

    await shot(page, `${server.base}/`, path.join(SHOTS, 'landing.png'), { viewport: { width: 1440, height: 1000 }, waitForText: 'Find the keywords worth winning' });
    await shot(page, overviewUrl, path.join(SHOTS, 'overview.png'), { viewport: { width: 1440, height: 1000 }, waitForText: 'Search volume history' });
    await shot(page, `${overviewUrl}&tab=matching`, path.join(SHOTS, 'matching.png'), { viewport: { width: 1440, height: 1000 }, waitForText: 'keyword research tools' });
    await shot(page, `${overviewUrl}&tab=serp`, path.join(SHOTS, 'serp.png'), { viewport: { width: 1440, height: 1000 }, waitForText: 'semrush.com', fullPage: true });
    await shot(page, `${server.base}/settings`, path.join(SHOTS, 'settings.png'), { viewport: { width: 1440, height: 1000 }, waitForText: 'How metrics map to DataForSEO', fullPage: true });
    await shot(page, `${server.base}/reports`, path.join(SHOTS, 'reports.png'), { viewport: { width: 1440, height: 1000 }, waitForText: 'Keyword Research — Q1 Content Plan' });
    await shot(page, `${server.base}/reports/${reportData.report.id}`, path.join(SHOTS, 'report.png'), { viewport: { width: 1440, height: 1000 }, waitForText: 'Keyword Research — Q1 Content Plan', fullPage: true });
    await shot(page, overviewUrl, HERO_APP_TMP, { viewport: { width: 1440, height: 908 }, waitForText: 'Search volume history' });
    await context.close();

    const themeIds: Array<[string, 'light' | 'dark']> = [
      ['original', 'light'],
      ['queryfern-dark', 'dark'],
      ['solarized-light', 'light'],
      ['dracula', 'dark'],
      ['github-light', 'light'],
      ['monokai', 'dark'],
      ['catppuccin-latte', 'light'],
      ['nord', 'dark'],
      ['rose-pine-dawn', 'light'],
      ['one-dark', 'dark'],
    ];
    for (const [id, mode] of themeIds) {
      const prefs = mode === 'light' ? { mode: 'light', light: id, dark: 'queryfern-dark' } : { mode: 'dark', light: 'original', dark: id };
      const themeContext = await setupContext(browser, 'en', prefs);
      const themePage = await themeContext.newPage();
      await shot(themePage, overviewUrl, path.join(THEMES, `${id}.png`), { viewport: { width: 1440, height: 900 }, waitForText: 'Search volume history' });
      await themeContext.close();
    }

    const locales = ['en', 'pl', 'es', 'uk'];
    const screens: Array<{ id: string; url: string; waitForSelector: string }> = [
      { id: 'landing', url: `${server.base}/`, waitForSelector: 'main' },
      { id: 'overview', url: overviewUrl, waitForSelector: 'article, main table' },
      { id: 'matching', url: `${overviewUrl}&tab=matching`, waitForSelector: 'table' },
      { id: 'settings', url: `${server.base}/settings`, waitForSelector: '#appearance-locale-select' },
    ];
    for (const locale of locales) {
      const gridContext = await setupContext(browser, locale);
      const gridPage = await gridContext.newPage();
      for (const screen of screens) {
        const file = path.join(GRID_TMP, `${locale}-${screen.id}.png`);
        await shot(gridPage, screen.url, file, { viewport: { width: 1280, height: 800 }, waitForSelector: screen.waitForSelector });
        await gridPage.waitForTimeout(500);
      }
      await gridContext.close();
    }

    // Compose the 4×4 multilingual grid: columns = languages, rows = screens.
    const tileWidth = 560;
    const tileHeight = Math.round((tileWidth * 800) / 1280);
    const gap = 14;
    const pad = 14;
    const gridWidth = pad * 2 + tileWidth * 4 + gap * 3;
    const gridHeight = pad * 2 + tileHeight * 4 + gap * 3;
    const tiles = screens
      .map((screen) =>
        locales
          .map((locale) => {
            const base64 = fs.readFileSync(path.join(GRID_TMP, `${locale}-${screen.id}.png`)).toString('base64');
            return `<div style="width:${tileWidth}px;height:${tileHeight}px;border-radius:10px;overflow:hidden;background:#fff;box-shadow:0 8px 24px rgba(0,0,0,.25)"><img src="data:image/png;base64,${base64}" style="display:block;width:100%;height:100%;object-fit:cover" /></div>`;
          })
          .join(''),
      )
      .join('');
    const gridContext = await browser.newContext({ viewport: { width: gridWidth, height: gridHeight }, deviceScaleFactor: 1 });
    const gridPage = await gridContext.newPage();
    await gridPage.setContent(
      `<!doctype html><html><body style="margin:0;padding:${pad}px;width:${gridWidth}px;height:${gridHeight}px;box-sizing:border-box;background:#0c231d;display:grid;grid-template-columns:repeat(4, ${tileWidth}px);gap:${gap}px;font-family:sans-serif">${tiles}</body></html>`,
      { waitUntil: 'load' },
    );
    await gridPage.waitForTimeout(300);
    await gridPage.screenshot({ path: path.join(SHOTS, 'multilingual.png') });
    await gridContext.close();

    // Refresh the README hero: keep the brand artwork on the left and replace the app screenshot on the right.
    const heroPath = path.join(ROOT, 'docs', 'hero.png');
    const heroBase = fs.readFileSync(heroPath).toString('base64');
    const heroAppBase = fs.readFileSync(HERO_APP_TMP).toString('base64');
    const heroContext = await browser.newContext({ viewport: { width: 2048, height: 768 }, deviceScaleFactor: 1 });
    const heroPage = await heroContext.newPage();
    await heroPage.setContent(
      `<!doctype html><html><body style="margin:0;width:2048px;height:768px;overflow:hidden;background:#000"><div style="position:relative;width:2048px;height:768px;background:url(data:image/png;base64,${heroBase}) center/cover no-repeat"><div style="position:absolute;left:1058px;top:90px;width:926px;height:584px;border-radius:16px;overflow:hidden;background:#fff;box-shadow:0 18px 40px rgba(0,0,0,.35)"><img src="data:image/png;base64,${heroAppBase}" style="display:block;width:100%;height:100%;object-fit:cover" /></div></div></body></html>`,
      { waitUntil: 'load' },
    );
    await heroPage.waitForTimeout(300);
    await heroPage.screenshot({ path: heroPath });
    await heroContext.close();
  } finally {
    await browser.close();
    await server.stop();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
