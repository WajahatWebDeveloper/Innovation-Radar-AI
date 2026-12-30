import {
  DEFAULT_NEWSLETTER_SETTINGS,
  DEFAULT_RSS_SOURCES,
  type AutomationChecklist,
  type FetchPipelineResponse,
  type FormSubmission,
  type GoogleSheetConfig,
  type NewsletterSendRecord,
  type NewsletterSettings,
  type RssSource,
  type SignupFormConfig,
  type Subscriber,
} from '../types.ts';

const STORAGE_KEYS = {
  subscribers: 'innovation_radar_subscribers_v1',
  sources: 'innovation_radar_sources_v1',
  settings: 'innovation_radar_settings_v1',
  lastFetch: 'innovation_radar_last_fetch_v1',
  sendHistory: 'innovation_radar_send_history_v1',
  forms: 'innovation_radar_forms_v1',
  formSubmissions: 'innovation_radar_form_submissions_v1',
  checklist: 'innovation_radar_automation_checklist_v1',
  sheetConfig: 'innovation_radar_sheet_config_v1',
} as const;

const EMAIL_REGEX = /^[^\s@<>(),;:"'[\]\\]+@[^\s@<>(),;:"'[\]\\]+\.[a-zA-Z]{2,}$/;

export function isValidEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (normalized.length === 0 || normalized.length > 254) return false;
  return EMAIL_REGEX.test(normalized);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function parseBulkEmails(rawText: string): {
  valid: Array<{ email: string; name?: string }>;
  invalid: string[];
  duplicatesInInput: number;
} {
  const tokens = rawText
    .split(/[\n\r,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const valid: Array<{ email: string; name?: string }> = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  let duplicatesInInput = 0;

  for (const token of tokens) {
    // Support "Full Name <email@example.com>" format
    const angleMatch = token.match(/^(.*?)<([^>]+)>$/);
    const candidateName = angleMatch ? angleMatch[1].replace(/^["']|["']$/g, '').trim() : undefined;
    const candidateEmail = normalizeEmail(angleMatch ? angleMatch[2] : token);

    if (!isValidEmail(candidateEmail)) {
      invalid.push(token);
      continue;
    }
    if (seen.has(candidateEmail)) {
      duplicatesInInput++;
      continue;
    }
    seen.add(candidateEmail);
    valid.push({
      email: candidateEmail,
      name: candidateName || undefined,
    });
  }

  return { valid, invalid, duplicatesInInput };
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn(`Unable to persist ${key} to browser storage:`, err);
  }
}

export function loadSubscribers(): Subscriber[] {
  const loaded = safeReadJson<Subscriber[]>(STORAGE_KEYS.subscribers, []);
  if (!Array.isArray(loaded)) return [];
  return loaded.filter((s) => s && typeof s.email === 'string' && isValidEmail(s.email));
}

export function saveSubscribers(subscribers: Subscriber[]): void {
  safeWriteJson(STORAGE_KEYS.subscribers, subscribers);
}

export function loadSources(): RssSource[] {
  const loaded = safeReadJson<RssSource[]>(STORAGE_KEYS.sources, DEFAULT_RSS_SOURCES);
  if (!Array.isArray(loaded) || loaded.length === 0) return DEFAULT_RSS_SOURCES;
  return loaded;
}

export function saveSources(sources: RssSource[]): void {
  safeWriteJson(STORAGE_KEYS.sources, sources);
}

export function loadSettings(): NewsletterSettings {
  const loaded = safeReadJson<Partial<NewsletterSettings>>(STORAGE_KEYS.settings, {});
  return {
    ...DEFAULT_NEWSLETTER_SETTINGS,
    ...loaded,
  };
}

export function saveSettings(settings: NewsletterSettings): void {
  safeWriteJson(STORAGE_KEYS.settings, settings);
}

export function loadLastFetch(): FetchPipelineResponse | null {
  const loaded = safeReadJson<FetchPipelineResponse | null>(STORAGE_KEYS.lastFetch, null);
  if (!loaded || !Array.isArray(loaded.articles)) return null;
  const realArticles = loaded.articles.filter(
    (a) => a && a.sourceId !== 'demo-source' && !a.title.startsWith('[Sample]')
  );
  if (realArticles.length === 0) return null;
  if (realArticles.length !== loaded.articles.length) {
    return {
      ...loaded,
      articles: realArticles,
      topFive: realArticles.slice(0, 5),
      sourceResults: (loaded.sourceResults || []).filter((r) => r.sourceId !== 'demo-source'),
    };
  }
  return loaded;
}

export function saveLastFetch(data: FetchPipelineResponse | null): void {
  if (!data) {
    window.localStorage.removeItem(STORAGE_KEYS.lastFetch);
    return;
  }
  safeWriteJson(STORAGE_KEYS.lastFetch, data);
}

export function loadSendHistory(): NewsletterSendRecord[] {
  const loaded = safeReadJson<NewsletterSendRecord[]>(STORAGE_KEYS.sendHistory, []);
  if (!Array.isArray(loaded)) return [];
  return loaded;
}

export function saveSendHistory(history: NewsletterSendRecord[]): void {
  // Keep latest 50 records to stay well within localStorage quota
  safeWriteJson(STORAGE_KEYS.sendHistory, history.slice(0, 50));
}

export function createSubscriberId(): string {
  return `sub-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function exportSubscribersJson(subscribers: Subscriber[]): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'Innovation Radar AI',
      version: 1,
      subscribers,
    },
    null,
    2
  );
}

export function parseImportedSubscribersJson(rawJson: string): {
  subscribers: Subscriber[];
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    const rawList = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { subscribers?: unknown }).subscribers)
        ? (parsed as { subscribers: unknown[] }).subscribers
        : null;

    if (!rawList) {
      return { subscribers: [], error: 'JSON must be an array or an object containing a "subscribers" array.' };
    }

    const seen = new Set<string>();
    const result: Subscriber[] = [];
    for (const entry of rawList) {
      if (typeof entry === 'string' && isValidEmail(entry)) {
        const email = normalizeEmail(entry);
        if (!seen.has(email)) {
          seen.add(email);
          result.push({
            id: createSubscriberId(),
            email,
            selected: true,
            unsubscribed: false,
            addedAt: new Date().toISOString(),
          });
        }
      } else if (entry && typeof entry === 'object') {
        const obj = entry as Record<string, unknown>;
        if (typeof obj.email === 'string' && isValidEmail(obj.email)) {
          const email = normalizeEmail(obj.email);
          if (!seen.has(email)) {
            seen.add(email);
            result.push({
              id: typeof obj.id === 'string' && obj.id ? obj.id : createSubscriberId(),
              email,
              name: typeof obj.name === 'string' ? obj.name.trim() || undefined : undefined,
              selected: obj.selected !== false,
              unsubscribed: Boolean(obj.unsubscribed),
              addedAt: typeof obj.addedAt === 'string' ? obj.addedAt : new Date().toISOString(),
            });
          }
        }
      }
    }

    if (result.length === 0) {
      return { subscribers: [], error: 'No valid email addresses found in the uploaded JSON file.' };
    }
    return { subscribers: result };
  } catch {
    return { subscribers: [], error: 'Invalid JSON file format.' };
  }
}

export function triggerFileDownload(filename: string, content: string, mimeType = 'application/json'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function generateFormToken(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function createDefaultForm(name = 'Main Website Signup'): SignupFormConfig {
  const now = new Date().toISOString();
  const slug = Math.random().toString(36).slice(2, 8);
  return {
    id: `form-${slug}`,
    token: generateFormToken(),
    name,
    headline: 'Subscribe to Innovation Radar AI',
    description:
      'Receive curated global breakthroughs across AI, robotics, clean energy, biotech, and engineering straight to your inbox.',
    buttonLabel: 'Subscribe Free',
    accentColor: '#1d4ed8',
    successMessage:
      'Thank you for subscribing! You are on the list for future Innovation Radar AI briefings.',
    redirectUrl: '',
    showNameField: true,
    requireName: false,
    showOrganizationField: false,
    showIndustryInterests: true,
    consentLabel:
      'I agree to receive Innovation Radar AI newsletter emails and understand I can unsubscribe anytime.',
    requireConsent: true,
    active: true,
    createdAt: now,
    updatedAt: now,
  };
}

export function loadForms(): SignupFormConfig[] {
  const loaded = safeReadJson<SignupFormConfig[]>(STORAGE_KEYS.forms, []);
  if (!Array.isArray(loaded) || loaded.length === 0) {
    return [createDefaultForm()];
  }
  return loaded.filter((f) => f && typeof f.id === 'string' && typeof f.token === 'string');
}

export function saveForms(forms: SignupFormConfig[]): void {
  safeWriteJson(STORAGE_KEYS.forms, forms);
}

export function loadSavedFormSubmissions(): FormSubmission[] {
  const loaded = safeReadJson<FormSubmission[]>(STORAGE_KEYS.formSubmissions, []);
  if (!Array.isArray(loaded)) return [];
  return loaded;
}

export function saveFormSubmissions(items: FormSubmission[]): void {
  safeWriteJson(STORAGE_KEYS.formSubmissions, items.slice(0, 300));
}

export const DEFAULT_AUTOMATION_CHECKLIST: AutomationChecklist = {
  gmailConnected: true,
  sourcesReviewed: false,
  subscribersAdded: false,
  testEmailSent: false,
  appsScriptCopied: false,
  dailyTriggerInstalled: false,
  websiteFormConnected: false,
  googleSheetConnected: false,
};

export function loadAutomationChecklist(): AutomationChecklist {
  const loaded = safeReadJson<Partial<AutomationChecklist>>(STORAGE_KEYS.checklist, {});
  return {
    ...DEFAULT_AUTOMATION_CHECKLIST,
    ...loaded,
  };
}

export function saveAutomationChecklist(checklist: AutomationChecklist): void {
  safeWriteJson(STORAGE_KEYS.checklist, checklist);
}

export function loadSheetConfig(): GoogleSheetConfig | null {
  const loaded = safeReadJson<GoogleSheetConfig | null>(STORAGE_KEYS.sheetConfig, null);
  if (!loaded || !loaded.spreadsheetId || !loaded.sheetName) return null;
  return loaded;
}

export function saveSheetConfig(config: GoogleSheetConfig | null): void {
  if (!config) {
    window.localStorage.removeItem(STORAGE_KEYS.sheetConfig);
    return;
  }
  safeWriteJson(STORAGE_KEYS.sheetConfig, config);
}
