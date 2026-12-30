import { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  Code2,
  Link2,
  Webhook,
  FileSpreadsheet,
  Monitor,
  Smartphone,
  RotateCw,
  UserPlus,
} from 'lucide-react';
import {
  INDUSTRIES,
  type FormSubmission,
  type SignupFormConfig,
} from '../types.ts';
import { createDefaultForm, generateFormToken } from '../services/storage.ts';
import { generateSheetFormWebhookScript } from '../services/appsScriptGenerator.ts';

interface FormsTabProps {
  forms: SignupFormConfig[];
  submissions: FormSubmission[];
  isSyncing: boolean;
  onChangeForms: (next: SignupFormConfig[]) => void;
  onSyncNow: () => void;
  onImportSubmission: (sub: FormSubmission) => void;
  onMarkWebsiteConnected: () => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

const ACCENT_OPTIONS = [
  { label: 'Cobalt', value: '#1d4ed8' },
  { label: 'Slate', value: '#0f172a' },
  { label: 'Emerald', value: '#047857' },
  { label: 'Indigo', value: '#4338ca' },
  { label: 'Crimson', value: '#b91c1c' },
];

type ConnectMode = 'link' | 'iframe' | 'html' | 'webhook' | 'sheet';

export function FormsTab({
  forms,
  submissions,
  isSyncing,
  onChangeForms,
  onSyncNow,
  onImportSubmission,
  onMarkWebsiteConnected,
  onNotify,
}: FormsTabProps) {
  const [selectedFormId, setSelectedFormId] = useState<string>(forms[0]?.id || '');
  const [connectMode, setConnectMode] = useState<ConnectMode>('html');
  const [previewViewport, setPreviewViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Live preview test submission state
  const [testEmail, setTestEmail] = useState('');
  const [testName, setTestName] = useState('');
  const [testOrg, setTestOrg] = useState('');
  const [testInterests, setTestInterests] = useState<string[]>([]);
  const [testConsent, setTestConsent] = useState(true);
  const [testSubmitting, setTestSubmitting] = useState(false);

  const activeForm = useMemo(
    () => forms.find((f) => f.id === selectedFormId) || forms[0] || null,
    [forms, selectedFormId]
  );

  const appOrigin = useMemo(() => {
    if (typeof window !== 'undefined') return window.location.origin;
    return '';
  }, []);

  const hostedUrl = activeForm ? `${appOrigin}/f/${activeForm.id}` : '';
  const submitEndpoint = `${appOrigin}/api/forms/submit`;

  const copyText = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onMarkWebsiteConnected();
      onNotify(`Copied ${label}.`, 'success');
      setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      onNotify('Could not copy automatically. Select the text and copy manually.', 'error');
    }
  };

  const updateActiveForm = (patch: Partial<SignupFormConfig>) => {
    if (!activeForm) return;
    onChangeForms(
      forms.map((f) =>
        f.id === activeForm.id
          ? { ...f, ...patch, updatedAt: new Date().toISOString() }
          : f
      )
    );
  };

  const handleCreateForm = () => {
    const newForm = createDefaultForm(`Website Form ${forms.length + 1}`);
    onChangeForms([newForm, ...forms]);
    setSelectedFormId(newForm.id);
    onNotify(`Created "${newForm.name}".`, 'success');
  };

  const handleDeleteForm = (id: string) => {
    if (forms.length <= 1) {
      onNotify('Keep at least one signup form configured.', 'info');
      return;
    }
    const next = forms.filter((f) => f.id !== id);
    onChangeForms(next);
    if (selectedFormId === id) {
      setSelectedFormId(next[0].id);
    }
    onNotify('Form deleted.', 'info');
  };

  const handleRotateToken = () => {
    if (!activeForm) return;
    updateActiveForm({ token: generateFormToken() });
    onNotify('Generated a new security token. Update your website embed code.', 'info');
  };

  const handlePreviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeForm || !testEmail.trim()) return;
    setTestSubmitting(true);
    try {
      const resp = await fetch('/api/forms/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          formId: activeForm.id,
          token: activeForm.token,
          email: testEmail.trim(),
          name: activeForm.showNameField ? testName.trim() : '',
          organization: activeForm.showOrganizationField ? testOrg.trim() : '',
          interests: activeForm.showIndustryInterests ? testInterests : [],
          consent: activeForm.requireConsent ? testConsent : true,
          sourceUrl: window.location.href,
        }),
      });
      const rawText = await resp.text();
      let data: { ok: boolean; error?: string; message?: string } | null = null;
      try {
        data = JSON.parse(rawText) as { ok: boolean; error?: string; message?: string };
      } catch {
        data = null;
      }
      if (!data || !resp.ok || !data.ok) {
        onNotify(data?.error || 'Test submission failed. Please refresh and try again.', 'error');
        return;
      }
      setTestEmail('');
      setTestName('');
      setTestOrg('');
      setTestInterests([]);
      onNotify('Test signup submitted — syncing into your inbox and Subscribers list.', 'success');
      onSyncNow();
    } catch {
      onNotify('Network error during test submission.', 'error');
    } finally {
      setTestSubmitting(false);
    }
  };

  const iframeSnippet = activeForm
    ? `<iframe\n  src="${hostedUrl}"\n  title="${activeForm.headline.replace(/"/g, '&quot;')}"\n  style="width:100%;max-width:500px;height:${activeForm.showIndustryInterests ? '640' : '460'}px;border:1px solid #e2e8f0;border-radius:12px;background:#ffffff;"\n  loading="lazy"\n></iframe>`
    : '';

  const htmlFormSnippet = activeForm
    ? `<!-- Innovation Radar AI Website Signup Form -->
<form action="${submitEndpoint}" method="POST" style="max-width:440px;font-family:system-ui,sans-serif;padding:20px;border:1px solid #e2e8f0;border-radius:10px;background:#ffffff;">
  <input type="hidden" name="formId" value="${activeForm.id}" />
  <input type="hidden" name="token" value="${activeForm.token}" />
  <input type="text" name="_hp" tabindex="-1" autocomplete="off" style="display:none;" />
  <h3 style="margin:0 0 6px;font-size:18px;color:#0f172a;">${activeForm.headline}</h3>
  <p style="margin:0 0 14px;font-size:13px;color:#475569;">${activeForm.description}</p>
  <input type="email" name="email" required placeholder="you@example.com" style="width:100%;padding:10px 12px;margin-bottom:10px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;" />
${activeForm.showNameField ? `  <input type="text" name="name"${activeForm.requireName ? ' required' : ''} placeholder="Your name" style="width:100%;padding:10px 12px;margin-bottom:10px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;" />\n` : ''}${activeForm.showOrganizationField ? `  <input type="text" name="organization" placeholder="Organization / role" style="width:100%;padding:10px 12px;margin-bottom:10px;border:1px solid #cbd5e1;border-radius:8px;box-sizing:border-box;" />\n` : ''}${activeForm.requireConsent ? `  <label style="display:flex;gap:8px;align-items:flex-start;font-size:12px;color:#475569;margin-bottom:12px;">
    <input type="checkbox" name="consent" value="true" required style="margin-top:2px;" />
    <span>${activeForm.consentLabel}</span>
  </label>\n` : `  <input type="hidden" name="consent" value="true" />\n`}  <button type="submit" style="width:100%;padding:11px 16px;background:${activeForm.accentColor};color:#fff;border:0;border-radius:8px;font-weight:600;cursor:pointer;">${activeForm.buttonLabel}</button>
</form>`
    : '';

  const webhookJsSnippet = activeForm
    ? `// Connect any existing website form (WordPress, Webflow, React, custom HTML)
async function connectWebsiteFormSubmission({ email, name, organization, interests }) {
  const response = await fetch("${submitEndpoint}", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json"
    },
    body: JSON.stringify({
      formId: "${activeForm.id}",
      token: "${activeForm.token}",
      email,
      name,
      organization,
      interests,
      consent: true,
      sourceUrl: window.location.href
    })
  });
  return response.json();
}`
    : '';

  const sheetWebhookCode = useMemo(
    () => generateSheetFormWebhookScript(activeForm?.name || 'Website Signup'),
    [activeForm?.name]
  );

  if (!activeForm) return null;

  return (
    <div className="space-y-8">
      {/* Top form switcher */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
          {forms.map((form) => (
            <button
              key={form.id}
              type="button"
              onClick={() => setSelectedFormId(form.id)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 transition-colors ${
                form.id === activeForm.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {form.name} {!form.active && '(Paused)'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSyncNow}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            Sync Submissions
          </button>
          <button
            type="button"
            onClick={handleCreateForm}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Form
          </button>
        </div>
      </div>

      {/* Builder + Live Preview split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Form Builder settings */}
        <section className="xl:col-span-6 rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Form Configuration
            </h2>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activeForm.active}
                  onChange={(e) => updateActiveForm({ active: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                Active
              </label>
              <button
                type="button"
                onClick={() => handleDeleteForm(activeForm.id)}
                className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded transition-colors"
                aria-label="Delete form"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="space-y-3.5 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Internal form name
                </label>
                <input
                  type="text"
                  value={activeForm.name}
                  onChange={(e) => updateActiveForm({ name: e.target.value })}
                  className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Button label
                </label>
                <input
                  type="text"
                  value={activeForm.buttonLabel}
                  onChange={(e) => updateActiveForm({ buttonLabel: e.target.value })}
                  className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Headline
              </label>
              <input
                type="text"
                value={activeForm.headline}
                onChange={(e) => updateActiveForm({ headline: e.target.value })}
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={activeForm.description}
                onChange={(e) => updateActiveForm({ description: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Confirmation message
              </label>
              <input
                type="text"
                value={activeForm.successMessage}
                onChange={(e) => updateActiveForm({ successMessage: e.target.value })}
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Redirect URL after signup (optional)
              </label>
              <input
                type="url"
                value={activeForm.redirectUrl || ''}
                onChange={(e) => updateActiveForm({ redirectUrl: e.target.value })}
                placeholder="https://yourwebsite.com/thank-you"
                className="w-full h-10 px-3 text-sm font-mono rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <div className="text-xs font-medium text-slate-700 mb-2">Accent color</div>
              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateActiveForm({ accentColor: opt.value })}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      activeForm.accentColor === opt.value
                        ? 'border-slate-900 bg-slate-50 text-slate-900'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-sm"
                      style={{ backgroundColor: opt.value }}
                    />
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={activeForm.showNameField}
                  onChange={(e) => updateActiveForm({ showNameField: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300 text-blue-700"
                />
                Include Name field
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  disabled={!activeForm.showNameField}
                  checked={activeForm.showNameField && activeForm.requireName}
                  onChange={(e) => updateActiveForm({ requireName: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300 text-blue-700 disabled:opacity-40"
                />
                Require Name field
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={activeForm.showOrganizationField}
                  onChange={(e) => updateActiveForm({ showOrganizationField: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300 text-blue-700"
                />
                Include Organization field
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={activeForm.showIndustryInterests}
                  onChange={(e) => updateActiveForm({ showIndustryInterests: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300 text-blue-700"
                />
                Industry interests checkboxes
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={activeForm.requireConsent}
                  onChange={(e) => updateActiveForm({ requireConsent: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-300 text-blue-700"
                />
                Require newsletter consent checkbox
              </label>
            </div>

            {activeForm.requireConsent && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Consent statement
                </label>
                <input
                  type="text"
                  value={activeForm.consentLabel}
                  onChange={(e) => updateActiveForm({ consentLabel: e.target.value })}
                  className="w-full h-9 px-3 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}
          </div>
        </section>

        {/* Interactive Form Preview */}
        <section className="xl:col-span-6 rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Live Form Preview (Test Submit)
            </h2>
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setPreviewViewport('desktop')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md ${
                  previewViewport === 'desktop'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                Desktop
              </button>
              <button
                type="button"
                onClick={() => setPreviewViewport('mobile')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md ${
                  previewViewport === 'mobile'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                Mobile
              </button>
            </div>
          </div>

          <div className="p-6 bg-slate-100 flex justify-center">
            <form
              onSubmit={handlePreviewSubmit}
              className={`w-full rounded-xl border border-slate-200 bg-white p-6 space-y-4 transition-all ${
                previewViewport === 'mobile' ? 'max-w-[360px]' : 'max-w-[460px]'
              }`}
            >
              <div>
                <h3 className="font-display text-xl font-semibold text-slate-900 leading-snug">
                  {activeForm.headline || 'Subscribe to Innovation Radar AI'}
                </h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  {activeForm.description}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email address *
                </label>
                <input
                  type="email"
                  required
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {activeForm.showNameField && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Full name{activeForm.requireName ? ' *' : ' (optional)'}
                  </label>
                  <input
                    type="text"
                    required={activeForm.requireName}
                    value={testName}
                    onChange={(e) => setTestName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              )}

              {activeForm.showOrganizationField && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Organization / role (optional)
                  </label>
                  <input
                    type="text"
                    value={testOrg}
                    onChange={(e) => setTestOrg(e.target.value)}
                    placeholder="Engineering team"
                    className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              )}

              {activeForm.showIndustryInterests && (
                <div>
                  <div className="text-xs font-medium text-slate-700 mb-1.5">
                    Industries of interest (optional)
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {INDUSTRIES.slice(0, 8).map((ind) => {
                      const checked = testInterests.includes(ind);
                      return (
                        <label key={ind} className="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setTestInterests((prev) =>
                                checked ? prev.filter((x) => x !== ind) : [...prev, ind]
                              )
                            }
                            className="w-3.5 h-3.5 rounded border-slate-300"
                          />
                          <span className="truncate">{ind}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeForm.requireConsent && (
                <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={testConsent}
                    onChange={(e) => setTestConsent(e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded border-slate-300 shrink-0"
                  />
                  <span>{activeForm.consentLabel}</span>
                </label>
              )}

              <button
                type="submit"
                disabled={testSubmitting || !activeForm.active}
                className="w-full h-11 rounded-lg text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                style={{ backgroundColor: activeForm.accentColor }}
              >
                {testSubmitting ? 'Submitting...' : activeForm.buttonLabel || 'Subscribe'}
              </button>
              <p className="text-[11px] text-center text-slate-400">
                Submits directly to your live form endpoint so you can test the connection.
              </p>
            </form>
          </div>
        </section>
      </div>

      {/* Connect to Website Forms section */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Connect to Website Forms
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Embed this form on any website (WordPress, Webflow, Wix, Squarespace, Shopify, custom HTML) or wire your existing website form to the endpoint below.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRotateToken}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <RotateCw className="w-3.5 h-3.5" />
            Rotate Token
          </button>
        </div>

        <div className="px-6 py-3 border-b border-slate-200 bg-slate-50 flex items-center gap-1.5 overflow-x-auto">
          {[
            { id: 'html' as const, label: 'HTML Form Code', icon: Code2 },
            { id: 'iframe' as const, label: 'Iframe Embed', icon: Code2 },
            { id: 'link' as const, label: 'Hosted Link', icon: Link2 },
            { id: 'webhook' as const, label: 'Connect Existing Form', icon: Webhook },
            { id: 'sheet' as const, label: 'Google Sheet Backup', icon: FileSpreadsheet },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setConnectMode(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  connectMode === tab.id
                    ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="p-6 space-y-4">
          {connectMode === 'link' && (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">
                Share this standalone signup page directly in social bios, email signatures, or website buttons.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  readOnly
                  value={hostedUrl}
                  className="flex-1 h-10 px-3 text-xs font-mono rounded-lg border border-slate-300 bg-slate-50 text-slate-800"
                />
                <button
                  type="button"
                  onClick={() => void copyText('link', hostedUrl, 'hosted form link')}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap"
                >
                  {copiedKey === 'link' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'link' ? 'Copied' : 'Copy Link'}
                </button>
                <a
                  href={hostedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-4 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  Open Form
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          )}

          {connectMode === 'iframe' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-slate-600">
                  Paste this iframe snippet into any website page block or CMS HTML widget.
                </p>
                <button
                  type="button"
                  onClick={() => void copyText('iframe', iframeSnippet, 'iframe embed code')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap"
                >
                  {copiedKey === 'iframe' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'iframe' ? 'Copied' : 'Copy Embed'}
                </button>
              </div>
              <pre className="p-4 bg-slate-950 text-slate-100 text-xs font-mono rounded-lg overflow-x-auto leading-relaxed">
                <code>{iframeSnippet}</code>
              </pre>
            </div>
          )}

          {connectMode === 'html' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-slate-600">
                  Drop this pure HTML form directly into your website so you can customize styles with your own CSS.
                </p>
                <button
                  type="button"
                  onClick={() => void copyText('html', htmlFormSnippet, 'HTML form code')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap"
                >
                  {copiedKey === 'html' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'html' ? 'Copied' : 'Copy HTML'}
                </button>
              </div>
              <pre className="p-4 bg-slate-950 text-slate-100 text-xs font-mono rounded-lg overflow-x-auto leading-relaxed">
                <code>{htmlFormSnippet}</code>
              </pre>
            </div>
          )}

          {connectMode === 'webhook' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">POST Endpoint</div>
                  <div className="mt-1 font-mono text-slate-900 break-all">{submitEndpoint}</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">Form ID</div>
                  <div className="mt-1 font-mono text-slate-900">{activeForm.id}</div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="text-slate-500">Submission Token</div>
                  <div className="mt-1 font-mono text-slate-900 break-all">{activeForm.token}</div>
                </div>
              </div>
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-slate-600">
                  Send a JSON or form-encoded POST request from any existing website form handler (Contact Form 7, WPForms, Webflow, React, etc.).
                </p>
                <button
                  type="button"
                  onClick={() => void copyText('webhook', webhookJsSnippet, 'website webhook snippet')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap"
                >
                  {copiedKey === 'webhook' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'webhook' ? 'Copied' : 'Copy Code'}
                </button>
              </div>
              <pre className="p-4 bg-slate-950 text-slate-100 text-xs font-mono rounded-lg overflow-x-auto leading-relaxed">
                <code>{webhookJsSnippet}</code>
              </pre>
            </div>
          )}

          {connectMode === 'sheet' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-slate-600">
                  For permanent 24/7 cloud storage without a database, deploy this free Google Apps Script inside any Google Sheet to log every website form submission.
                </p>
                <button
                  type="button"
                  onClick={() => void copyText('sheet', sheetWebhookCode, 'Google Sheet collector script')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap"
                >
                  {copiedKey === 'sheet' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey === 'sheet' ? 'Copied' : 'Copy Script'}
                </button>
              </div>
              <pre className="p-4 bg-slate-950 text-slate-100 text-xs font-mono rounded-lg overflow-x-auto max-h-72 leading-relaxed">
                <code>{sheetWebhookCode}</code>
              </pre>
            </div>
          )}
        </div>
      </section>

      {/* Incoming Website Form Submissions */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Website Form Submissions ({submissions.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Incoming submissions sync automatically every 15 seconds while the dashboard is open.
            </p>
          </div>
          <button
            type="button"
            onClick={onSyncNow}
            disabled={isSyncing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            Check Now
          </button>
        </div>

        {submissions.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-500">
            No website form submissions received yet. Try submitting the Live Form Preview above to verify your connection end-to-end.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-2.5 pl-6 pr-3">Email</th>
                  <th className="py-2.5 px-3">Name</th>
                  <th className="py-2.5 px-3">Form</th>
                  <th className="py-2.5 px-3">Received</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 pr-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {submissions.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pl-6 pr-3 font-mono text-xs text-slate-900">
                      {sub.email}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600">
                      {sub.name || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-600">
                      {sub.formName}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {new Date(sub.submittedAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-xs font-medium">
                      {sub.status === 'imported' ? (
                        <span className="text-emerald-700">In Subscribers</span>
                      ) : sub.status === 'duplicate' ? (
                        <span className="text-slate-500">Already listed</span>
                      ) : sub.status === 'skipped' ? (
                        <span className="text-amber-700">Skipped</span>
                      ) : (
                        <span className="text-blue-700">New</span>
                      )}
                    </td>
                    <td className="py-2.5 pl-3 pr-6 text-right">
                      {sub.status !== 'imported' && sub.status !== 'duplicate' && (
                        <button
                          type="button"
                          onClick={() => onImportSubmission(sub)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          Add to list
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
