export const INDUSTRIES = [
  'Electrical Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
  'Software Engineering',
  'Artificial Intelligence',
  'Agriculture',
  'Healthcare',
  'Robotics',
  'Renewable Energy',
  'Automotive',
  'Aerospace',
  'Construction',
  'Biotechnology',
  'Manufacturing',
  'Environmental Technology',
  'Education Technology',
  'Telecommunications',
  'Emerging Technologies',
] as const;

export type Industry = (typeof INDUSTRIES)[number];

export interface RssSource {
  id: string;
  name: string;
  url: string;
  defaultIndustry: Industry;
  category: string;
  active: boolean;
}

export interface InnovationArticle {
  id: string;
  title: string;
  url: string;
  publishedAt: string;
  sourceName: string;
  sourceId: string;
  description: string;
  summary: string;
  whyItMatters: string;
  realWorldApplications: string[];
  industry: Industry;
  imageUrl?: string;
  rankScore: number;
  rankReasons: string[];
  isTopPick: boolean;
}

export interface SourceFetchResult {
  sourceId: string;
  sourceName: string;
  url: string;
  ok: boolean;
  itemsFound: number;
  itemsKept: number;
  error?: string;
  fetchedAt: string;
}

export interface FetchPipelineResponse {
  fetchedAt: string;
  totalRawItems: number;
  duplicatesRemoved: number;
  irrelevantFiltered: number;
  articles: InnovationArticle[];
  topFive: InnovationArticle[];
  sourceResults: SourceFetchResult[];
  issueKey: string;
}

export interface Subscriber {
  id: string;
  email: string;
  name?: string;
  selected: boolean;
  unsubscribed: boolean;
  addedAt: string;
}

export interface DeliveryRecipientResult {
  email: string;
  status: 'sent' | 'failed' | 'skipped';
  messageId?: string;
  error?: string;
  timestamp: string;
}

export interface NewsletterSendRecord {
  id: string;
  issueKey: string;
  subject: string;
  sentAt: string;
  isTest: boolean;
  senderEmail: string;
  totalTargeted: number;
  sentCount: number;
  failedCount: number;
  status: 'completed' | 'partial' | 'failed';
  recipients: DeliveryRecipientResult[];
  articleCount: number;
}

export type WeekDay = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export const ALL_WEEK_DAYS: WeekDay[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export interface NewsletterSettings {
  senderName: string;
  replyToEmail: string;
  unsubscribeEmail: string;
  introNote: string;
  maxArticlesPerIndustry: number;
  automationMode: 'fetch_and_send' | 'preview_first';
  scheduleEnabled: boolean;
  scheduleTime: string; // HH:MM 24h local time
  scheduleDays: WeekDay[];
  scheduleTimezone: string;
  lastScheduledRunDate?: string; // YYYY-MM-DD
  gmailDailyLimitWarning: number;
  sendDelayMs: number;
  autoImportFormSubscribers: boolean;
  autoSelectFormSubscribers: boolean;
}

export interface SignupFormConfig {
  id: string;
  token: string;
  name: string;
  headline: string;
  description: string;
  buttonLabel: string;
  accentColor: string;
  successMessage: string;
  redirectUrl?: string;
  showNameField: boolean;
  requireName: boolean;
  showOrganizationField: boolean;
  showIndustryInterests: boolean;
  consentLabel: string;
  requireConsent: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FormSubmission {
  id: string;
  formId: string;
  formName: string;
  email: string;
  name?: string;
  organization?: string;
  interests?: string[];
  sourceUrl?: string;
  submittedAt: string;
  status: 'new' | 'imported' | 'duplicate' | 'skipped';
}

export interface AutomationChecklist {
  gmailConnected: boolean;
  sourcesReviewed: boolean;
  subscribersAdded: boolean;
  testEmailSent: boolean;
  appsScriptCopied: boolean;
  dailyTriggerInstalled: boolean;
  websiteFormConnected: boolean;
  googleSheetConnected: boolean;
}

export interface SheetTabInfo {
  sheetId: number;
  title: string;
}

export interface GoogleSheetConfig {
  spreadsheetId: string;
  spreadsheetTitle: string;
  sheetName: string;
  spreadsheetUrl: string;
  autoAppendFormSignups: boolean;
  lastSyncedAt?: string;
}

export const DEFAULT_RSS_SOURCES: RssSource[] = [
  {
    id: 'ieee-spectrum',
    name: 'IEEE Spectrum',
    url: 'https://spectrum.ieee.org/feeds/feed.rss',
    defaultIndustry: 'Electrical Engineering',
    category: 'Engineering',
    active: true,
  },
  {
    id: 'mit-tech-review',
    name: 'MIT Technology Review',
    url: 'https://www.technologyreview.com/feed/',
    defaultIndustry: 'Artificial Intelligence',
    category: 'Technology',
    active: true,
  },
  {
    id: 'new-atlas',
    name: 'New Atlas',
    url: 'https://newatlas.com/index.rss',
    defaultIndustry: 'Emerging Technologies',
    category: 'Innovation',
    active: true,
  },
  {
    id: 'sciencedaily-tech',
    name: 'ScienceDaily Technology',
    url: 'https://www.sciencedaily.com/rss/top/technology.xml',
    defaultIndustry: 'Software Engineering',
    category: 'Science & Research',
    active: true,
  },
  {
    id: 'sciencedaily-science',
    name: 'ScienceDaily Science',
    url: 'https://www.sciencedaily.com/rss/top/science.xml',
    defaultIndustry: 'Biotechnology',
    category: 'Science & Research',
    active: true,
  },
  {
    id: 'phys-org-tech',
    name: 'Phys.org Technology',
    url: 'https://phys.org/rss-feed/technology-news/',
    defaultIndustry: 'Electrical Engineering',
    category: 'Physics & Engineering',
    active: true,
  },
  {
    id: 'nasa-news',
    name: 'NASA News Releases',
    url: 'https://www.nasa.gov/news-release/feed/',
    defaultIndustry: 'Aerospace',
    category: 'Government Research',
    active: true,
  },
  {
    id: 'mit-news-research',
    name: 'MIT News Research',
    url: 'https://news.mit.edu/rss/research',
    defaultIndustry: 'Emerging Technologies',
    category: 'University Research',
    active: true,
  },
  {
    id: 'nature-latest',
    name: 'Nature',
    url: 'https://www.nature.com/nature.rss',
    defaultIndustry: 'Biotechnology',
    category: 'Peer-Reviewed Research',
    active: true,
  },
  {
    id: 'cleantechnica',
    name: 'CleanTechnica',
    url: 'https://cleantechnica.com/feed/',
    defaultIndustry: 'Renewable Energy',
    category: 'Energy & Climate',
    active: true,
  },
  {
    id: 'agfundernews',
    name: 'AgFunderNews',
    url: 'https://agfundernews.com/feed',
    defaultIndustry: 'Agriculture',
    category: 'AgriTech Research',
    active: true,
  },
  {
    id: 'ars-science',
    name: 'Ars Technica Science',
    url: 'https://feeds.arstechnica.com/arstechnica/science',
    defaultIndustry: 'Emerging Technologies',
    category: 'Science & Engineering',
    active: true,
  },
];

export const DEFAULT_NEWSLETTER_SETTINGS: NewsletterSettings = {
  senderName: 'Innovation Radar AI',
  replyToEmail: '',
  unsubscribeEmail: '',
  introNote:
    'Here is your curated briefing of notable scientific, engineering, and technology breakthroughs discovered from public research feeds worldwide.',
  maxArticlesPerIndustry: 3,
  automationMode: 'fetch_and_send',
  scheduleEnabled: false,
  scheduleTime: '08:00',
  scheduleDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  scheduleTimezone:
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      : 'UTC',
  gmailDailyLimitWarning: 450,
  sendDelayMs: 350,
  autoImportFormSubscribers: true,
  autoSelectFormSubscribers: true,
};
