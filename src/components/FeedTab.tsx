import { useMemo, useState } from 'react';
import {
  Search,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  RefreshCw,
} from 'lucide-react';
import { INDUSTRIES, type Industry, type InnovationArticle } from '../types.ts';
import { formatNewsletterDate } from '../services/newsletterTemplate.ts';
import { ArticleThumbnail } from './ArticleThumbnail.tsx';

interface FeedTabProps {
  articles: InnovationArticle[];
  isFetching: boolean;
  onFetchNow: () => void;
}

export function FeedTab({ articles, isFetching, onFetchNow }: FeedTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIndustry, setSelectedIndustry] = useState<'ALL' | Industry>('ALL');
  const [topOnly, setTopOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'rank' | 'newest'>('rank');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const industryCounts = useMemo(() => {
    const counts = new Map<Industry, number>();
    for (const art of articles) {
      counts.set(art.industry, (counts.get(art.industry) || 0) + 1);
    }
    return counts;
  }, [articles]);

  const activeIndustries = useMemo(() => {
    return INDUSTRIES.filter((ind) => (industryCounts.get(ind) || 0) > 0);
  }, [industryCounts]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = articles.filter((art) => {
      if (topOnly && !art.isTopPick) return false;
      if (selectedIndustry !== 'ALL' && art.industry !== selectedIndustry) return false;
      if (q) {
        const hay = `${art.title} ${art.summary} ${art.sourceName} ${art.industry}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'newest') {
      sorted.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
    } else {
      sorted.sort((a, b) => {
        if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore;
        return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
      });
    }
    return sorted;
  }, [articles, searchQuery, selectedIndustry, topOnly, sortBy]);

  if (articles.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          Your innovation feed is empty
        </h2>
        <p className="mt-2 text-sm text-slate-500 max-w-md mx-auto">
          Fetch real articles from your active RSS feeds to populate discoveries across all 18 industries.
        </p>
        <button
          type="button"
          onClick={onFetchNow}
          disabled={isFetching}
          className="mt-6 inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
          Fetch Latest Innovations
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Search & filter controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search titles, summaries, sources, or industries..."
              className="w-full h-10 pl-9 pr-3 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTopOnly((prev) => !prev)}
              className={`h-10 px-3.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                topOnly
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              Top 5 Picks
            </button>

            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg shrink-0">
              <button
                type="button"
                onClick={() => setSortBy('rank')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  sortBy === 'rank'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Highest Ranked
              </button>
              <button
                type="button"
                onClick={() => setSortBy('newest')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  sortBy === 'newest'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Newest First
              </button>
            </div>
          </div>
        </div>

        {/* Industry filter tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedIndustry('ALL')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
              selectedIndustry === 'ALL'
                ? 'bg-blue-700 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
            }`}
          >
            All ({articles.length})
          </button>
          {activeIndustries.map((ind) => (
            <button
              key={ind}
              type="button"
              onClick={() => setSelectedIndustry(ind)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors tabular-nums ${
                selectedIndustry === ind
                  ? 'bg-blue-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
              }`}
            >
              {ind} ({industryCounts.get(ind)})
            </button>
          ))}
        </div>
      </div>

      {/* Results count */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span className="tabular-nums">
          Showing {filtered.length} of {articles.length} curated innovation{articles.length === 1 ? '' : 's'}
        </span>
        {(searchQuery || selectedIndustry !== 'ALL' || topOnly) && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedIndustry('ALL');
              setTopOnly(false);
            }}
            className="font-medium text-blue-700 hover:text-blue-800"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Cards grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-600">
          No articles match your current search or industry filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map((art) => {
            const isExpanded = expandedId === art.id;
            return (
              <article
                key={art.id}
                className="group rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col"
              >
                <ArticleThumbnail
                  imageUrl={art.imageUrl}
                  title={art.title}
                  industry={art.industry}
                  className="w-full h-40 shrink-0"
                />

                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                    {art.isTopPick && (
                      <>
                        <span className="font-semibold text-blue-700">Top pick</span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span className="font-medium text-slate-700">{art.industry}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatNewsletterDate(art.publishedAt)}</span>
                  </div>

                  <h3 className="mt-2 font-display text-[1.05rem] font-semibold leading-snug text-slate-900">
                    <a
                      href={art.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-blue-700 transition-colors"
                    >
                      {art.title}
                    </a>
                  </h3>

                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600 line-clamp-3">
                    {art.summary}
                  </p>

                  {isExpanded && (
                    <div className="mt-4 pt-4 border-t border-slate-100 space-y-3 text-xs text-slate-600">
                      <div>
                        <div className="font-semibold text-slate-800 mb-1">Why it matters</div>
                        <p className="leading-relaxed">{art.whyItMatters}</p>
                      </div>
                      <div>
                        <div className="font-semibold text-slate-800 mb-1">Potential applications</div>
                        <ul className="list-disc pl-4 space-y-1">
                          {art.realWorldApplications.map((app) => (
                            <li key={app}>{app}</li>
                          ))}
                        </ul>
                      </div>
                      {art.rankReasons.length > 0 && (
                        <div>
                          <div className="font-semibold text-slate-800 mb-1">Ranking rationale</div>
                          <p className="text-slate-500">{art.rankReasons.join(' · ')}</p>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="mt-auto pt-4 flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : art.id)}
                      className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900 transition-colors"
                    >
                      {isExpanded ? (
                        <>
                          Less details
                          <ChevronUp className="w-3.5 h-3.5" />
                        </>
                      ) : (
                        <>
                          Briefing details
                          <ChevronDown className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>

                    <a
                      href={art.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-blue-700 hover:text-blue-800 truncate"
                    >
                      {art.sourceName}
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
