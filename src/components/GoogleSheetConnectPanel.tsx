import { useState } from 'react';
import {
  FileSpreadsheet,
  ExternalLink,
  Download,
  Upload,
  Plus,
  Unlink,
  Loader2,
  AlertTriangle,
  X,
} from 'lucide-react';
import {
  type GoogleSheetConfig,
  type SheetTabInfo,
  type Subscriber,
} from '../types.ts';
import {
  createSubscriberSpreadsheet,
  extractSpreadsheetId,
  fetchSpreadsheetMetadata,
  importSubscribersFromSheet,
  pushSubscribersToSheet,
  SheetsAuthExpiredError,
} from '../services/googleSheetsService.ts';
import { normalizeEmail } from '../services/storage.ts';

interface GoogleSheetConnectPanelProps {
  sheetConfig: GoogleSheetConfig | null;
  subscribers: Subscriber[];
  accessToken: string | null;
  isDemo: boolean;
  onChangeSheetConfig: (next: GoogleSheetConfig | null) => void;
  onChangeSubscribers: (next: Subscriber[]) => void;
  onAuthExpired: () => void;
  onRequestGoogleSignIn: () => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function GoogleSheetConnectPanel({
  sheetConfig,
  subscribers,
  accessToken,
  isDemo,
  onChangeSheetConfig,
  onChangeSubscribers,
  onAuthExpired,
  onRequestGoogleSignIn,
  onNotify,
}: GoogleSheetConnectPanelProps) {
  const [sheetUrlInput, setSheetUrlInput] = useState('');
  const [newSheetTitle, setNewSheetTitle] = useState('Innovation Radar AI Subscribers');
  const [loadedMeta, setLoadedMeta] = useState<{
    spreadsheetId: string;
    title: string;
    url: string;
    tabs: SheetTabInfo[];
  } | null>(null);
  const [selectedTab, setSelectedTab] = useState('');
  const [busyAction, setBusyAction] = useState<'load' | 'create' | 'import' | 'push' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmPushOpen, setConfirmPushOpen] = useState(false);

  const ensureToken = (): string | null => {
    if (isDemo) {
      onNotify('Sign in with Google to connect and sync live Google Sheets.', 'info');
      return null;
    }
    if (!accessToken) {
      onAuthExpired();
      return null;
    }
    return accessToken;
  };

  const handleLoadTabs = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const token = ensureToken();
    if (!token) return;
    const id = extractSpreadsheetId(sheetUrlInput);
    if (!id) {
      setErrorMsg('Paste a valid Google Sheets URL or spreadsheet ID.');
      return;
    }

    setBusyAction('load');
    try {
      const meta = await fetchSpreadsheetMetadata(token, id);
      if (meta.tabs.length === 0) {
        setErrorMsg('No tabs found inside that spreadsheet.');
        return;
      }
      setLoadedMeta(meta);
      setSelectedTab(meta.tabs[0].title);
      onNotify(`Found ${meta.tabs.length} tab(s) in "${meta.title}".`, 'success');
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) {
        onAuthExpired();
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Google Sheet metadata.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleConnectSelectedTab = () => {
    if (!loadedMeta || !selectedTab) return;
    const config: GoogleSheetConfig = {
      spreadsheetId: loadedMeta.spreadsheetId,
      spreadsheetTitle: loadedMeta.title,
      sheetName: selectedTab,
      spreadsheetUrl: loadedMeta.url,
      autoAppendFormSignups: true,
    };
    onChangeSheetConfig(config);
    setLoadedMeta(null);
    setSheetUrlInput('');
    onNotify(`Connected "${config.spreadsheetTitle}" (${config.sheetName}).`, 'success');
  };

  const handleCreateNewSheet = async () => {
    setErrorMsg(null);
    const token = ensureToken();
    if (!token) return;

    setBusyAction('create');
    try {
      const created = await createSubscriberSpreadsheet(token, newSheetTitle);
      onChangeSheetConfig(created);
      onNotify(`Created and connected "${created.spreadsheetTitle}".`, 'success');
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) {
        onAuthExpired();
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Could not create Google Sheet.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleImport = async () => {
    if (!sheetConfig) return;
    const token = ensureToken();
    if (!token) return;

    setErrorMsg(null);
    setBusyAction('import');
    try {
      const res = await importSubscribersFromSheet(
        token,
        sheetConfig.spreadsheetId,
        sheetConfig.sheetName
      );
      const existingMap = new Map(
        subscribers.map((s) => [normalizeEmail(s.email), s])
      );
      const newlyAdded: Subscriber[] = [];
      for (const incoming of res.subscribers) {
        if (!existingMap.has(incoming.email)) {
          newlyAdded.push(incoming);
          existingMap.set(incoming.email, incoming);
        }
      }
      if (newlyAdded.length > 0) {
        onChangeSubscribers([...newlyAdded, ...subscribers]);
      }
      onChangeSheetConfig({
        ...sheetConfig,
        lastSyncedAt: new Date().toISOString(),
      });
      onNotify(
        `Imported ${newlyAdded.length} new subscriber${newlyAdded.length === 1 ? '' : 's'} from Google Sheets (${res.totalRows} row${res.totalRows === 1 ? '' : 's'} scanned${res.skippedInvalid > 0 ? `, ${res.skippedInvalid} invalid skipped` : ''}).`,
        'success'
      );
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) {
        onAuthExpired();
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Failed to import subscribers from sheet.');
    } finally {
      setBusyAction(null);
    }
  };

  const executeConfirmedPush = async () => {
    setConfirmPushOpen(false);
    if (!sheetConfig) return;
    const token = ensureToken();
    if (!token) return;

    setErrorMsg(null);
    setBusyAction('push');
    try {
      const res = await pushSubscribersToSheet(
        token,
        sheetConfig.spreadsheetId,
        sheetConfig.sheetName,
        subscribers
      );
      onChangeSheetConfig({
        ...sheetConfig,
        lastSyncedAt: new Date().toISOString(),
      });
      onNotify(
        `Updated "${sheetConfig.spreadsheetTitle}" (${sheetConfig.sheetName}) with ${res.rowsWritten} subscriber row${res.rowsWritten === 1 ? '' : 's'}.`,
        'success'
      );
    } catch (err) {
      if (err instanceof SheetsAuthExpiredError) {
        onAuthExpired();
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Failed to write subscribers to sheet.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <FileSpreadsheet className="w-4 h-4 text-emerald-700 shrink-0" />
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Google Sheets Connection
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Sync your subscriber list and website form signups directly with a Google Sheet.
            </p>
          </div>
        </div>

        {sheetConfig && (
          <a
            href={sheetConfig.spreadsheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap"
          >
            Open Sheet
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      <div className="p-6 space-y-4">
        {isDemo && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
            <span>
              You are viewing the <strong>Demo Account</strong>. Sign in with Google to connect, create, import, or sync a live Google Sheet.
            </span>
            <button
              type="button"
              onClick={onRequestGoogleSignIn}
              className="px-3 py-1.5 font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Sign in with Google
            </button>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
            {errorMsg}
          </div>
        )}

        {sheetConfig ? (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
              <div className="min-w-0">
                <div className="font-semibold text-slate-900 truncate">
                  {sheetConfig.spreadsheetTitle}
                </div>
                <div className="text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2">
                  <span>Tab: <strong className="font-medium text-slate-700">{sheetConfig.sheetName}</strong></span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {sheetConfig.lastSyncedAt
                      ? `Last synced ${new Date(sheetConfig.lastSyncedAt).toLocaleString()}`
                      : 'Not synced yet'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onChangeSheetConfig(null);
                  onNotify('Google Sheet disconnected.', 'info');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:text-red-700 hover:border-red-200 transition-colors whitespace-nowrap shrink-0"
              >
                <Unlink className="w-3.5 h-3.5" />
                Disconnect
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sheetConfig.autoAppendFormSignups}
                  onChange={(e) =>
                    onChangeSheetConfig({
                      ...sheetConfig,
                      autoAppendFormSignups: e.target.checked,
                    })
                  }
                  className="w-4 h-4 rounded border-slate-300 text-blue-700"
                />
                Automatically append new website form signups to this sheet
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleImport()}
                  disabled={busyAction !== null || isDemo}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  {busyAction === 'import' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  Import from Sheet
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmPushOpen(true)}
                  disabled={busyAction !== null || isDemo}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  {busyAction === 'push' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  Push Subscribers to Sheet
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Connect existing spreadsheet */}
            <form onSubmit={handleLoadTabs} className="space-y-3">
              <div className="text-xs font-semibold text-slate-900">
                Connect an existing Google Sheet
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={sheetUrlInput}
                  onChange={(e) => setSheetUrlInput(e.target.value)}
                  disabled={isDemo}
                  placeholder="Paste Google Sheets URL or spreadsheet ID..."
                  className="flex-1 h-10 px-3 text-xs font-mono rounded-lg border border-slate-300 disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="submit"
                  disabled={busyAction !== null || isDemo || !sheetUrlInput.trim()}
                  className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {busyAction === 'load' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Load Tabs
                </button>
              </div>

              {loadedMeta && (
                <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3 space-y-2.5 text-xs">
                  <div className="font-medium text-slate-900">
                    Select tab from “{loadedMeta.title}”
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={selectedTab}
                      onChange={(e) => setSelectedTab(e.target.value)}
                      className="flex-1 h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-slate-900"
                    >
                      {loadedMeta.tabs.map((tab) => (
                        <option key={tab.sheetId} value={tab.title}>
                          {tab.title}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleConnectSelectedTab}
                      className="px-3.5 h-9 font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap"
                    >
                      Connect Sheet
                    </button>
                  </div>
                </div>
              )}
            </form>

            {/* Create a brand new spreadsheet */}
            <div className="space-y-3 lg:border-l lg:border-slate-200 lg:pl-6">
              <div className="text-xs font-semibold text-slate-900">
                Or create a new Google Sheet
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newSheetTitle}
                  onChange={(e) => setNewSheetTitle(e.target.value)}
                  disabled={isDemo}
                  placeholder="Spreadsheet title"
                  className="flex-1 h-10 px-3 text-xs rounded-lg border border-slate-300 disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  onClick={() => void handleCreateNewSheet()}
                  disabled={busyAction !== null || isDemo || !newSheetTitle.trim()}
                  className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {busyAction === 'create' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  Create Sheet
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                Creates a new sheet with Email, Name, Status, Added At, and Source columns ready for syncing.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Explicit user confirmation dialog before overwriting Google Sheet rows */}
      {confirmPushOpen && sheetConfig && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    Overwrite Google Sheet tab?
                  </h3>
                  <p className="mt-1 text-xs text-slate-600">
                    This replaces columns A–E on tab <strong>{sheetConfig.sheetName}</strong> in <strong>{sheetConfig.spreadsheetTitle}</strong> with {subscribers.length} subscriber row{subscribers.length === 1 ? '' : 's'}.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setConfirmPushOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-6 py-4 bg-slate-50 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmPushOpen(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executeConfirmedPush()}
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
              >
                Confirm &amp; Update Sheet
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
