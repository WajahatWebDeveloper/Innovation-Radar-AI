import {
  type FormSubmission,
  type GoogleSheetConfig,
  type SheetTabInfo,
  type Subscriber,
} from '../types.ts';
import { createSubscriberId, isValidEmail, normalizeEmail } from './storage.ts';

const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export class SheetsAuthExpiredError extends Error {
  constructor(
    message = 'Your Google session expired. Please sign in with Google again to access Google Sheets.'
  ) {
    super(message);
    this.name = 'SheetsAuthExpiredError';
  }
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/);
  if (urlMatch && urlMatch[1]) return urlMatch[1];
  if (/^[a-zA-Z0-9_-]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

function escapeSheetRange(sheetName: string, cellRange: string): string {
  const safeName = sheetName.replace(/'/g, "''");
  return `'${safeName}'!${cellRange}`;
}

async function sheetsFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (resp.status === 401) {
    throw new SheetsAuthExpiredError();
  }

  const data = (await resp.json().catch(() => ({}))) as T & {
    error?: { message?: string; code?: number };
  };

  if (!resp.ok) {
    throw new Error(
      data?.error?.message || `Google Sheets API error (HTTP ${resp.status}).`
    );
  }

  return data;
}

export async function fetchSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<{
  spreadsheetId: string;
  title: string;
  url: string;
  tabs: SheetTabInfo[];
}> {
  const fields = encodeURIComponent(
    'spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)'
  );
  const data = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  }>(`${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}?fields=${fields}`, accessToken);

  const tabs: SheetTabInfo[] = (data.sheets || [])
    .map((s) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title || 'Sheet1',
    }))
    .filter((t) => Boolean(t.title));

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Untitled Spreadsheet',
    url:
      data.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${encodeURIComponent(data.spreadsheetId)}/edit`,
    tabs,
  };
}

export async function createSubscriberSpreadsheet(
  accessToken: string,
  title = 'Innovation Radar AI Subscribers'
): Promise<GoogleSheetConfig> {
  const created = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(SHEETS_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: title.trim() || 'Innovation Radar AI Subscribers' },
      sheets: [{ properties: { title: 'Subscribers' } }],
    }),
  });

  const sheetName = created.sheets?.[0]?.properties?.title || 'Subscribers';
  const spreadsheetId = created.spreadsheetId;
  const range = encodeURIComponent(escapeSheetRange(sheetName, 'A1:E1'));

  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${range}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: [['Email', 'Name', 'Status', 'Added At', 'Source']],
      }),
    }
  );

  return {
    spreadsheetId,
    spreadsheetTitle: created.properties?.title || title,
    sheetName,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/edit`,
    autoAppendFormSignups: true,
    lastSyncedAt: new Date().toISOString(),
  };
}

export async function importSubscribersFromSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string
): Promise<{
  subscribers: Subscriber[];
  skippedInvalid: number;
  totalRows: number;
}> {
  const range = encodeURIComponent(escapeSheetRange(sheetName, 'A1:H2000'));
  const data = await sheetsFetch<{ values?: string[][] }>(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${range}`,
    accessToken
  );

  const rows = data.values || [];
  if (rows.length === 0) {
    return { subscribers: [], skippedInvalid: 0, totalRows: 0 };
  }

  const firstRowLower = rows[0].map((c) => String(c || '').trim().toLowerCase());
  const looksLikeHeader = firstRowLower.some((c) =>
    ['email', 'e-mail', 'email address', 'subscriber', 'name', 'status', 'timestamp'].includes(c)
  );

  let emailCol = -1;
  let nameCol = -1;
  let statusCol = -1;
  let addedCol = -1;

  if (looksLikeHeader) {
    emailCol = firstRowLower.findIndex((c) => c.includes('email') || c.includes('e-mail'));
    nameCol = firstRowLower.findIndex((c) => c.includes('name') && !c.includes('form'));
    statusCol = firstRowLower.findIndex((c) => c.includes('status') || c.includes('subscrib'));
    addedCol = firstRowLower.findIndex((c) => c.includes('date') || c.includes('time') || c.includes('added'));
  }

  const dataRows = looksLikeHeader ? rows.slice(1) : rows;
  const seen = new Set<string>();
  const imported: Subscriber[] = [];
  let skippedInvalid = 0;

  for (const row of dataRows) {
    if (!Array.isArray(row) || row.every((cell) => !String(cell || '').trim())) continue;

    let rawEmail = emailCol >= 0 ? String(row[emailCol] || '').trim() : '';
    if (!rawEmail) {
      // Fallback: find first cell in the row that is a valid email address
      const found = row.find((cell) => isValidEmail(String(cell || '')));
      rawEmail = found ? String(found).trim() : '';
    }

    const email = normalizeEmail(rawEmail);
    if (!isValidEmail(email)) {
      skippedInvalid++;
      continue;
    }
    if (seen.has(email)) continue;
    seen.add(email);

    const name =
      nameCol >= 0 && row[nameCol] ? String(row[nameCol]).trim() || undefined : undefined;
    const statusText = statusCol >= 0 ? String(row[statusCol] || '').trim().toLowerCase() : '';
    const unsubscribed = statusText === 'unsubscribed' || statusText === 'false' || statusText === 'no';
    const rawAdded = addedCol >= 0 ? String(row[addedCol] || '').trim() : '';
    const parsedDate = rawAdded ? new Date(rawAdded) : new Date();
    const addedAt = Number.isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString();

    imported.push({
      id: createSubscriberId(),
      email,
      name,
      selected: !unsubscribed,
      unsubscribed,
      addedAt,
    });
  }

  return {
    subscribers: imported,
    skippedInvalid,
    totalRows: dataRows.length,
  };
}

export async function pushSubscribersToSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
  subscribers: Subscriber[]
): Promise<{ rowsWritten: number }> {
  // Clear existing data in A1:E5000 first so removed subscribers are reflected cleanly
  const clearRange = encodeURIComponent(escapeSheetRange(sheetName, 'A1:E5000'));
  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${clearRange}:clear`,
    accessToken,
    { method: 'POST', body: '{}' }
  );

  const values: string[][] = [
    ['Email', 'Name', 'Status', 'Added At', 'Source'],
    ...subscribers.map((sub) => [
      sub.email,
      sub.name || '',
      sub.unsubscribed ? 'Unsubscribed' : sub.selected ? 'Subscribed' : 'Paused',
      sub.addedAt,
      'Innovation Radar AI',
    ]),
  ];

  const writeRange = encodeURIComponent(escapeSheetRange(sheetName, `A1:E${values.length}`));
  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${writeRange}?valueInputOption=RAW`,
    accessToken,
    {
      method: 'PUT',
      body: JSON.stringify({ values }),
    }
  );

  return { rowsWritten: subscribers.length };
}

export async function appendFormSubmissionToSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
  submission: FormSubmission
): Promise<void> {
  const range = encodeURIComponent(escapeSheetRange(sheetName, 'A:E'));
  await sheetsFetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        values: [
          [
            submission.email,
            submission.name || '',
            'Subscribed',
            submission.submittedAt,
            `Form: ${submission.formName}`,
          ],
        ],
      }),
    }
  );
}
