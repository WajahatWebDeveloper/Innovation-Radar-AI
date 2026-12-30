import { useMemo, useRef, useState } from 'react';
import {
  UserPlus,
  Users,
  Upload,
  Download,
  Pencil,
  Trash2,
  Check,
  X,
  Search,
} from 'lucide-react';
import { type GoogleSheetConfig, type Subscriber } from '../types.ts';
import {
  createSubscriberId,
  exportSubscribersJson,
  isValidEmail,
  normalizeEmail,
  parseBulkEmails,
  parseImportedSubscribersJson,
  triggerFileDownload,
} from '../services/storage.ts';
import { GoogleSheetConnectPanel } from './GoogleSheetConnectPanel.tsx';

interface SubscribersTabProps {
  subscribers: Subscriber[];
  sheetConfig: GoogleSheetConfig | null;
  accessToken: string | null;
  isDemo: boolean;
  onChange: (next: Subscriber[]) => void;
  onChangeSheetConfig: (next: GoogleSheetConfig | null) => void;
  onAuthExpired: () => void;
  onRequestGoogleSignIn: () => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function SubscribersTab({
  subscribers,
  sheetConfig,
  accessToken,
  isDemo,
  onChange,
  onChangeSheetConfig,
  onAuthExpired,
  onRequestGoogleSignIn,
  onNotify,
}: SubscribersTabProps) {
  const [singleEmail, setSingleEmail] = useState('');
  const [singleName, setSingleName] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editEmail, setEditEmail] = useState('');
  const [editName, setEditName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const bulkPreview = useMemo(() => {
    if (!bulkText.trim()) return null;
    return parseBulkEmails(bulkText);
  }, [bulkText]);

  const activeCount = subscribers.filter((s) => !s.unsubscribed).length;
  const selectedCount = subscribers.filter((s) => s.selected && !s.unsubscribed).length;
  const allActiveSelected = activeCount > 0 && selectedCount === activeCount;

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return subscribers;
    return subscribers.filter(
      (s) =>
        s.email.toLowerCase().includes(q) ||
        (s.name && s.name.toLowerCase().includes(q))
    );
  }, [subscribers, searchQuery]);

  const handleAddSingle = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const cleaned = normalizeEmail(singleEmail);
    if (!isValidEmail(cleaned)) {
      setFormError('Please enter a valid email address.');
      return;
    }
    if (subscribers.some((s) => s.email === cleaned)) {
      setFormError('That email address is already on your subscriber list.');
      return;
    }
    const next: Subscriber[] = [
      {
        id: createSubscriberId(),
        email: cleaned,
        name: singleName.trim() || undefined,
        selected: true,
        unsubscribed: false,
        addedAt: new Date().toISOString(),
      },
      ...subscribers,
    ];
    onChange(next);
    setSingleEmail('');
    setSingleName('');
    onNotify(`Added ${cleaned} to subscriber list.`, 'success');
  };

  const handleAddBulk = () => {
    if (!bulkText.trim()) return;
    const parsed = parseBulkEmails(bulkText);
    const existingSet = new Set(subscribers.map((s) => s.email));
    const added: Subscriber[] = [];
    let skippedExisting = 0;

    for (const entry of parsed.valid) {
      if (existingSet.has(entry.email)) {
        skippedExisting++;
        continue;
      }
      existingSet.add(entry.email);
      added.push({
        id: createSubscriberId(),
        email: entry.email,
        name: entry.name,
        selected: true,
        unsubscribed: false,
        addedAt: new Date().toISOString(),
      });
    }

    if (added.length > 0) {
      onChange([...added, ...subscribers]);
      setBulkText('');
      onNotify(
        `Added ${added.length} subscriber${added.length === 1 ? '' : 's'}${
          skippedExisting > 0 ? `, skipped ${skippedExisting} duplicate${skippedExisting === 1 ? '' : 's'}` : ''
        }${parsed.invalid.length > 0 ? `, ignored ${parsed.invalid.length} invalid` : ''}.`,
        'success'
      );
    } else {
      onNotify(
        parsed.invalid.length > 0
          ? 'No valid new email addresses found to add.'
          : 'All valid emails entered are already in your subscriber list.',
        'info'
      );
    }
  };

  const handleToggleSelectAll = () => {
    const targetState = !allActiveSelected;
    onChange(
      subscribers.map((s) => (s.unsubscribed ? s : { ...s, selected: targetState }))
    );
  };

  const handleToggleSelect = (id: string) => {
    onChange(
      subscribers.map((s) => (s.id === id ? { ...s, selected: !s.selected } : s))
    );
  };

  const handleToggleUnsubscribed = (id: string) => {
    onChange(
      subscribers.map((s) =>
        s.id === id
          ? {
              ...s,
              unsubscribed: !s.unsubscribed,
              selected: s.unsubscribed ? true : false,
            }
          : s
      )
    );
  };

  const handleDelete = (id: string) => {
    const target = subscribers.find((s) => s.id === id);
    onChange(subscribers.filter((s) => s.id !== id));
    if (target) onNotify(`Removed ${target.email}.`, 'info');
  };

  const startEdit = (sub: Subscriber) => {
    setEditingId(sub.id);
    setEditEmail(sub.email);
    setEditName(sub.name || '');
  };

  const saveEdit = (id: string) => {
    const cleaned = normalizeEmail(editEmail);
    if (!isValidEmail(cleaned)) {
      onNotify('Invalid email address format.', 'error');
      return;
    }
    if (subscribers.some((s) => s.id !== id && s.email === cleaned)) {
      onNotify('Another subscriber already uses that email address.', 'error');
      return;
    }
    onChange(
      subscribers.map((s) =>
        s.id === id ? { ...s, email: cleaned, name: editName.trim() || undefined } : s
      )
    );
    setEditingId(null);
    onNotify('Subscriber updated.', 'success');
  };

  const handleExport = () => {
    const content = exportSubscribersJson(subscribers);
    const filename = `innovation-radar-subscribers-${new Date().toISOString().slice(0, 10)}.json`;
    triggerFileDownload(filename, content);
    onNotify(`Exported ${subscribers.length} subscribers as JSON.`, 'success');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const result = parseImportedSubscribersJson(text);
    if (result.error) {
      onNotify(result.error, 'error');
      return;
    }
    const existingSet = new Set(subscribers.map((s) => s.email));
    const mergedNew = result.subscribers.filter((s) => !existingSet.has(s.email));
    onChange([...mergedNew, ...subscribers]);
    onNotify(
      `Imported ${mergedNew.length} new subscriber${mergedNew.length === 1 ? '' : 's'} from JSON.`,
      'success'
    );
  };

  return (
    <div className="space-y-6">
      {/* Google Sheets Connect & Sync */}
      <GoogleSheetConnectPanel
        sheetConfig={sheetConfig}
        subscribers={subscribers}
        accessToken={accessToken}
        isDemo={isDemo}
        onChangeSheetConfig={onChangeSheetConfig}
        onChangeSubscribers={onChange}
        onAuthExpired={onAuthExpired}
        onRequestGoogleSignIn={onRequestGoogleSignIn}
        onNotify={onNotify}
      />

      {/* Summary & backup bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-6 py-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className="font-semibold text-slate-900 tabular-nums">
            {subscribers.length} total
          </span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="text-slate-600 tabular-nums">
            {selectedCount} selected for delivery
          </span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="text-slate-500 tabular-nums">
            {subscribers.length - activeCount} unsubscribed
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleImportFile}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Import JSON
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={subscribers.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
        </div>
      </div>

      {/* Add single & Bulk paste */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleAddSingle}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-blue-700" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Add Subscriber
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="sub-email" className="block text-xs font-medium text-slate-700 mb-1">
                Email address
              </label>
              <input
                id="sub-email"
                type="email"
                required
                value={singleEmail}
                onChange={(e) => {
                  setSingleEmail(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="name@example.com"
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>
            <div>
              <label htmlFor="sub-name" className="block text-xs font-medium text-slate-700 mb-1">
                Name (optional)
              </label>
              <input
                id="sub-name"
                type="text"
                value={singleName}
                onChange={(e) => setSingleName(e.target.value)}
                placeholder="Alex Rivera"
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>
          </div>
          {formError && <p className="text-xs text-red-700">{formError}</p>}
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors"
          >
            Add to List
          </button>
        </form>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-700" />
            <h3 className="font-display text-base font-semibold text-slate-900">
              Paste Multiple Email Addresses
            </h3>
          </div>
          <textarea
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            rows={3}
            placeholder="alice@example.com, bob@example.com&#10;Dr. Lee <lee@university.edu>"
            className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 resize-y"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-500 tabular-nums">
              {bulkPreview ? (
                <>
                  {bulkPreview.valid.length} valid
                  {bulkPreview.duplicatesInInput > 0 ? ` · ${bulkPreview.duplicatesInInput} duplicate` : ''}
                  {bulkPreview.invalid.length > 0 ? ` · ${bulkPreview.invalid.length} invalid` : ''}
                </>
              ) : (
                'Separate by commas, semicolons, or new lines. Duplicates are removed automatically.'
              )}
            </div>
            <button
              type="button"
              onClick={handleAddBulk}
              disabled={!bulkPreview || bulkPreview.valid.length === 0}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              Add Valid Emails
            </button>
          </div>
        </div>
      </div>

      {/* Subscriber table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={allActiveSelected}
                onChange={handleToggleSelectAll}
                disabled={activeCount === 0}
                className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              Select all active
            </label>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter subscribers..."
              className="w-full h-9 pl-9 pr-3 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>
        </div>

        {subscribers.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            No subscribers added yet. Add an email address above, paste a list, or import a JSON backup.
            <div className="mt-1 text-xs text-slate-400">
              Your subscriber list is stored locally in this browser — export a JSON backup anytime so you never lose it.
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-5 pr-2 w-10">Send</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3">Name</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((sub) => {
                  const isEditing = editingId === sub.id;
                  return (
                    <tr key={sub.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-2.5 pl-5 pr-2">
                        <input
                          type="checkbox"
                          checked={sub.selected && !sub.unsubscribed}
                          disabled={sub.unsubscribed}
                          onChange={() => handleToggleSelect(sub.id)}
                          aria-label={`Select ${sub.email}`}
                          className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                        />
                      </td>
                      <td className="py-2.5 px-3 font-mono text-xs text-slate-900">
                        {isEditing ? (
                          <input
                            type="email"
                            value={editEmail}
                            onChange={(e) => setEditEmail(e.target.value)}
                            className="w-full min-w-[200px] h-8 px-2 text-xs font-mono rounded border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        ) : (
                          sub.email
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            placeholder="Optional"
                            className="w-full min-w-[140px] h-8 px-2 text-xs rounded border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                          />
                        ) : (
                          sub.name || '—'
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        <button
                          type="button"
                          onClick={() => handleToggleUnsubscribed(sub.id)}
                          className={`font-medium underline-offset-2 hover:underline ${
                            sub.unsubscribed ? 'text-slate-500' : 'text-emerald-700'
                          }`}
                        >
                          {sub.unsubscribed ? 'Unsubscribed' : 'Subscribed'}
                        </button>
                      </td>
                      <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => saveEdit(sub.id)}
                              className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded"
                              aria-label="Save subscriber"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="p-1.5 text-slate-500 hover:bg-slate-100 rounded"
                              aria-label="Cancel edit"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEdit(sub)}
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded"
                              aria-label={`Edit ${sub.email}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(sub.id)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded"
                              aria-label={`Remove ${sub.email}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
