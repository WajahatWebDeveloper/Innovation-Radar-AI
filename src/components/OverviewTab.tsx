import { useMemo } from 'react';
import {
  ArrowRight,
  ExternalLink,
  RefreshCw,
  Send,
  AlertCircle,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import {
  type FetchPipelineResponse,
  type NewsletterSendRecord,
  type NewsletterSettings,
  type RssSource,
  type Subscriber,
} from '../types.ts';
import { formatNewsletterDate } from '../services/newsletterTemplate.ts';
import { InnovationRadarScope } from './RadarAnimation.tsx';

interface OverviewTabProps {
  lastFetch: FetchPipelineResponse | null;
  subscribers: Subscriber[];
  sources: RssSource[];
  sendHistory: NewsletterSendRecord[];
  settings: NewsletterSettings;
  isFetching: boolean;
  onFetchNow: () => void;
  onNavigate: (tab: 'feed' | 'subscribers' | 'newsletter' | 'settings') => void;
}

function formatRelativeTime(iso?: string): string {
  if (!iso) return 'Not yet fetched';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60_000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  return formatNewsletterDate(iso);
}

export function OverviewTab({
  lastFetch,
  subscribers,
  sources,
  sendHistory,
  settings,
  isFetching,
  onFetchNow,
  onNavigate,
}: OverviewTabProps) {
  const activeSubscribers = subscribers.filter((s) => s.selected && !s.unsubscribed).length;
  const totalEmailsSent = sendHistory.reduce((acc, r) => acc + r.sentCount, 0);
  const lastSend = sendHistory[0] || null;
  const activeSourcesCount = sources.filter((s) => s.active).length;
  const okSourcesCount = lastFetch
    ? lastFetch.sourceResults.filter((r) => r.ok).length
    : 0;
  const failedSources = lastFetch
    ? lastFetch.sourceResults.filter((r) => !r.ok)
    : [];
  const topIds = useMemo(
    () => new Set((lastFetch?.topFive || []).map((a) => a.id)),
    [lastFetch]
  );

  return (
    <div className="space-y-8">
      {/* Primary workflow strip with live radar scope */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-4 max-w-2xl">
            <div className="space-y-2">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
                Global research to Gmail newsletter
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Fetch live articles from {activeSourcesCount} active RSS feeds, remove duplicates, classify across 18 industries, rank top breakthroughs, and prepare your responsive HTML email digest.
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span>Mode: {settings.automationMode === 'fetch_and_send' ? 'Manual Fetch & Send' : 'Preview Before Sending'}</span>
                <span aria-hidden="true">·</span>
                <span>Selected recipients: <strong className="font-medium text-slate-700 tabular-nums">{activeSubscribers}</strong></span>
                <span aria-hidden="true">·</span>
                <span>Schedule: {settings.scheduleEnabled ? `Daily at ${settings.scheduleTime}` : 'Manual'}</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onFetchNow}
                disabled={isFetching}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
                {isFetching ? 'Fetching Feeds...' : 'Fetch Latest Innovations'}
              </button>
              {lastFetch && (
                <button
                  type="button"
                  onClick={() => onNavigate('newsletter')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Send className="w-4 h-4" />
                  Review Newsletter
                </button>
              )}
            </div>
          </div>

          <div className="lg:pl-8 lg:border-l lg:border-slate-200 shrink-0">
            <InnovationRadarScope
              articles={lastFetch?.articles || []}
              topIds={topIds}
              scanning={isFetching}
              activeSourcesCount={activeSourcesCount}
            />
          </div>
        </div>
      </section>

      {/* KPI Metrics Row */}
      <section className="grid grid-cols-2 lg:grid-cols-6 gap-px bg-slate-200 rounded-xl border border-slate-200 overflow-hidden">
        <div className="bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Articles Fetched</div>
          <div className="mt-2 font-display text-2xl font-semibold text-slate-900 tabular-nums">
            {lastFetch ? lastFetch.totalRawItems : 0}
          </div>
          <div className="mt-1 text-xs text-slate-500">Raw RSS items</div>
        </div>
        <div className="bg-white p-5">
          <div className="text-xs font-medium text-slate-500">New Innovations</div>
          <div className="mt-2 font-display text-2xl font-semibold text-slate-900 tabular-nums">
            {lastFetch ? lastFetch.articles.length : 0}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {lastFetch ? `${lastFetch.duplicatesRemoved} duplicates removed` : 'After dedup & filter'}
          </div>
        </div>
        <div className="bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Subscribers</div>
          <div className="mt-2 font-display text-2xl font-semibold text-slate-900 tabular-nums">
            {subscribers.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {activeSubscribers} selected
          </div>
        </div>
        <div className="bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Emails Sent</div>
          <div className="mt-2 font-display text-2xl font-semibold text-slate-900 tabular-nums">
            {totalEmailsSent}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {sendHistory.length} dispatch{sendHistory.length === 1 ? '' : 'es'}
          </div>
        </div>
        <div className="bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Last Fetch Time</div>
          <div className="mt-2 font-display text-lg font-semibold text-slate-900 tabular-nums leading-8">
            {formatRelativeTime(lastFetch?.fetchedAt)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {lastFetch ? `${okSourcesCount}/${lastFetch.sourceResults.length} sources ok` : `${activeSourcesCount} sources ready`}
          </div>
        </div>
        <div className="bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Newsletter Status</div>
          <div className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-slate-900 leading-8">
            {!lastSend ? (
              <>
                <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                <span>Ready</span>
              </>
            ) : lastSend.status === 'completed' ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="text-emerald-800">Delivered</span>
              </>
            ) : lastSend.status === 'partial' ? (
              <>
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                <span className="text-amber-800">Partial</span>
              </>
            ) : (
              <>
                <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
                <span className="text-red-800">Failed</span>
              </>
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {lastSend
              ? `${lastSend.sentCount}/${lastSend.totalTargeted} sent · ${formatRelativeTime(lastSend.sentAt)}`
              : 'No issue sent yet'}
          </div>
        </div>
      </section>

      {/* Main 2-column content: Top 5 Discoveries + Source Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <section className="lg:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Top 5 Innovations
            </h3>
            {lastFetch && lastFetch.articles.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('feed')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
              >
                View all {lastFetch.articles.length}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {!lastFetch || lastFetch.topFive.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-900">No innovations fetched yet</p>
              <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
                Click Fetch Latest Innovations to pull real research articles from your active RSS feeds and generate your ranked Top 5 briefing.
              </p>
              <button
                type="button"
                onClick={onFetchNow}
                disabled={isFetching}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors"
              >
                <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
                Fetch Latest Innovations
              </button>
            </div>
          ) : (
            <ol className="divide-y divide-slate-200">
              {lastFetch.topFive.map((art, idx) => (
                <li key={art.id} className="px-6 py-5 hover:bg-slate-50/70 transition-colors">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                        <span className="font-mono font-medium text-slate-700 tabular-nums">
                          #{idx + 1}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-slate-700">{art.industry}</span>
                        <span aria-hidden="true">·</span>
                        <span>{art.sourceName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatNewsletterDate(art.publishedAt)}</span>
                      </div>
                      <h4 className="font-display text-base font-semibold text-slate-900 leading-snug">
                        <a
                          href={art.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:text-blue-700 transition-colors"
                        >
                          {art.title}
                        </a>
                      </h4>
                      <p className="text-sm text-slate-600 leading-relaxed line-clamp-2">
                        {art.summary}
                      </p>
                      <p className="text-xs text-slate-500 pt-0.5">
                        <span className="font-medium text-slate-700">Why it matters:</span> {art.whyItMatters}
                      </p>
                    </div>
                    <a
                      href={art.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 text-slate-400 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors shrink-0"
                      aria-label={`Open original article: ${art.title}`}
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Source fetch health */}
        <section className="lg:col-span-4 rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Source Status
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
            >
              Manage sources
            </button>
          </div>
          {!lastFetch ? (
            <div className="px-5 py-8 text-sm text-slate-500">
              <p>{activeSourcesCount} active RSS feeds configured and ready to fetch.</p>
              <ul className="mt-4 space-y-2 text-xs text-slate-600">
                {sources
                  .filter((s) => s.active)
                  .slice(0, 8)
                  .map((src) => (
                    <li key={src.id} className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-slate-700">{src.name}</span>
                      <span className="text-slate-400 shrink-0">{src.category}</span>
                    </li>
                  ))}
                {activeSourcesCount > 8 && (
                  <li className="text-slate-400">+ {activeSourcesCount - 8} more sources</li>
                )}
              </ul>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
              {lastFetch.sourceResults.map((res) => (
                <div key={res.sourceId} className="px-5 py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 truncate">{res.sourceName}</div>
                    {res.ok ? (
                      <div className="text-slate-500 mt-0.5 tabular-nums">
                        {res.itemsFound} fetched · {res.itemsKept} kept
                      </div>
                    ) : (
                      <div className="text-red-700 mt-0.5 break-words">{res.error || 'Feed unreachable'}</div>
                    )}
                  </div>
                  {res.ok ? (
                    <span className="text-emerald-700 font-medium shrink-0">OK</span>
                  ) : (
                    <span className="text-red-700 font-medium shrink-0">Failed</span>
                  )}
                </div>
              ))}
              {failedSources.length > 0 && (
                <div className="px-5 py-3 bg-amber-50/70 text-xs text-amber-900">
                  {failedSources.length} source{failedSources.length === 1 ? '' : 's'} could not be reached. Remaining feeds succeeded normally.
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
