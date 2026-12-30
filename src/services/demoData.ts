import {
  type AutomationChecklist,
  type FormSubmission,
  type NewsletterSendRecord,
  type Subscriber,
} from '../types.ts';

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

export const DEMO_USER_EMAIL = 'demo@innovationradar.local';
export const DEMO_USER_NAME = 'Demo Workspace';

export function buildDemoSubscribers(): Subscriber[] {
  return [
    {
      id: 'demo-sub-1',
      email: 'alex.demo@example.com',
      name: 'Alex Rivera (Demo)',
      selected: true,
      unsubscribed: false,
      addedAt: hoursAgo(48),
    },
    {
      id: 'demo-sub-2',
      email: 'priya.demo@example.com',
      name: 'Priya Nair (Demo)',
      selected: true,
      unsubscribed: false,
      addedAt: hoursAgo(30),
    },
    {
      id: 'demo-sub-3',
      email: 'marco.demo@example.com',
      name: 'Marco Chen (Demo)',
      selected: true,
      unsubscribed: false,
      addedAt: hoursAgo(12),
    },
    {
      id: 'demo-sub-4',
      email: 'hana.demo@example.com',
      name: 'Hana Sato (Demo)',
      selected: false,
      unsubscribed: true,
      addedAt: hoursAgo(96),
    },
  ];
}

export function buildDemoFormSubmissions(): FormSubmission[] {
  return [
    {
      id: 'demo-fsub-1',
      formId: 'demo-form',
      formName: 'Main Website Signup',
      email: 'marco.demo@example.com',
      name: 'Marco Chen (Demo)',
      organization: 'Grid Labs (Demo)',
      interests: ['Renewable Energy', 'Electrical Engineering'],
      submittedAt: hoursAgo(12),
      status: 'imported',
    },
  ];
}

export function buildDemoSendHistory(): NewsletterSendRecord[] {
  return [];
}

export function buildDemoChecklist(): AutomationChecklist {
  return {
    gmailConnected: false,
    sourcesReviewed: true,
    subscribersAdded: true,
    testEmailSent: false,
    appsScriptCopied: false,
    dailyTriggerInstalled: false,
    websiteFormConnected: true,
    googleSheetConnected: false,
  };
}
