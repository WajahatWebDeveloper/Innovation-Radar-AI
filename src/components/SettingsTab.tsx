import { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  RotateCcw,
  Copy,
  Check,
  Loader2,
  Clock,
  Rss,
  Mail,
} from 'lucide-react';
import {
  DEFAULT_RSS_SOURCES,
  INDUSTRIES,
  type Industry,
  type NewsletterSettings,
  type RssSource,
  type Subscriber,
} from '../types.ts';
import { generateAppsScriptCode } from '../services/appsScriptGenerator.ts';

interface SettingsTabProps {
  sources: RssSource[];
  settings: NewsletterSettings;
  subscribers: Subscriber[];
  senderEmail: string;
  onChangeSources: (next: RssSource[]) => void;
  onChangeSettings: (next: NewsletterSettings) => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function SettingsTab({
  sources,
  settings,
  subscribers,
  senderEmail,
  onChangeSources,
  onChangeSettings,
  onNotify,
}: SettingsTabProps) {
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newIndustry, setNewIndustry] = useState<Industry>('Emerging Technologies');
  const [isValidating, setIsValidating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);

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

  const handleToggleSource = (id: string) => {
    onChangeSources(
      sources.map((s) => (s.id === id ? { ...s, active: !s.active } : s))
    );
  };

  const handleRemoveSource = (id: string) => {
    onChangeSources(sources.filter((s) => s.id !== id));
    onNotify('RSS source removed.', 'info');
  };

  const handleResetSources = () => {
    onChangeSources(DEFAULT_RSS_SOURCES);
    onNotify('Restored default curated research feeds.', 'success');
  };

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    const trimmedUrl = newUrl.trim();
    const trimmedName = newName.trim();
    if (!trimmedName || !trimmedUrl) {
      setValidationError('Enter both a source name and feed URL.');
      return;
    }
    if (sources.some((s) => s.url.toLowerCase() === trimmedUrl.toLowerCase())) {
      setValidationError('This feed URL is already in your source list.');
      return;
    }

    setIsValidating(true);
    try {
      const resp = await fetch('/api/validate-feed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmedUrl }),
      });
      const rawText = await resp.text();
      let data: { ok: boolean; itemsFound?: number; feedTitle?: string; error?: string } | null = null;
      try {
        data = JSON.parse(rawText) as { ok: boolean; itemsFound?: number; feedTitle?: string; error?: string };
      } catch {
        data = null;
      }
      if (!data) {
        setValidationError('Could not reach the feed validator right now. Please try again in a moment.');
        return;
      }
      if (!resp.ok || !data.ok) {
        setValidationError(data.error || 'Could not verify this RSS or Atom feed.');
        return;
      }

      const next: RssSource = {
        id: `custom-${Date.now()}`,
        name: trimmedName,
        url: trimmedUrl,
        defaultIndustry: newIndustry,
        category: 'Custom Source',
        active: true,
      };
      onChangeSources([next, ...sources]);
      setNewName('');
      setNewUrl('');
      onNotify(
        `Added ${trimmedName} (${data.itemsFound ?? 0} live items detected).`,
        'success'
      );
    } catch {
      setValidationError('Network error while validating feed URL.');
    } finally {
      setIsValidating(false);
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(appsScriptCode);
      setCopiedScript(true);
      onNotify('Google Apps Script copied to clipboard.', 'success');
      setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      onNotify('Unable to copy automatically. Select the code block and copy manually.', 'error');
    }
  };

  return (
    <div className="space-y-8">
      {/* Newsletter & Automation Preferences */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4 text-blue-700" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Newsletter Preferences
            </h2>
          </div>

          <div className="space-y-3 text-sm">
            <div>
              <label htmlFor="sender-name" className="block text-xs font-medium text-slate-700 mb-1">
                Sender display name
              </label>
              <input
                id="sender-name"
                type="text"
                value={settings.senderName}
                onChange={(e) =>
                  onChangeSettings({ ...settings, senderName: e.target.value })
                }
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="reply-to" className="block text-xs font-medium text-slate-700 mb-1">
                  Reply-To email (optional)
                </label>
                <input
                  id="reply-to"
                  type="email"
                  value={settings.replyToEmail}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, replyToEmail: e.target.value })
                  }
                  placeholder={senderEmail}
                  className="w-full h-10 px-3 text-sm font-mono rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label htmlFor="unsub-email" className="block text-xs font-medium text-slate-700 mb-1">
                  Unsubscribe contact email
                </label>
                <input
                  id="unsub-email"
                  type="email"
                  value={settings.unsubscribeEmail}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, unsubscribeEmail: e.target.value })
                  }
                  placeholder={senderEmail}
                  className="w-full h-10 px-3 text-sm font-mono rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="intro-note" className="block text-xs font-medium text-slate-700 mb-1">
                Opening introduction
              </label>
              <textarea
                id="intro-note"
                rows={3}
                value={settings.introNote}
                onChange={(e) =>
                  onChangeSettings({ ...settings, introNote: e.target.value })
                }
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 resize-y"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="max-ind" className="block text-xs font-medium text-slate-700 mb-1">
                  Max articles per industry
                </label>
                <input
                  id="max-ind"
                  type="number"
                  min={1}
                  max={10}
                  value={settings.maxArticlesPerIndustry}
                  onChange={(e) =>
                    onChangeSettings({
                      ...settings,
                      maxArticlesPerIndustry: Math.max(1, Math.min(10, Number(e.target.value) || 3)),
                    })
                  }
                  className="w-full h-10 px-3 text-sm tabular-nums rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label htmlFor="limit-warn" className="block text-xs font-medium text-slate-700 mb-1">
                  Daily limit warning
                </label>
                <input
                  id="limit-warn"
                  type="number"
                  min={10}
                  max={2000}
                  value={settings.gmailDailyLimitWarning}
                  onChange={(e) =>
                    onChangeSettings({
                      ...settings,
                      gmailDailyLimitWarning: Math.max(10, Math.min(2000, Number(e.target.value) || 450)),
                    })
                  }
                  className="w-full h-10 px-3 text-sm tabular-nums rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-700" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Automation &amp; Daily Schedule
            </h2>
          </div>

          <div className="space-y-4 text-sm">
            <div>
              <div className="text-xs font-medium text-slate-700 mb-2">
                Manual fetch behavior
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onChangeSettings({ ...settings, automationMode: 'fetch_and_send' })
                  }
                  className={`text-left p-3 rounded-lg border transition-colors ${
                    settings.automationMode === 'fetch_and_send'
                      ? 'border-blue-700 bg-blue-50/70 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900">
                    Mode 1: Fetch &amp; Send
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Prompts to confirm and send immediately after fetching.
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeSettings({ ...settings, automationMode: 'preview_first' })
                  }
                  className={`text-left p-3 rounded-lg border transition-colors ${
                    settings.automationMode === 'preview_first'
                      ? 'border-blue-700 bg-blue-50/70 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900">
                    Mode 2: Preview First
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Fetches and ranks articles so you can review before sending.
                  </div>
                </button>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-3">
              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-slate-900">
                    Daily schedule time
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Used for in-tab reminders and your free Google Apps Script trigger below.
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

              <div className="flex items-center gap-3">
                <input
                  type="time"
                  value={settings.scheduleTime}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, scheduleTime: e.target.value })
                  }
                  className="h-10 px-3 text-sm font-mono rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <span className="text-xs text-slate-500">
                  {settings.scheduleTimezone}
                </span>
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                Because browsers cannot run background jobs after closing a tab, use the free Google Apps Script below for hands-off 24/7 daily delivery using Google’s own servers and Gmail quota.
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* RSS Sources Management */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Rss className="w-4 h-4 text-blue-700" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              RSS &amp; Atom Research Sources ({sources.filter((s) => s.active).length} active)
            </h2>
          </div>
          <button
            type="button"
            onClick={handleResetSources}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restore defaults
          </button>
        </div>

        <form
          onSubmit={handleAddSource}
          className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Source name (e.g., Stanford News)"
              className="md:col-span-3 h-10 px-3 text-sm rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <input
              type="url"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="https://example.edu/rss.xml"
              className="md:col-span-5 h-10 px-3 text-sm font-mono rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <select
              value={newIndustry}
              onChange={(e) => setNewIndustry(e.target.value as Industry)}
              className="md:col-span-2 h-10 px-2.5 text-xs rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {INDUSTRIES.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={isValidating}
              className="md:col-span-2 inline-flex items-center justify-center gap-1.5 h-10 px-4 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {isValidating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              {isValidating ? 'Testing...' : 'Add Source'}
            </button>
          </div>
          {validationError && (
            <p className="text-xs text-red-700">{validationError}</p>
          )}
        </form>

        <div className="divide-y divide-slate-100">
          {sources.map((src) => (
            <div
              key={src.id}
              className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
            >
              <label className="flex items-center gap-3 min-w-0 cursor-pointer flex-1">
                <input
                  type="checkbox"
                  checked={src.active}
                  onChange={() => handleToggleSource(src.id)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600 shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 text-sm font-medium text-slate-900">
                    <span className={src.active ? 'text-slate-900' : 'text-slate-400'}>
                      {src.name}
                    </span>
                    <span className="text-xs font-normal text-slate-400">
                      · {src.defaultIndustry}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-slate-500 truncate">
                    {src.url}
                  </div>
                </div>
              </label>

              <button
                type="button"
                onClick={() => handleRemoveSource(src.id)}
                className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded transition-colors shrink-0"
                aria-label={`Remove ${src.name}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Free Google Apps Script Automated Daily Runner */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Free Unattended Daily Automation (Google Apps Script)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Uses Google’s free built-in MailApp &amp; time-driven triggers—pre-filled with your active sources, subscribers, and {settings.scheduleTime} schedule.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyScript}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            {copiedScript ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedScript ? 'Copied Script' : 'Copy Code.gs'}
          </button>
        </div>

        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 text-xs text-slate-600 grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <div className="font-semibold text-slate-900">1. Open Apps Script</div>
            <p className="mt-0.5">Visit <span className="font-mono">script.google.com</span> and create a new project.</p>
          </div>
          <div>
            <div className="font-semibold text-slate-900">2. Paste Code.gs</div>
            <p className="mt-0.5">Replace the editor contents with the copied script and save.</p>
          </div>
          <div>
            <div className="font-semibold text-slate-900">3. Authorize Once</div>
            <p className="mt-0.5">Run <span className="font-mono">runDailyNewsletter</span> to approve Gmail sending.</p>
          </div>
          <div>
            <div className="font-semibold text-slate-900">4. Enable Schedule</div>
            <p className="mt-0.5">Run <span className="font-mono">installDailyTrigger</span> to send every day for free.</p>
          </div>
        </div>

        <pre className="p-5 bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto max-h-80 leading-relaxed">
          <code>{appsScriptCode}</code>
        </pre>
      </section>
    </div>
  );
}
