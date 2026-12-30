import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Copy,
  Check,
  Download,
  RefreshCw,
  Mail,
  Clock,
  Globe,
  ArrowRight,
  Zap,
} from 'lucide-react';
import {
  ALL_WEEK_DAYS,
  type AutomationChecklist,
  type NewsletterSendRecord,
  type NewsletterSettings,
  type RssSource,
  type SignupFormConfig,
  type Subscriber,
  type WeekDay,
} from '../types.ts';
import { generateAppsScriptCode } from '../services/appsScriptGenerator.ts';
import { triggerFileDownload } from '../services/storage.ts';

interface AutomationTabProps {
  settings: NewsletterSettings;
  sources: RssSource[];
  subscribers: Subscriber[];
  forms: SignupFormConfig[];
  sendHistory: NewsletterSendRecord[];
  senderEmail: string;
  checklist: AutomationChecklist;
  isFetching: boolean;
  onChangeSettings: (next: NewsletterSettings) => void;
  onChangeChecklist: (next: AutomationChecklist) => void;
  onFetchNow: () => void;
  onNavigate: (tab: 'overview' | 'feed' | 'subscribers' | 'newsletter' | 'forms' | 'settings') => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function AutomationTab({
  settings,
  sources,
  subscribers,
  forms,
  sendHistory,
  senderEmail,
  checklist,
  isFetching,
  onChangeSettings,
  onChangeChecklist,
  onFetchNow,
  onNavigate,
  onNotify,
}: AutomationTabProps) {
  const [copiedScript, setCopiedScript] = useState(false);

  const activeSourcesCount = sources.filter((s) => s.active).length;
  const activeSubscribersCount = subscribers.filter((s) => s.selected && !s.unsubscribed).length;
  const hasSentTest = sendHistory.some((r) => r.isTest && r.sentCount > 0);
  const activeFormsCount = forms.filter((f) => f.active).length;

  const derivedSteps = useMemo(
    () => [
      {
        key: 'gmailConnected' as const,
        title: 'Connect Gmail account',
        detail: senderEmail ? `Connected as ${senderEmail}` : 'Sign in with Google to authorize sending.',
        done: Boolean(senderEmail),
        locked: true,
        actionLabel: null,
        onAction: undefined,
      },
      {
        key: 'sourcesReviewed' as const,
        title: 'Review active RSS research sources',
        detail: `${activeSourcesCount} active feed${activeSourcesCount === 1 ? '' : 's'} ready for daily discovery.`,
        done: checklist.sourcesReviewed || activeSourcesCount >= 5,
        locked: false,
        actionLabel: 'Manage sources',
        onAction: () => onNavigate('settings'),
      },
      {
        key: 'subscribersAdded' as const,
        title: 'Add newsletter subscribers',
        detail: `${activeSubscribersCount} selected subscriber${activeSubscribersCount === 1 ? '' : 's'} ready to receive digests.`,
        done: activeSubscribersCount > 0 || checklist.subscribersAdded,
        locked: false,
        actionLabel: 'Subscribers',
        onAction: () => onNavigate('subscribers'),
      },
      {
        key: 'googleSheetConnected' as const,
        title: 'Connect Google Sheet for subscriber sync',
        detail: checklist.googleSheetConnected
          ? 'Connected to Google Sheets for two-way backup and signup logging.'
          : 'Optional: link a spreadsheet to import/export subscribers and auto-log website signups.',
        done: checklist.googleSheetConnected,
        locked: false,
        actionLabel: 'Subscribers',
        onAction: () => onNavigate('subscribers'),
      },
      {
        key: 'websiteFormConnected' as const,
        title: 'Connect website signup form',
        detail: `${activeFormsCount} active website form${activeFormsCount === 1 ? '' : 's'} configured for automatic capture.`,
        done: checklist.websiteFormConnected,
        locked: false,
        actionLabel: 'Open Forms',
        onAction: () => onNavigate('forms'),
      },
      {
        key: 'testEmailSent' as const,
        title: 'Send a test newsletter email',
        detail: hasSentTest
          ? 'Test delivery confirmed through Gmail.'
          : 'Verify inbox formatting before enabling daily sends.',
        done: hasSentTest || checklist.testEmailSent,
        locked: false,
        actionLabel: 'Newsletter',
        onAction: () => onNavigate('newsletter'),
      },
      {
        key: 'appsScriptCopied' as const,
        title: 'Copy free Google Apps Script runner',
        detail: 'Runs unattended on Google servers with zero paid hosting.',
        done: checklist.appsScriptCopied,
        locked: false,
        actionLabel: null,
        onAction: undefined,
      },
      {
        key: 'dailyTriggerInstalled' as const,
        title: 'Activate daily time-driven trigger',
        detail: `Run installDailyTrigger() once in script.google.com for ${settings.scheduleTime} daily delivery.`,
        done: checklist.dailyTriggerInstalled,
        locked: false,
        actionLabel: null,
        onAction: undefined,
      },
    ],
    [
      senderEmail,
      activeSourcesCount,
      activeSubscribersCount,
      activeFormsCount,
      hasSentTest,
      checklist,
      settings.scheduleTime,
      onNavigate,
    ]
  );

  const completedCount = derivedSteps.filter((s) => s.done).length;
  const progressPct = Math.round((completedCount / derivedSteps.length) * 100);

  const appsScriptCode = useMemo(
    () =>
      generateAppsScriptCode({
        sources,
        subscribers,
        settings,
        senderEmail,
      }),
    [sources, subscribers, settings, senderEmail]
  );

  const handleToggleDay = (day: WeekDay) => {
    const current = settings.scheduleDays || ALL_WEEK_DAYS;
    const exists = current.includes(day);
    const next = exists
      ? current.filter((d) => d !== day)
      : ALL_WEEK_DAYS.filter((d) => current.includes(d) || d === day);
    if (next.length === 0) {
      onNotify('Select at least one active day for the schedule.', 'info');
      return;
    }
    onChangeSettings({ ...settings, scheduleDays: next });
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(appsScriptCode);
      setCopiedScript(true);
      onChangeChecklist({ ...checklist, appsScriptCopied: true });
      onNotify('Google Apps Script copied to clipboard.', 'success');
      setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      onNotify('Unable to copy automatically. Select the code block and copy manually.', 'error');
    }
  };

  const handleDownloadScript = () => {
    triggerFileDownload('InnovationRadarAI-Code.gs', appsScriptCode, 'text/plain;charset=utf-8');
    onChangeChecklist({ ...checklist, appsScriptCopied: true });
    onNotify('Downloaded InnovationRadarAI-Code.gs.', 'success');
  };

  return (
    <div className="space-y-8">
      {/* Guided Setup Overview */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900">
              Automation Setup Guide
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Follow these steps once to automate innovation research, website subscriber capture, and daily Gmail newsletters for free.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right">
              <div className="text-sm font-semibold text-slate-900 tabular-nums">
                {completedCount} of {derivedSteps.length} ready
              </div>
              <div className="text-xs text-slate-500 tabular-nums">{progressPct}% complete</div>
            </div>
            <button
              type="button"
              onClick={onFetchNow}
              disabled={isFetching}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
              Run Pipeline Now
            </button>
          </div>
        </div>

        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full bg-blue-700 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
          {derivedSteps.map((step) => (
            <div
              key={step.key}
              className="px-4 py-3.5 bg-white hover:bg-slate-50/70 transition-colors flex items-center justify-between gap-4"
            >
              <button
                type="button"
                disabled={step.locked}
                onClick={() => {
                  if (step.locked) return;
                  onChangeChecklist({ ...checklist, [step.key]: !checklist[step.key] });
                }}
                className="flex items-start gap-3 text-left min-w-0 flex-1 disabled:cursor-default"
              >
                {step.done ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-300 mt-0.5 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className={`text-sm font-medium ${step.done ? 'text-slate-900' : 'text-slate-800'}`}>
                    {step.title}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{step.detail}</div>
                </div>
              </button>

              {step.actionLabel && step.onAction && (
                <button
                  type="button"
                  onClick={step.onAction}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  {step.actionLabel}
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Mode & Schedule configuration */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-blue-700" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Delivery &amp; Form Sync Rules
            </h3>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onChangeSettings({ ...settings, automationMode: 'fetch_and_send' })}
                className={`text-left p-3.5 rounded-lg border transition-colors ${
                  settings.automationMode === 'fetch_and_send'
                    ? 'border-blue-700 bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900">
                  Manual Fetch &amp; Send
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  After fetching feeds, immediately opens send confirmation for your selected list.
                </div>
              </button>

              <button
                type="button"
                onClick={() => onChangeSettings({ ...settings, automationMode: 'preview_first' })}
                className={`text-left p-3.5 rounded-lg border transition-colors ${
                  settings.automationMode === 'preview_first'
                    ? 'border-blue-700 bg-blue-50/70'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="text-xs font-semibold text-slate-900">
                  Preview Before Sending
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  Fetches and ranks articles into the Newsletter preview so you choose when to send.
                </div>
              </button>
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-3">
              <label className="flex items-start justify-between gap-4 cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    Auto-import website form signups
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Automatically adds valid new submissions from connected website forms to Subscribers.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.autoImportFormSubscribers}
                  onChange={(e) =>
                    onChangeSettings({
                      ...settings,
                      autoImportFormSubscribers: e.target.checked,
                    })
                  }
                  className="w-4 h-4 mt-0.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
              </label>

              <label className="flex items-start justify-between gap-4 cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    Auto-select new signups for delivery
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Includes newly subscribed website visitors in the next newsletter automatically.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.autoSelectFormSubscribers}
                  onChange={(e) =>
                    onChangeSettings({
                      ...settings,
                      autoSelectFormSubscribers: e.target.checked,
                    })
                  }
                  className="w-4 h-4 mt-0.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
              </label>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-700" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Schedule Preferences
            </h3>
          </div>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-xs font-semibold text-slate-900">
                Enable scheduled automation
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Runs while this tab stays open, and sets your preferred hour in Google Apps Script.
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.scheduleEnabled}
              onChange={(e) =>
                onChangeSettings({ ...settings, scheduleEnabled: e.target.checked })
              }
              className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="auto-time" className="block text-xs font-medium text-slate-700 mb-1">
                Preferred send time
              </label>
              <input
                id="auto-time"
                type="time"
                value={settings.scheduleTime}
                onChange={(e) =>
                  onChangeSettings({ ...settings, scheduleTime: e.target.value })
                }
                className="w-full h-10 px-3 text-sm font-mono rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label htmlFor="auto-tz" className="block text-xs font-medium text-slate-700 mb-1">
                Timezone
              </label>
              <input
                id="auto-tz"
                type="text"
                value={settings.scheduleTimezone}
                onChange={(e) =>
                  onChangeSettings({ ...settings, scheduleTimezone: e.target.value })
                }
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-700 mb-2">Active days</div>
            <div className="flex flex-wrap gap-1.5">
              {ALL_WEEK_DAYS.map((day) => {
                const active = (settings.scheduleDays || ALL_WEEK_DAYS).includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => handleToggleDay(day)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Free 24/7 Google Apps Script Setup */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Mail className="w-4 h-4 text-blue-700 shrink-0" />
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Free 24/7 Cloud Automation (Google Apps Script)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pre-configured with {activeSourcesCount} feeds, {activeSubscribersCount} subscribers, and daily trigger at {settings.scheduleTime}.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDownloadScript}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download .gs
            </button>
            <button
              type="button"
              onClick={handleCopyScript}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap"
            >
              {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedScript ? 'Copied Code.gs' : 'Copy Code.gs'}
            </button>
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs text-slate-600">
          <div>
            <div className="font-semibold text-slate-900">Step 1 · Create Project</div>
            <p className="mt-1">Open <span className="font-mono">script.google.com</span> and click New project.</p>
          </div>
          <div>
            <div className="font-semibold text-slate-900">Step 2 · Paste Code</div>
            <p className="mt-1">Replace everything in <span className="font-mono">Code.gs</span> with the script below and save.</p>
          </div>
          <div>
            <div className="font-semibold text-slate-900">Step 3 · Authorize Gmail</div>
            <p className="mt-1">Run <span className="font-mono">runDailyNewsletter</span> once to approve sending via Gmail.</p>
          </div>
          <div>
            <div className="font-semibold text-slate-900">Step 4 · Start Schedule</div>
            <p className="mt-1">Run <span className="font-mono">installDailyTrigger</span> once to run daily automatically.</p>
          </div>
        </div>

        <pre className="p-5 bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto max-h-96 leading-relaxed">
          <code>{appsScriptCode}</code>
        </pre>

        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>Need a website form to grow your subscriber list automatically?</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('forms')}
            className="font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
          >
            Create &amp; connect website forms →
          </button>
        </div>
      </section>
    </div>
  );
}
