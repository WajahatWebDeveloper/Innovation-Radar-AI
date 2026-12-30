import {
  type NewsletterSettings,
  type RssSource,
  type Subscriber,
} from '../types.ts';

export function generateAppsScriptCode(params: {
  sources: RssSource[];
  subscribers: Subscriber[];
  settings: NewsletterSettings;
  senderEmail: string;
}): string {
  const activeSources = params.sources
    .filter((s) => s.active)
    .map((s) => ({ name: s.name, url: s.url, industry: s.defaultIndustry }));

  const activeSubscribers = params.subscribers
    .filter((s) => s.selected && !s.unsubscribed)
    .map((s) => s.email);

  const hour = Number(params.settings.scheduleTime.split(':')[0] || 8);
  const safeHour = Number.isFinite(hour) && hour >= 0 && hour <= 23 ? hour : 8;
  const senderName = params.settings.senderName.trim() || 'Innovation Radar AI';
  const introNote = params.settings.introNote.trim();
  const unsubEmail =
    params.settings.unsubscribeEmail.trim() ||
    params.settings.replyToEmail.trim() ||
    params.senderEmail;

  return `/**
 * Innovation Radar AI — Free Daily Automated Newsletter (Google Apps Script)
 * Generated on ${new Date().toISOString().slice(0, 10)}
 *
 * SETUP:
 * 1. Go to https://script.google.com -> New project
 * 2. Paste this entire file into Code.gs and Save
 * 3. Select "runDailyNewsletter" and click Run once to authorize Gmail & external fetch
 * 4. Run "installDailyTrigger" once to enable automatic daily emails at ${String(safeHour).padStart(2, '0')}:00
 *
 * Note: Free Gmail accounts allow up to 100 MailApp recipients/day (1,500 on Google Workspace).
 * No paid server, database, or API key is required.
 */

const CONFIG = {
  SENDER_NAME: ${JSON.stringify(senderName)},
  UNSUBSCRIBE_EMAIL: ${JSON.stringify(unsubEmail)},
  INTRO_NOTE: ${JSON.stringify(introNote)},
  SCHEDULE_HOUR: ${safeHour},
  MAX_ITEMS_PER_FEED: 10,
  TOP_PICKS: 5,
  SUBSCRIBERS: ${JSON.stringify(activeSubscribers, null, 2)},
  SOURCES: ${JSON.stringify(activeSources, null, 2)}
};

function installDailyTrigger() {
  // Remove any previous trigger to avoid duplicates
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'runDailyNewsletter') {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger('runDailyNewsletter')
    .timeBased()
    .everyDays(1)
    .atHour(CONFIG.SCHEDULE_HOUR)
    .create();
  Logger.log('Daily trigger installed for hour ' + CONFIG.SCHEDULE_HOUR);
}

function disableDailyTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'runDailyNewsletter') {
      ScriptApp.deleteTrigger(t);
    }
  });
  Logger.log('Daily trigger removed.');
}

function runDailyNewsletter() {
  const todayKey = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('LAST_SENT_DATE') === todayKey) {
    Logger.log('Already sent today (' + todayKey + '). Skipping duplicate run.');
    return;
  }

  if (!CONFIG.SUBSCRIBERS || CONFIG.SUBSCRIBERS.length === 0) {
    Logger.log('No subscribers configured in CONFIG.SUBSCRIBERS.');
    return;
  }

  const remainingQuota = MailApp.getRemainingDailyQuota();
  if (remainingQuota < CONFIG.SUBSCRIBERS.length) {
    Logger.log('Insufficient Gmail daily quota: ' + remainingQuota + ' remaining.');
    return;
  }

  const articles = fetchAllFeeds_();
  if (articles.length === 0) {
    Logger.log('No articles fetched. Aborting send.');
    return;
  }

  const topFive = articles.slice(0, CONFIG.TOP_PICKS);
  const dateLabel = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'MMMM d, yyyy');
  const subject = 'Innovation Radar AI | Latest Global Innovations | ' + dateLabel;

  let sentCount = 0;
  CONFIG.SUBSCRIBERS.forEach(function (email) {
    const html = buildHtml_(subject, dateLabel, topFive, articles.slice(CONFIG.TOP_PICKS, 17), email);
    const plain = buildPlainText_(subject, topFive, email);
    MailApp.sendEmail({
      to: email,
      subject: subject,
      htmlBody: html,
      body: plain,
      name: CONFIG.SENDER_NAME
    });
    sentCount++;
    Utilities.sleep(300);
  });

  props.setProperty('LAST_SENT_DATE', todayKey);
  Logger.log('Sent newsletter to ' + sentCount + ' subscribers.');
}

function fetchAllFeeds_() {
  const seen = {};
  const collected = [];

  CONFIG.SOURCES.forEach(function (src) {
    try {
      const resp = UrlFetchApp.fetch(src.url, { muteHttpExceptions: true, followRedirects: true });
      if (resp.getResponseCode() !== 200) return;
      const doc = XmlService.parse(resp.getContentText());
      const root = doc.getRootElement();
      const nsAtom = XmlService.getNamespace('http://www.w3.org/2005/Atom');

      const channel = root.getChild('channel');
      if (channel) {
        const items = channel.getChildren('item').slice(0, CONFIG.MAX_ITEMS_PER_FEED);
        items.forEach(function (item) {
          const title = cleanText_(item.getChildText('title'));
          const url = cleanText_(item.getChildText('link'));
          const desc = cleanText_(item.getChildText('description')).slice(0, 320);
          if (!title || !url || seen[url]) return;
          seen[url] = true;
          collected.push({ title: title, url: url, summary: desc, source: src.name, industry: src.industry });
        });
      } else {
        const entries = root.getChildren('entry', nsAtom).slice(0, CONFIG.MAX_ITEMS_PER_FEED);
        entries.forEach(function (entry) {
          const title = cleanText_(entry.getChildText('title', nsAtom));
          const linkEl = entry.getChild('link', nsAtom);
          const url = linkEl ? (linkEl.getAttribute('href') ? linkEl.getAttribute('href').getValue() : '') : '';
          const desc = cleanText_(entry.getChildText('summary', nsAtom) || entry.getChildText('content', nsAtom)).slice(0, 320);
          if (!title || !url || seen[url]) return;
          seen[url] = true;
          collected.push({ title: title, url: url, summary: desc, source: src.name, industry: src.industry });
        });
      }
    } catch (e) {
      Logger.log('Failed feed ' + src.name + ': ' + e.message);
    }
  });

  return collected;
}

function cleanText_(str) {
  if (!str) return '';
  return str.replace(/<[^>]+>/g, ' ').replace(/\\s+/g, ' ').trim();
}

function escapeHtml_(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildHtml_(subject, dateLabel, topFive, more, recipientEmail) {
  const topRows = topFive.map(function (a, i) {
    return '<div style="padding:14px 0;border-bottom:1px solid #e2e8f0;">'
      + '<p style="margin:0 0 4px;font-size:12px;color:#64748b;">#' + (i + 1) + ' · ' + escapeHtml_(a.industry) + ' · ' + escapeHtml_(a.source) + '</p>'
      + '<h3 style="margin:0 0 6px;font-size:17px;"><a href="' + escapeHtml_(a.url) + '" style="color:#0f172a;text-decoration:none;">' + escapeHtml_(a.title) + '</a></h3>'
      + '<p style="margin:0 0 8px;font-size:14px;color:#334155;line-height:1.5;">' + escapeHtml_(a.summary) + '</p>'
      + '<a href="' + escapeHtml_(a.url) + '" style="font-size:13px;color:#1d4ed8;text-decoration:none;">Read at ' + escapeHtml_(a.source) + ' &rarr;</a>'
      + '</div>';
  }).join('');

  const moreRows = more.map(function (a) {
    return '<li style="margin:0 0 8px;font-size:14px;color:#334155;"><a href="' + escapeHtml_(a.url) + '" style="color:#0f172a;font-weight:600;text-decoration:none;">' + escapeHtml_(a.title) + '</a> <span style="color:#64748b;font-size:12px;">(' + escapeHtml_(a.industry) + ' · ' + escapeHtml_(a.source) + ')</span></li>';
  }).join('');

  return '<div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">'
    + '<div style="background:#0f172a;color:#fff;padding:24px 28px;">'
    + '<div style="font-size:12px;color:#93c5fd;">' + escapeHtml_(dateLabel) + '</div>'
    + '<h1 style="margin:6px 0 2px;font-size:22px;">Innovation Radar AI</h1>'
    + '<div style="font-size:13px;color:#cbd5e1;">Discover the Latest Innovations Worldwide</div>'
    + '</div>'
    + '<div style="padding:20px 28px;">'
    + '<p style="font-size:14px;color:#334155;line-height:1.6;">' + escapeHtml_(CONFIG.INTRO_NOTE) + '</p>'
    + '<h2 style="font-size:16px;border-bottom:2px solid #1d4ed8;padding-bottom:6px;margin-top:20px;">Top 5 Innovations</h2>'
    + topRows
    + (moreRows ? '<h2 style="font-size:16px;border-bottom:2px solid #0f172a;padding-bottom:6px;margin-top:24px;">More Discoveries</h2><ul style="padding-left:18px;">' + moreRows + '</ul>' : '')
    + '</div>'
    + '<div style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:18px 28px;font-size:12px;color:#64748b;">'
    + 'Sent by ' + escapeHtml_(CONFIG.SENDER_NAME) + '. To unsubscribe from ' + escapeHtml_(recipientEmail) + ', email <a href="mailto:' + encodeURIComponent(CONFIG.UNSUBSCRIBE_EMAIL) + '?subject=Unsubscribe">' + escapeHtml_(CONFIG.UNSUBSCRIBE_EMAIL) + '</a>.'
    + '</div></div>';
}

function buildPlainText_(subject, topFive, recipientEmail) {
  const lines = [subject, '', CONFIG.INTRO_NOTE, '', 'TOP 5 INNOVATIONS'];
  topFive.forEach(function (a, i) {
    lines.push((i + 1) + '. ' + a.title + ' (' + a.source + ') - ' + a.url);
  });
  lines.push('', 'To unsubscribe ' + recipientEmail + ', reply with UNSUBSCRIBE to ' + CONFIG.UNSUBSCRIBE_EMAIL);
  return lines.join('\\n');
}
`;
}

export function generateSheetFormWebhookScript(formName: string): string {
  return `/**
 * Innovation Radar AI — Free Google Sheet Website Form Collector
 * Form: ${formName}
 *
 * SETUP (100% Free, 24/7 Cloud Storage):
 * 1. Create a new Google Sheet and add headers in Row 1:
 *    Timestamp | Email | Name | Organization | Interests | Source URL
 * 2. Click Extensions -> Apps Script, paste this code, and Save
 * 3. Click Deploy -> New deployment -> Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 4. Copy the Web app URL and point your website form (or webhook) to it.
 */

function doPost(e) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    var data = {};
    if (e.postData && e.postData.type && e.postData.type.indexOf('application/json') !== -1) {
      data = JSON.parse(e.postData.contents || '{}');
    } else if (e.parameter) {
      data = e.parameter;
    }

    if (data._hp) {
      return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
    }

    var email = String(data.email || '').trim().toLowerCase();
    if (!email || email.indexOf('@') === -1) {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Invalid email' })).setMimeType(ContentService.MimeType.JSON);
    }

    sheet.appendRow([
      new Date().toISOString(),
      email,
      String(data.name || '').trim(),
      String(data.organization || '').trim(),
      Array.isArray(data.interests) ? data.interests.join(', ') : String(data.interests || ''),
      String(data.sourceUrl || '').trim()
    ]);

    return ContentService.createTextOutput(JSON.stringify({ ok: true, email: email })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: err.message })).setMimeType(ContentService.MimeType.JSON);
  }
}
`;
}
