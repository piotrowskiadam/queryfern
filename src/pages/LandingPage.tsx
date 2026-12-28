import React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, BarChart3, Clock3, FolderKanban, Lightbulb, ListTree, Search, Sparkles, Trash2 } from 'lucide-react';
import { SearchBar } from '../components/SearchBar';
import { useLocations } from '../lib/hooks';
import { clearRecentSearches, getMarketPrefs, useRecentSearches } from '../lib/recent';
import { formatRelative } from '../lib/format';
import { useI18n } from '../i18n/I18nProvider';

const QUICK_SEARCHES = ['keyword research', 'project management software', 'best coffee grinder', 'digital marketing'];

const FEATURES = [
  {
    icon: BarChart3,
    title: 'Overview',
    text: 'Search volume, Keyword Difficulty, CPC, intent, traffic potential, and a 12-month trend in one read.',
  },
  {
    icon: Lightbulb,
    title: 'Keyword ideas',
    text: 'Matching terms, related terms, and Google Ads suggestions enriched with KD and intent — filterable by volume, KD, intent, and SERP features.',
  },
  {
    icon: ListTree,
    title: 'SERP overview',
    text: 'Top-ranking pages with domain and page rank, backlinks, estimated traffic from the query, and the features on the page.',
  },
  {
    icon: FolderKanban,
    title: 'Keyword lists',
    text: 'Save promising keywords, see their search volume and metrics in one table, and export or copy them as CSV.',
  },
];

export function LandingPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const locationsQuery = useLocations();
  const locations = locationsQuery.data?.locations || [];
  const recent = useRecentSearches();
  const prefs = getMarketPrefs();
  const loc = Number(searchParams.get('loc')) || prefs.locationCode;
  const lang = searchParams.get('lang') || prefs.languageCode;

  const openQuick = (keyword: string) => {
    const params = new URLSearchParams({ q: keyword, loc: String(loc), lang });
    navigate(`/?${params.toString()}`);
  };

  return (
    <div className="relative overflow-hidden">
      <div className="dot-grid pointer-events-none absolute inset-x-0 top-0 h-[420px] opacity-45 [mask-image:linear-gradient(to_bottom,black,transparent)]" aria-hidden="true" />
      <div className="relative mx-auto max-w-[1180px] px-5 pb-20 pt-10 sm:px-8 sm:pt-14 lg:pt-16">
        <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-[11.5px] font-medium text-ink-2 shadow-sm">
              <span className="grid h-4 w-4 place-items-center rounded-full bg-lime text-on-accent">
                <Sparkles size={10} strokeWidth={2.4} />
              </span>
              {t('Keyword research workspace')}
              <span className="text-muted-2">·</span>
              <span className="text-muted">{t('DataForSEO data')}</span>
            </div>
            <h1 className="font-display mt-6 max-w-[760px] text-[46px] font-semibold leading-[0.96] tracking-[-0.045em] text-ink sm:text-[62px] lg:text-[72px]">
              {t('Find the keywords')}{' '}
              <span className="relative inline-block whitespace-nowrap">
                <span className="absolute inset-x-0 bottom-[0.08em] -z-0 h-[0.24em] -rotate-[1.2deg] rounded-sm bg-lime" aria-hidden="true" />
                <span className="relative">{t('worth winning.')}</span>
              </span>
            </h1>
            <p className="mt-5 max-w-[600px] text-[15px] leading-relaxed text-muted sm:text-[16px]">
              {t('Search any keyword to see its search volume, ranking difficulty, traffic potential, live SERP, and hundreds of keyword ideas — all in one fast workspace.')}
            </p>

            <div className="mt-7 max-w-[820px]">
              <SearchBar variant="hero" />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="mr-1 text-[12px] font-medium text-muted">{t('Try a search')}</span>
              {QUICK_SEARCHES.map((keyword) => (
                <button
                  key={keyword}
                  type="button"
                  onClick={() => openQuick(keyword)}
                  className="focus-ring inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/80 px-3 py-1.5 text-[12px] font-medium text-ink-2 transition hover:border-ink/30 hover:bg-elevated hover:text-ink"
                >
                  {keyword}
                  <ArrowRight size={12} className="text-muted-2" />
                </button>
              ))}
            </div>
          </div>

          <aside className="hidden xl:block">
            <div className="card overflow-hidden p-5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted">{t('In this workspace')}</span>
                <span className="h-2 w-2 rounded-full bg-lime-2 ring-4 ring-lime/30" />
              </div>
              <div className="mt-4 space-y-3.5">
                {[
                  ['Volume & trend', 'Avg. monthly searches'],
                  ['Keyword Difficulty', '0–100 ranking score'],
                  ['Traffic potential', 'Top page ETV estimate'],
                  ['SERP overview', 'Top 10 pages & links'],
                  ['Ideas', 'Matching, related, more'],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-3 border-b border-line/70 pb-3 text-[12.5px] last:border-b-0 last:pb-0">
                    <span className="font-medium text-ink">{t(label)}</span>
                    <span className="text-right text-[11px] text-muted">{t(value)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-5 rounded-xl bg-contrast px-3.5 py-3 text-contrast-text">
                <div className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-white/45">{t('Pay only for what you fetch')}</div>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-white/70">
                  {t('Every request is cached locally. A live keyword overview costs about')} <span className="font-semibold text-lime">$0.012</span> {t('on DataForSEO.')}
                </p>
              </div>
            </div>
          </aside>
        </div>

        {recent.length > 0 ? (
          <section className="mt-12">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 font-display text-[19px] font-semibold text-ink">
                <Clock3 size={17} strokeWidth={2} className="text-muted" />
                {t('Pick up where you left off')}
              </h2>
              <button
                type="button"
                onClick={clearRecentSearches}
                className="focus-ring inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11.5px] font-medium text-muted transition hover:bg-surface hover:text-ink"
              >
                <Trash2 size={12} /> {t('Clear history')}
              </button>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
              {recent.slice(0, 4).map((entry) => {
                const params = new URLSearchParams({
                  q: entry.keyword,
                  loc: String(entry.locationCode),
                  lang: entry.languageCode,
                });
                return (
                  <Link
                    key={`${entry.keyword}|${entry.locationCode}|${entry.languageCode}`}
                    to={`/?${params.toString()}`}
                    className="focus-ring group rounded-2xl border border-line bg-surface px-4 py-3.5 transition hover:-translate-y-0.5 hover:border-ink/25 hover:shadow-[var(--shadow-card)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="min-w-0 break-words text-[13.5px] font-semibold text-ink [overflow-wrap:anywhere]">{entry.keyword}</span>
                      <ArrowRight size={14} className="mt-0.5 shrink-0 text-muted-2 transition group-hover:translate-x-0.5 group-hover:text-ink" />
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted">
                      <span>{entry.locationName}</span>
                      <span className="text-muted-2">·</span>
                      <span>{formatRelative(entry.timestamp)}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        ) : null}

        <section className="mt-14">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted">{t('One search, every angle')}</span>
              <h2 className="font-display mt-2 text-[28px] font-semibold leading-tight tracking-[-0.035em] text-ink sm:text-[34px]">
                {t('Everything you need to judge a keyword.')}
              </h2>
            </div>
            <p className="max-w-[360px] text-[12.5px] leading-relaxed text-muted">
              {t('Queryfern brings DataForSEO’s keyword, SERP, clickstream, and backlink data into one focused research workspace.')}
            </p>
          </div>
          <div className="mt-7 grid gap-x-8 gap-y-7 border-t border-line-strong/70 pt-7 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className="flex gap-3.5">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-surface text-ink shadow-sm">
                    <Icon size={18} strokeWidth={1.9} />
                  </span>
                  <div>
                    <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-ink">{t(feature.title)}</h3>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">{t(feature.text)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <footer className="mt-16 flex flex-col gap-2 border-t border-line pt-6 text-[11.5px] text-muted sm:flex-row sm:items-center sm:justify-between">
          <span>{t('Queryfern is an independent keyword research workspace powered by DataForSEO.')}</span>
          <span className="inline-flex items-center gap-1.5">
            <Search size={12} /> {t('Press')} <span className="kbd">/</span> {t('or')} <span className="kbd">⌘K</span> {t('to search')}
          </span>
        </footer>
      </div>
    </div>
  );
}
