import {
  type DeliveryRecipientResult,
  type InnovationArticle,
  type NewsletterSettings,
} from '../types.ts';
import { buildNewsletterEmail } from './newsletterTemplate.ts';

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeMimeHeader(value: string): string {
  // Use RFC 2047 UTF-8 Base64 encoding when non-ASCII characters are present
  if (/^[\x20-\x7E]*$/.test(value)) {
    return value.replace(/[\r\n]/g, ' ');
  }
  const clean = value.replace(/[\r\n]/g, ' ');
  const bytes = new TextEncoder().encode(clean);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return `=?UTF-8?B?${btoa(binary)}?=`;
}

function sanitizeHeaderEmail(value: string): string {
  return value.replace(/[\r\n<>]/g, '').trim();
}

function buildMimeMessage(params: {
  fromName: string;
  fromEmail: string;
  toEmail: string;
  replyTo?: string;
  subject: string;
  textBody: string;
  htmlBody: string;
  unsubscribeUrl: string;
  unsubscribeEmail: string;
}): string {
  const boundary = `radar_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const cleanFromName = encodeMimeHeader(params.fromName.replace(/["<>]/g, '').trim() || 'Innovation Radar AI');
  const cleanFromEmail = sanitizeHeaderEmail(params.fromEmail);
  const cleanToEmail = sanitizeHeaderEmail(params.toEmail);
  const cleanUnsubEmail = sanitizeHeaderEmail(params.unsubscribeEmail || params.fromEmail);

  const headers = [
    `From: ${cleanFromName} <${cleanFromEmail}>`,
    `To: ${cleanToEmail}`,
    `Subject: ${encodeMimeHeader(params.subject)}`,
    'MIME-Version: 1.0',
    `List-Unsubscribe: <mailto:${cleanUnsubEmail}?subject=UNSUBSCRIBE>, <${params.unsubscribeUrl}>`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];

  if (params.replyTo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(params.replyTo.trim())) {
    headers.splice(2, 0, `Reply-To: ${sanitizeHeaderEmail(params.replyTo)}`);
  }

  return [
    ...headers,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    params.textBody,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    params.htmlBody,
    '',
    `--${boundary}--`,
  ].join('\r\n');
}

export class GmailAuthExpiredError extends Error {
  constructor(message = 'Your Gmail session expired. Please sign in with Google again to continue sending.') {
    super(message);
    this.name = 'GmailAuthExpiredError';
  }
}

export async function sendSingleGmailMessage(params: {
  accessToken: string;
  fromEmail: string;
  toEmail: string;
  articles: InnovationArticle[];
  topFive: InnovationArticle[];
  settings: NewsletterSettings;
  publishedIsoDate?: string;
}): Promise<{ id: string }> {
  const { accessToken, fromEmail, toEmail, articles, topFive, settings, publishedIsoDate } = params;

  const built = buildNewsletterEmail({
    articles,
    topFive,
    settings,
    senderEmail: fromEmail,
    recipientEmail: toEmail,
    publishedIsoDate,
  });

  const rawMime = buildMimeMessage({
    fromName: settings.senderName,
    fromEmail,
    toEmail,
    replyTo: settings.replyToEmail,
    subject: built.subject,
    textBody: built.text,
    htmlBody: built.html,
    unsubscribeUrl: built.unsubscribeUrl,
    unsubscribeEmail: settings.unsubscribeEmail || settings.replyToEmail || fromEmail,
  });

  const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw: toBase64Url(rawMime) }),
  });

  if (response.status === 401) {
    throw new GmailAuthExpiredError();
  }

  const data = (await response.json().catch(() => ({}))) as {
    id?: string;
    error?: { message?: string; code?: number };
  };

  if (!response.ok || !data.id) {
    const errMsg = data?.error?.message || `Gmail API returned HTTP ${response.status}.`;
    throw new Error(errMsg);
  }

  return { id: data.id };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function sendNewsletterBatch(params: {
  accessToken: string;
  fromEmail: string;
  recipients: string[];
  articles: InnovationArticle[];
  topFive: InnovationArticle[];
  settings: NewsletterSettings;
  publishedIsoDate?: string;
  onProgress?: (progress: {
    completed: number;
    total: number;
    currentEmail: string;
    latestResult: DeliveryRecipientResult;
  }) => void;
  abortSignal?: AbortSignal;
}): Promise<{
  results: DeliveryRecipientResult[];
  authExpired: boolean;
}> {
  const {
    accessToken,
    fromEmail,
    recipients,
    articles,
    topFive,
    settings,
    publishedIsoDate,
    onProgress,
    abortSignal,
  } = params;

  const uniqueRecipients = Array.from(new Set(recipients.map((e) => e.trim().toLowerCase()).filter(Boolean)));
  const results: DeliveryRecipientResult[] = [];
  const delayMs = Math.max(150, Math.min(2000, settings.sendDelayMs || 350));
  let authExpired = false;

  for (let i = 0; i < uniqueRecipients.length; i++) {
    const email = uniqueRecipients[i];

    if (abortSignal?.aborted) {
      const skipped: DeliveryRecipientResult = {
        email,
        status: 'skipped',
        error: 'Cancelled by user before sending.',
        timestamp: new Date().toISOString(),
      };
      results.push(skipped);
      onProgress?.({
        completed: i + 1,
        total: uniqueRecipients.length,
        currentEmail: email,
        latestResult: skipped,
      });
      continue;
    }

    try {
      const sent = await sendSingleGmailMessage({
        accessToken,
        fromEmail,
        toEmail: email,
        articles,
        topFive,
        settings,
        publishedIsoDate,
      });
      const result: DeliveryRecipientResult = {
        email,
        status: 'sent',
        messageId: sent.id,
        timestamp: new Date().toISOString(),
      };
      results.push(result);
      onProgress?.({
        completed: i + 1,
        total: uniqueRecipients.length,
        currentEmail: email,
        latestResult: result,
      });
    } catch (err) {
      if (err instanceof GmailAuthExpiredError) {
        authExpired = true;
        const failed: DeliveryRecipientResult = {
          email,
          status: 'failed',
          error: err.message,
          timestamp: new Date().toISOString(),
        };
        results.push(failed);
        onProgress?.({
          completed: i + 1,
          total: uniqueRecipients.length,
          currentEmail: email,
          latestResult: failed,
        });
        break;
      }

      const failed: DeliveryRecipientResult = {
        email,
        status: 'failed',
        error: err instanceof Error ? err.message : 'Failed to deliver message via Gmail.',
        timestamp: new Date().toISOString(),
      };
      results.push(failed);
      onProgress?.({
        completed: i + 1,
        total: uniqueRecipients.length,
        currentEmail: email,
        latestResult: failed,
      });
    }

    if (i < uniqueRecipients.length - 1) {
      await sleep(delayMs);
    }
  }

  return { results, authExpired };
}
