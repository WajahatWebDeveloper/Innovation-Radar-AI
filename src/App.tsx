import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  Radar,
  LayoutDashboard,
  Newspaper,
  Users,
  Mail,
  Settings,
  RefreshCw,
  LogOut,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Zap,
  ClipboardList,
} from 'lucide-react';
import {
  type AutomationChecklist,
  type DeliveryRecipientResult,
  type FetchPipelineResponse,
  type FormSubmission,
  type NewsletterSendRecord,
  type NewsletterSettings,
  type RssSource,
  type SignupFormConfig,
  type Subscriber,
} from './types.ts';
import {
  clearCachedToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './services/auth.ts';
import {
  createSubscriberId,
  loadAutomationChecklist,
  loadForms,
  loadLastFetch,
  loadSavedFormSubmissions,
  loadSendHistory,
  loadSettings,
  loadSources,
  loadSubscribers,
  normalizeEmail,
  saveAutomationChecklist,
  saveForms,
  saveFormSubmissions,
  saveLastFetch,
  saveSendHistory,
  saveSettings,
  saveSources,
  saveSubscribers,
} from './services/storage.ts';
import { buildNewsletterSubject } from './services/newsletterTemplate.ts';
import { sendNewsletterBatch } from './services/gmailService.ts';
import { GoogleSignInScreen } from './components/GoogleSignInScreen.tsx';
import { ConfirmSendModal } from './components/ConfirmSendModal.tsx';
import { OverviewTab } from './components/OverviewTab.tsx';
import { FeedTab } from './components/FeedTab.tsx';
import { SubscribersTab } from './components/SubscribersTab.tsx';
import { FormsTab } from './components/FormsTab.tsx';
import { NewsletterTab, type ActiveSendProgress } from './components/NewsletterTab.tsx';
import { AutomationTab } from './components/AutomationTab.tsx';
import { SettingsTab } from './components/SettingsTab.tsx';

type NavTab = 'overview' | 'feed' | 'subscribers' | 'forms' | 'newsletter' | 'automation' | 'settings';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'feed', label: 'Innovation Feed', icon: Newspaper },
  { id: 'subscribers', label: 'Subscribers', icon: Users },
  { id: 'forms', label: 'Forms', icon: ClipboardList },
  { id: 'newsletter', label: 'Newsletter', icon: Mail },
  { id: 'automation', label: 'Automation', icon: Zap },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface PendingSendConfirmation {
  isTest: boolean;
  recipients: string[];
  fetchData: FetchPipelineResponse;
}

interface ToastMessage {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'error';
}

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Persisted locally (zero database)
  const [subscribers, setSubscribers] = useState<Subscriber[]>(() => loadSubscribers());
  const [sources, setSources] = useState<RssSource[]>(() => loadSources());
  const [settings, setSettings] = useState<NewsletterSettings>(() => loadSettings());
  const [lastFetch, setLastFetch] = useState<FetchPipelineResponse | null>(() => loadLastFetch());
  const [sendHistory, setSendHistory] = useState<NewsletterSendRecord[]>(() => loadSendHistory());
  const [forms, setForms] = useState<SignupFormConfig[]>(() => loadForms());
  const [formSubmissions, setFormSubmissions] = useState<FormSubmission[]>(() =>
    loadSavedFormSubmissions()
  );
  const [checklist, setChecklist] = useState<AutomationChecklist>(() =>
    loadAutomationChecklist()
  );
  const [isSyncingForms, setIsSyncingForms] = useState(false);

  const [isFetching, setIsFetching] = useState(false);
  const [pipelineStage, setPipelineStage] = useState<string | null>(null);
  const [sendProgress, setSendProgress] = useState<ActiveSendProgress | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingSendConfirmation | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const abortSendRef = useRef<AbortController | null>(null);
  const subscribersRef = useRef(subscribers);
  subscribersRef.current = subscribers;
  const submissionsRef = useRef(formSubmissions);
  submissionsRef.current = formSubmissions;

  const notify = useCallback((message: string, tone: 'info' | 'success' | 'error' = 'info') => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Persist local state changes
  useEffect(() => saveSubscribers(subscribers), [subscribers]);
  useEffect(() => saveSources(sources), [sources]);
  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => saveLastFetch(lastFetch), [lastFetch]);
  useEffect(() => saveSendHistory(sendHistory), [sendHistory]);
  useEffect(() => saveForms(forms), [forms]);
  useEffect(() => saveFormSubmissions(formSubmissions), [formSubmissions]);
  useEffect(() => saveAutomationChecklist(checklist), [checklist]);

  // Sync created website forms to the server so hosted links and embed codes stay active
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/forms/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ forms }),
      signal: controller.signal,
    }).catch(() => {
      // ignore transient network errors during boot
    });
    return () => controller.abort();
  }, [forms]);

  const syncFormSubmissions = useCallback(
    async (silent = true) => {
      if (forms.length === 0) return;
      if (!silent) setIsSyncingForms(true);
      try {
        const resp = await fetch('/api/forms/submissions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            forms: forms.map((f) => ({ id: f.id, token: f.token })),
          }),
        });
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          ok: boolean;
          submissions?: FormSubmission[];
        };
        if (!data.ok || !Array.isArray(data.submissions)) return;

        const existingSubIds = new Set(submissionsRef.current.map((s) => s.id));
        const incomingNew = data.submissions.filter((item) => !existingSubIds.has(item.id));
        if (incomingNew.length === 0) {
          if (!silent) notify('No new website form submissions found.', 'info');
          return;
        }

        const existingEmailMap = new Map(
          subscribersRef.current.map((s) => [normalizeEmail(s.email), s])
        );
        const addedSubscribers: Subscriber[] = [];
        const processedIncoming: FormSubmission[] = [];

        for (const sub of incomingNew) {
          const email = normalizeEmail(sub.email);
          const already = existingEmailMap.get(email);
          if (already) {
            processedIncoming.push({
              ...sub,
              status: already.unsubscribed ? 'skipped' : 'duplicate',
            });
            continue;
          }
          if (settings.autoImportFormSubscribers) {
            const created: Subscriber = {
              id: createSubscriberId(),
              email,
              name: sub.name,
              selected: settings.autoSelectFormSubscribers,
              unsubscribed: false,
              addedAt: sub.submittedAt,
            };
            existingEmailMap.set(email, created);
            addedSubscribers.push(created);
            processedIncoming.push({ ...sub, status: 'imported' });
          } else {
            processedIncoming.push({ ...sub, status: 'new' });
          }
        }

        if (addedSubscribers.length > 0) {
          setSubscribers((prev) => [...addedSubscribers, ...prev]);
          setChecklist((prev) => ({
            ...prev,
            subscribersAdded: true,
            websiteFormConnected: true,
          }));
        }
        setFormSubmissions((prev) => [...processedIncoming, ...prev].slice(0, 300));

        if (addedSubscribers.length > 0) {
          notify(
            `Imported ${addedSubscribers.length} new website form subscriber${addedSubscribers.length === 1 ? '' : 's'}.`,
            'success'
          );
        } else if (!silent) {
          notify(`Synced ${incomingNew.length} website form submission(s).`, 'info');
        }
      } catch {
        if (!silent) notify('Unable to check website form submissions right now.', 'error');
      } finally {
        if (!silent) setIsSyncingForms(false);
      }
    },
    [forms, settings.autoImportFormSubscribers, settings.autoSelectFormSubscribers, notify]
  );

  // Poll incoming website form submissions while the dashboard is open
  useEffect(() => {
    if (needsAuth) return;
    const initial = setTimeout(() => void syncFormSubmissions(true), 1200);
    const interval = setInterval(() => void syncFormSubmissions(true), 15_000);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, [needsAuth, syncFormSubmissions]);

  const handleImportSingleSubmission = useCallback(
    (sub: FormSubmission) => {
      const email = normalizeEmail(sub.email);
      const existing = subscribersRef.current.find((s) => normalizeEmail(s.email) === email);
      if (existing) {
        setFormSubmissions((prev) =>
          prev.map((item) =>
            item.id === sub.id
              ? { ...item, status: existing.unsubscribed ? 'skipped' : 'duplicate' }
              : item
          )
        );
        notify(
          existing.unsubscribed
            ? `${email} previously unsubscribed and was not re-added.`
            : `${email} is already on your subscriber list.`,
          'info'
        );
        return;
      }
      setSubscribers((prev) => [
        {
          id: createSubscriberId(),
          email,
          name: sub.name,
          selected: settings.autoSelectFormSubscribers,
          unsubscribed: false,
          addedAt: sub.submittedAt,
        },
        ...prev,
      ]);
      setFormSubmissions((prev) =>
        prev.map((item) => (item.id === sub.id ? { ...item, status: 'imported' } : item))
      );
      setChecklist((prev) => ({
        ...prev,
        subscribersAdded: true,
        websiteFormConnected: true,
      }));
      notify(`Added ${email} to your subscriber list.`, 'success');
    },
    [settings.autoSelectFormSubscribers, notify]
  );

  // Auth listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, token) => {
        setUser(signedInUser);
        setAccessToken(token);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setAccessToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setAccessToken(result.accessToken);
      setNeedsAuth(false);
      setAuthNotice(null);
      notify(`Connected to Gmail as ${result.user.email || 'your Google account'}.`, 'success');
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Sign-in was cancelled or blocked. Please allow pop-ups and try again.';
      setAuthNotice(
        message.includes('popup-closed')
          ? 'Sign-in window was closed before completing. Please try again.'
          : message
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    abortSendRef.current?.abort();
    await logout();
    setUser(null);
    setAccessToken(null);
    setNeedsAuth(true);
    setPendingConfirm(null);
    setSendProgress(null);
  };

  const selectedRecipientEmails = useMemo(
    () => subscribers.filter((s) => s.selected && !s.unsubscribed).map((s) => s.email),
    [subscribers]
  );

  const handleFetchInnovations = useCallback(
    async (triggeredBySchedule = false) => {
      if (isFetching) return;
      const activeCount = sources.filter((s) => s.active).length;
      if (activeCount === 0) {
        notify('Enable at least one RSS source in Settings before fetching.', 'error');
        setActiveTab('settings');
        return;
      }

      setIsFetching(true);
      setPipelineStage(`Fetching ${activeCount} public RSS feeds, deduplicating, and ranking...`);

      try {
        const resp = await fetch('/api/fetch-feeds', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sources }),
        });
        const data = (await resp.json()) as FetchPipelineResponse & { error?: string };
        if (!resp.ok) {
          throw new Error(data.error || 'Failed to fetch RSS feeds.');
        }

        setLastFetch(data);
        const okCount = data.sourceResults.filter((r) => r.ok).length;
        notify(
          `Found ${data.articles.length} curated innovations from ${okCount}/${data.sourceResults.length} sources.`,
          'success'
        );

        if (data.articles.length === 0) {
          setActiveTab('overview');
          return;
        }

        if (settings.automationMode === 'fetch_and_send' || triggeredBySchedule) {
          if (selectedRecipientEmails.length > 0) {
            setActiveTab('newsletter');
            setPendingConfirm({
              isTest: false,
              recipients: selectedRecipientEmails,
              fetchData: data,
            });
          } else {
            setActiveTab('newsletter');
            notify('Newsletter generated. Add subscribers to send via Gmail.', 'info');
          }
        } else {
          setActiveTab('newsletter');
        }
      } catch (err) {
        notify(
          err instanceof Error ? err.message : 'Unable to fetch innovations right now.',
          'error'
        );
      } finally {
        setIsFetching(false);
        setPipelineStage(null);
      }
    },
    [isFetching, sources, settings.automationMode, selectedRecipientEmails, notify]
  );

  // Optional in-tab daily schedule check (fires once per day at/after scheduleTime while app is open)
  useEffect(() => {
    if (needsAuth || !settings.scheduleEnabled || isFetching) return;
    const checkSchedule = () => {
      const now = new Date();
      const todayStr = now.toISOString().slice(0, 10);
      if (settings.lastScheduledRunDate === todayStr) return;
      const [hStr, mStr] = settings.scheduleTime.split(':');
      const targetH = Number(hStr);
      const targetM = Number(mStr);
      if (!Number.isFinite(targetH) || !Number.isFinite(targetM)) return;
      if (now.getHours() > targetH || (now.getHours() === targetH && now.getMinutes() >= targetM)) {
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
        const todayName = dayNames[now.getDay()];
        if (settings.scheduleDays && !settings.scheduleDays.includes(todayName)) return;
        setSettings((prev) => ({ ...prev, lastScheduledRunDate: todayStr }));
        notify('Daily schedule time reached — fetching latest innovations.', 'info');
        void handleFetchInnovations(true);
      }
    };
    const interval = setInterval(checkSchedule, 30_000);
    return () => clearInterval(interval);
  }, [needsAuth, settings.scheduleEnabled, settings.scheduleTime, settings.scheduleDays, settings.lastScheduledRunDate, isFetching, handleFetchInnovations, notify]);

  const executeConfirmedSend = async () => {
    if (!pendingConfirm || !user?.email) return;
    const token = getAccessToken() || accessToken;
    if (!token) {
      setPendingConfirm(null);
      setNeedsAuth(true);
      setAuthNotice('Your Gmail sending session expired. Please sign in with Google again.');
      return;
    }

    const { isTest, recipients, fetchData } = pendingConfirm;
    setPendingConfirm(null);
    setActiveTab('newsletter');

    const controller = new AbortController();
    abortSendRef.current = controller;

    setSendProgress({
      inProgress: true,
      isTest,
      completed: 0,
      total: recipients.length,
      currentEmail: recipients[0] || '',
      results: [],
    });

    const subject = buildNewsletterSubject(fetchData.fetchedAt);
    const collectedResults: DeliveryRecipientResult[] = [];

    const { results, authExpired } = await sendNewsletterBatch({
      accessToken: token,
      fromEmail: user.email,
      recipients,
      articles: fetchData.articles,
      topFive: fetchData.topFive,
      settings,
      publishedIsoDate: fetchData.fetchedAt,
      abortSignal: controller.signal,
      onProgress: ({ completed, total, currentEmail, latestResult }) => {
        collectedResults.push(latestResult);
        setSendProgress({
          inProgress: completed < total,
          isTest,
          completed,
          total,
          currentEmail,
          results: [...collectedResults],
        });
      },
    });

    abortSendRef.current = null;
    setSendProgress((prev) => (prev ? { ...prev, inProgress: false, results } : null));

    const sentCount = results.filter((r) => r.status === 'sent').length;
    const failedCount = results.filter((r) => r.status === 'failed').length;
    const status: NewsletterSendRecord['status'] =
      failedCount === 0 && sentCount > 0
        ? 'completed'
        : sentCount > 0
          ? 'partial'
          : 'failed';

    const record: NewsletterSendRecord = {
      id: `send-${Date.now()}`,
      issueKey: fetchData.issueKey,
      subject,
      sentAt: new Date().toISOString(),
      isTest,
      senderEmail: user.email,
      totalTargeted: recipients.length,
      sentCount,
      failedCount,
      status,
      recipients: results,
      articleCount: fetchData.articles.length,
    };

    setSendHistory((prev) => [record, ...prev]);

    if (authExpired) {
      clearCachedToken();
      setAccessToken(null);
      setNeedsAuth(true);
      setAuthNotice('Your Gmail session expired during sending. Please sign in with Google again.');
      return;
    }

    if (status === 'completed') {
      notify(
        isTest
          ? `Test email delivered to ${recipients[0]}.`
          : `Newsletter sent to ${sentCount} subscriber${sentCount === 1 ? '' : 's'} via Gmail.`,
        'success'
      );
    } else if (status === 'partial') {
      notify(`Delivered ${sentCount}, failed ${failedCount}. Check details below.`, 'error');
    } else {
      notify(
        results[0]?.error || 'Email delivery failed. Check Gmail authorization and recipient addresses.',
        'error'
      );
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <Loader2 className="w-5 h-5 animate-spin text-blue-700" />
          <span>Loading Innovation Radar AI...</span>
        </div>
      </div>
    );
  }

  if (needsAuth) {
    return (
      <GoogleSignInScreen
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];
  const alreadySentForPending =
    pendingConfirm && !pendingConfirm.isTest
      ? sendHistory.some(
          (rec) => !rec.isTest && rec.issueKey === pendingConfirm.fetchData.issueKey && rec.sentCount > 0
        )
      : false;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200 shrink-0">
          <Radar className="w-5 h-5 text-blue-700 shrink-0" strokeWidth={2} />
          <span className="font-display font-semibold text-base tracking-tight text-slate-900 whitespace-nowrap truncate">
            Innovation Radar AI
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-700' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3 shrink-0">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-900 truncate">
              {user?.displayName || 'Connected Gmail'}
            </div>
            <div className="text-[11px] font-mono text-slate-500 truncate">
              {user?.email}
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Mobile slide-over nav */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full flex flex-col border-r border-slate-200">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Radar className="w-5 h-5 text-blue-700" />
                <span className="font-display font-semibold text-base text-slate-900">
                  Innovation Radar AI
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg ${
                      active
                        ? 'bg-blue-50 text-blue-800'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 space-y-2">
              <div className="text-xs font-mono text-slate-500 truncate">{user?.email}</div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main content shell */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-lg font-semibold tracking-tight text-slate-900 truncate">
              {activeNavMeta.label}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => void handleFetchInnovations(false)}
            disabled={isFetching}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">
              {isFetching ? 'Fetching Innovations...' : 'Fetch Latest Innovations'}
            </span>
            <span className="sm:hidden">{isFetching ? 'Fetching...' : 'Fetch'}</span>
          </button>
        </header>

        {/* Active research progress bar */}
        {pipelineStage && (
          <div className="bg-blue-50 border-b border-blue-200 px-4 sm:px-8 py-2.5 flex items-center gap-3 text-xs font-medium text-blue-900">
            <Loader2 className="w-4 h-4 animate-spin text-blue-700 shrink-0" />
            <span>{pipelineStage}</span>
          </div>
        )}

        {/* Active tab viewport */}
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {activeTab === 'overview' && (
            <OverviewTab
              lastFetch={lastFetch}
              subscribers={subscribers}
              sources={sources}
              sendHistory={sendHistory}
              settings={settings}
              isFetching={isFetching}
              onFetchNow={() => void handleFetchInnovations(false)}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'feed' && (
            <FeedTab
              articles={lastFetch?.articles || []}
              isFetching={isFetching}
              onFetchNow={() => void handleFetchInnovations(false)}
            />
          )}

          {activeTab === 'subscribers' && (
            <SubscribersTab
              subscribers={subscribers}
              onChange={setSubscribers}
              onNotify={notify}
            />
          )}

          {activeTab === 'forms' && (
            <FormsTab
              forms={forms}
              submissions={formSubmissions}
              isSyncing={isSyncingForms}
              onChangeForms={setForms}
              onSyncNow={() => void syncFormSubmissions(false)}
              onImportSubmission={handleImportSingleSubmission}
              onMarkWebsiteConnected={() =>
                setChecklist((prev) => ({ ...prev, websiteFormConnected: true }))
              }
              onNotify={notify}
            />
          )}

          {activeTab === 'newsletter' && (
            <NewsletterTab
              lastFetch={lastFetch}
              subscribers={subscribers}
              settings={settings}
              senderEmail={user?.email || ''}
              sendHistory={sendHistory}
              sendProgress={sendProgress}
              isFetching={isFetching}
              onFetchNow={() => void handleFetchInnovations(false)}
              onRequestSendTest={(email) => {
                if (!lastFetch) return;
                setPendingConfirm({ isTest: true, recipients: [email], fetchData: lastFetch });
              }}
              onRequestSendAll={() => {
                if (!lastFetch || selectedRecipientEmails.length === 0) return;
                setPendingConfirm({
                  isTest: false,
                  recipients: selectedRecipientEmails,
                  fetchData: lastFetch,
                });
              }}
              onCancelActiveSend={() => abortSendRef.current?.abort()}
              onNavigateSubscribers={() => setActiveTab('subscribers')}
            />
          )}

          {activeTab === 'automation' && (
            <AutomationTab
              settings={settings}
              sources={sources}
              subscribers={subscribers}
              forms={forms}
              sendHistory={sendHistory}
              senderEmail={user?.email || ''}
              checklist={checklist}
              isFetching={isFetching}
              onChangeSettings={setSettings}
              onChangeChecklist={setChecklist}
              onFetchNow={() => void handleFetchInnovations(false)}
              onNavigate={setActiveTab}
              onNotify={notify}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsTab
              sources={sources}
              settings={settings}
              subscribers={subscribers}
              senderEmail={user?.email || ''}
              onChangeSources={setSources}
              onChangeSettings={setSettings}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Explicit user confirmation dialog before sending any Gmail message */}
      <ConfirmSendModal
        open={Boolean(pendingConfirm)}
        isTest={pendingConfirm?.isTest ?? false}
        subject={buildNewsletterSubject(pendingConfirm?.fetchData.fetchedAt)}
        senderEmail={user?.email || ''}
        senderName={settings.senderName}
        recipients={pendingConfirm?.recipients || []}
        articleCount={pendingConfirm?.fetchData.articles.length || 0}
        topPickCount={pendingConfirm?.fetchData.topFive.length || 0}
        alreadySentToday={Boolean(alreadySentForPending)}
        dailyLimitWarning={settings.gmailDailyLimitWarning}
        onConfirm={() => void executeConfirmedSend()}
        onCancel={() => setPendingConfirm(null)}
      />

      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-lg border px-4 py-3 text-sm shadow-lg flex items-start gap-2.5 ${
            toast.tone === 'success'
              ? 'bg-white border-emerald-200 text-emerald-900'
              : toast.tone === 'error'
                ? 'bg-white border-red-200 text-red-900'
                : 'bg-white border-slate-200 text-slate-900'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
          ) : toast.tone === 'error' ? (
            <AlertCircle className="w-4 h-4 text-red-700 mt-0.5 shrink-0" />
          ) : null}
          <span className="leading-snug">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
