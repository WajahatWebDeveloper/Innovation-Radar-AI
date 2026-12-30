import { useMemo, useState } from 'react';
import {
  Send,
  Mail,
  Monitor,
  Smartphone,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Copy,
  Check,
  RefreshCw,
} from 'lucide-react';
import {
  type DeliveryRecipientResult,
  type FetchPipelineResponse,
  type NewsletterSendRecord,
  type NewsletterSettings,
  type Subscriber,
} from '../types.ts';
import { buildNewsletterEmail } from '../services/newsletterTemplate.ts';
import { isValidEmail } from '../services/storage.ts';

export interface ActiveSendProgress {
  inProgress: boolean;
  isTest: boolean;
  completed: number;
  total: number;
  currentEmail: string;
  results: DeliveryRecipientResult[];
}

interface NewsletterTabProps {
  lastFetch: FetchPipelineResponse | null;
  subscribers: Subscriber[];
  settings: NewsletterSettings;
  senderEmail: string;
  sendHistory: NewsletterSendRecord[];
  sendProgress: ActiveSendProgress | null;
  isFetching: boolean;
  onFetchNow: () => void;
  onRequestSendTest: (testEmail: string) => void;
  onRequestSendAll: () => void;
  onCancelActiveSend: () => void;
  onNavigateSubscribers: () => void;
}

export function NewsletterTab({
  lastFetch,
  subscribers,
  settings,
  senderEmail,
  sendHistory,
  sendProgress,
  isFetching,
  onFetchNow,
  onRequestSendTest,
  onRequestSendAll,
  onCancelActiveSend,
  onNavigateSubscribers,
}: NewsletterTabProps) {
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [testEmail, setTestEmail] = useState(senderEmail);
  const [copiedHtml, setCopiedHtml] = useState(false);

  const selectedSubscribers = useMemo(
    () => subscribers.filter((s) => s.selected && !s.unsubscribed),
    [subscribers]
  );

  const built = useMemo(() => {
    return buildNewsletterEmail({
      articles: lastFetch?.articles || [],
      topFive: lastFetch?.topFive || [],
      settings,
      senderEmail,
      recipientEmail: testEmail || senderEmail,
      publishedIsoDate: lastFetch?.fetchedAt,
    });
  }, [lastFetch, settings, senderEmail, testEmail]);

  const alreadySentIssue = useMemo(() => {
    if (!lastFetch) return false;
    return sendHistory.some(
      (rec) => !rec.isTest && rec.issueKey === lastFetch.issueKey && rec.sentCount > 0
    );
  }, [lastFetch, sendHistory]);

  const handleCopyHtml = async () => {
    try {
      await navigator.clipboard.writeText(built.html);
      setCopiedHtml(true);
      setTimeout(() => setCopiedHtml(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  if (!lastFetch || lastFetch.articles.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          No newsletter ready to preview yet
        </h2>
        <p className="mt-2 text-sm text-slate-500 max-w-md mx-auto">
          Fetch the latest innovations first so we can build the Top 5 featured briefing and industry-wise HTML email digest.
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

  const pct =
    sendProgress && sendProgress.total > 0
      ? Math.round((sendProgress.completed / sendProgress.total) * 100)
      : 0;
  const liveSentCount = sendProgress
    ? sendProgress.results.filter((r) => r.status === 'sent').length
    : 0;
  const liveFailedCount = sendProgress
    ? sendProgress.results.filter((r) => r.status === 'failed').length
    : 0;

  return (
    <div className="space-y-6">
      {/* Delivery controls bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-500">Subject line</div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              {built.subject}
            </h2>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
              <span>From: {settings.senderName} ({senderEmail})</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{lastFetch.topFive.length} Top picks</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{built.industryGroups.length} industry sections</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">Issue {lastFetch.issueKey}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyHtml}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              {copiedHtml ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedHtml ? 'Copied HTML' : 'Copy HTML'}
            </button>
            <button
              type="button"
              onClick={onRequestSendAll}
              disabled={selectedSubscribers.length === 0 || Boolean(sendProgress?.inProgress)}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              Send to {selectedSubscribers.length} Subscriber{selectedSubscribers.length === 1 ? '' : 's'}
            </button>
          </div>
        </div>

        {alreadySentIssue && (
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
            <span>
              This issue (<span className="font-mono">{lastFetch.issueKey}</span>) was already sent previously. Duplicate-send protection will ask for confirmation before resending.
            </span>
          </div>
        )}

        {/* Test send & empty subscriber prompt */}
        <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (isValidEmail(testEmail)) onRequestSendTest(testEmail.trim().toLowerCase());
            }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 max-w-md"
          >
            <input
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="test@example.com"
              className="flex-1 h-9 px-3 text-xs font-mono rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <button
              type="submit"
              disabled={!isValidEmail(testEmail) || Boolean(sendProgress?.inProgress)}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200/70 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Mail className="w-3.5 h-3.5" />
              Send Test Email
            </button>
          </form>

          {selectedSubscribers.length === 0 && (
            <button
              type="button"
              onClick={onNavigateSubscribers}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 text-left sm:text-right"
            >
              Add or select subscribers to enable bulk delivery →
            </button>
          )}
        </div>

        {/* Live sending progress */}
        {sendProgress && (
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-4 text-xs">
              <div className="font-medium text-slate-900">
                {sendProgress.inProgress
                  ? `Sending ${sendProgress.isTest ? 'test email' : 'newsletter'} to ${sendProgress.currentEmail}...`
                  : `Delivery ${liveFailedCount > 0 ? 'finished with errors' : 'complete'}`}
              </div>
              <div className="flex items-center gap-3 tabular-nums">
                <span className="text-emerald-700 font-medium">{liveSentCount} sent</span>
                {liveFailedCount > 0 && (
                  <span className="text-red-700 font-medium">{liveFailedCount} failed</span>
                )}
                <span className="text-slate-500">
                  {sendProgress.completed}/{sendProgress.total} ({pct}%)
                </span>
                {sendProgress.inProgress && (
                  <button
                    type="button"
                    onClick={onCancelActiveSend}
                    className="text-red-700 font-medium hover:underline"
                  >
                    Stop
                  </button>
                )}
              </div>
            </div>

            <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-blue-700 transition-all duration-200"
                style={{ width: `${pct}%` }}
              />
            </div>

            <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 rounded-lg border border-slate-200 text-xs">
              {sendProgress.results.map((res, idx) => (
                <div key={`${res.email}-${idx}`} className="px-3 py-2 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    {res.status === 'sent' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-red-700 shrink-0" />
                    )}
                    <span className="font-mono text-slate-800 truncate">{res.email}</span>
                  </div>
                  <span className="text-slate-500 truncate max-w-[260px]">
                    {res.status === 'sent'
                      ? `Gmail ID: ${res.messageId}`
                      : res.error || res.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Preview + Delivery History */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-8 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Responsive Email Preview
            </h3>
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setViewport('desktop')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  viewport === 'desktop'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setViewport('mobile')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                  viewport === 'mobile'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                Mobile
              </button>
            </div>
          </div>

          <div className="bg-slate-100 p-4 flex justify-center">
            <div
              className={`transition-all duration-200 w-full rounded-lg border border-slate-200 bg-white overflow-hidden ${
                viewport === 'mobile' ? 'max-w-[390px]' : 'max-w-full'
              }`}
            >
              <iframe
                title="Newsletter HTML Preview"
                srcDoc={built.html}
                sandbox=""
                className="w-full h-[680px] border-0 bg-white"
              />
            </div>
          </div>
        </section>

        <section className="xl:col-span-4 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Delivery History
            </h3>
          </div>
          {sendHistory.length === 0 ? (
            <div className="px-5 py-10 text-xs text-slate-500 text-center">
              No emails sent yet. Send a test email to confirm your Gmail delivery works cleanly.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
              {sendHistory.map((rec) => (
                <div key={rec.id} className="px-5 py-3.5 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-900">
                      {rec.isTest ? 'Test email' : 'Newsletter dispatch'}
                    </span>
                    <span
                      className={`font-medium ${
                        rec.status === 'completed'
                          ? 'text-emerald-700'
                          : rec.status === 'partial'
                            ? 'text-amber-700'
                            : 'text-red-700'
                      }`}
                    >
                      {rec.status === 'completed'
                        ? 'Delivered'
                        : rec.status === 'partial'
                          ? 'Partial'
                          : 'Failed'}
                    </span>
                  </div>
                  <div className="text-slate-500 tabular-nums">
                    {rec.sentCount} sent · {rec.failedCount} failed ·{' '}
                    {new Date(rec.sentAt).toLocaleString()}
                  </div>
                  <div className="font-mono text-[11px] text-slate-400 truncate">
                    Issue {rec.issueKey}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
