import {
  type Industry,
  type InnovationArticle,
  type NewsletterSettings,
} from '../types.ts';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHref(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return escapeHtml(parsed.toString());
    }
  } catch {
    // fall through
  }
  return '#';
}

export function formatNewsletterDate(isoDate?: string): string {
  const d = isoDate ? new Date(isoDate) : new Date();
  const valid = Number.isNaN(d.getTime()) ? new Date() : d;
  return valid.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function buildNewsletterSubject(isoDate?: string): string {
  return `Innovation Radar AI | Latest Global Innovations | ${formatNewsletterDate(isoDate)}`;
}

export interface BuiltNewsletter {
  subject: string;
  html: string;
  text: string;
  unsubscribeUrl: string;
  industryGroups: Array<{ industry: Industry; articles: InnovationArticle[] }>;
}

export function groupArticlesByIndustry(
  articles: InnovationArticle[],
  maxPerIndustry: number
): Array<{ industry: Industry; articles: InnovationArticle[] }> {
  const map = new Map<Industry, InnovationArticle[]>();
  for (const art of articles) {
    const existing = map.get(art.industry) || [];
    if (existing.length < Math.max(1, maxPerIndustry)) {
      existing.push(art);
      map.set(art.industry, existing);
    }
  }
  return Array.from(map.entries())
    .map(([industry, items]) => ({ industry, articles: items }))
    .sort((a, b) => a.industry.localeCompare(b.industry));
}

export function buildNewsletterEmail(params: {
  articles: InnovationArticle[];
  topFive: InnovationArticle[];
  settings: NewsletterSettings;
  senderEmail: string;
  recipientEmail?: string;
  publishedIsoDate?: string;
  appOrigin?: string;
}): BuiltNewsletter {
  const {
    articles,
    topFive,
    settings,
    senderEmail,
    recipientEmail,
    publishedIsoDate,
    appOrigin,
  } = params;

  const dateLabel = formatNewsletterDate(publishedIsoDate);
  const subject = buildNewsletterSubject(publishedIsoDate);
  const senderLabel = settings.senderName.trim() || 'Innovation Radar AI';
  const unsubContact = settings.unsubscribeEmail.trim() || settings.replyToEmail.trim() || senderEmail;
  const origin =
    appOrigin && /^https?:\/\//i.test(appOrigin)
      ? appOrigin.replace(/\/+$/, '')
      : typeof window !== 'undefined'
        ? window.location.origin
        : '';

  const unsubscribeUrl = `${origin}/api/unsubscribe?email=${encodeURIComponent(
    recipientEmail || ''
  )}&sender=${encodeURIComponent(unsubContact)}`;

  const topIds = new Set(topFive.map((a) => a.id));
  const remaining = articles.filter((a) => !topIds.has(a.id));
  const industryGroups = groupArticlesByIndustry(remaining, settings.maxArticlesPerIndustry || 3);

  const topFiveHtml = topFive
    .map((art, index) => {
      const pubDate = formatNewsletterDate(art.publishedAt);
      const appsList = art.realWorldApplications
        .slice(0, 2)
        .map((app) => `<li style="margin:0 0 4px 0;color:#334155;">${escapeHtml(app)}</li>`)
        .join('');

      return `
      <tr>
        <td style="padding:20px 0;border-bottom:1px solid #e2e8f0;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
            <tr>
              <td style="vertical-align:top;">
                <p style="margin:0 0 6px 0;font-size:12px;color:#64748b;font-family:Arial,Helvetica,sans-serif;">
                  #${index + 1} &nbsp;·&nbsp; ${escapeHtml(art.industry)} &nbsp;·&nbsp; ${escapeHtml(art.sourceName)} &nbsp;·&nbsp; ${escapeHtml(pubDate)}
                </p>
                <h3 style="margin:0 0 10px 0;font-size:18px;line-height:1.35;color:#0f172a;font-family:Arial,Helvetica,sans-serif;">
                  <a href="${safeHref(art.url)}" style="color:#0f172a;text-decoration:none;" target="_blank" rel="noopener noreferrer">${escapeHtml(art.title)}</a>
                </h3>
                <p style="margin:0 0 10px 0;font-size:14px;line-height:1.6;color:#334155;font-family:Arial,Helvetica,sans-serif;">
                  ${escapeHtml(art.summary)}
                </p>
                <p style="margin:0 0 8px 0;font-size:13px;line-height:1.55;color:#1e293b;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;font-family:Arial,Helvetica,sans-serif;">
                  <strong>Why it matters:</strong> ${escapeHtml(art.whyItMatters)}
                </p>
                <p style="margin:8px 0 4px 0;font-size:12px;font-weight:bold;color:#475569;font-family:Arial,Helvetica,sans-serif;">
                  Potential real-world applications:
                </p>
                <ul style="margin:0 0 12px 0;padding-left:18px;font-size:13px;line-height:1.5;font-family:Arial,Helvetica,sans-serif;">
                  ${appsList}
                </ul>
                <a href="${safeHref(art.url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;font-size:13px;font-weight:600;color:#1d4ed8;text-decoration:none;font-family:Arial,Helvetica,sans-serif;">
                  Read original article at ${escapeHtml(art.sourceName)} &rarr;
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>`;
    })
    .join('');

  const industryHtml = industryGroups
    .map((group) => {
      const rows = group.articles
        .map((art) => {
          const pubDate = formatNewsletterDate(art.publishedAt);
          return `
          <tr>
            <td style="padding:12px 0;border-bottom:1px solid #f1f5f9;">
              <p style="margin:0 0 4px 0;font-size:15px;font-weight:600;line-height:1.35;color:#0f172a;font-family:Arial,Helvetica,sans-serif;">
                <a href="${safeHref(art.url)}" target="_blank" rel="noopener noreferrer" style="color:#0f172a;text-decoration:none;">${escapeHtml(art.title)}</a>
              </p>
              <p style="margin:0 0 6px 0;font-size:13px;line-height:1.55;color:#475569;font-family:Arial,Helvetica,sans-serif;">
                ${escapeHtml(art.summary)}
              </p>
              <p style="margin:0;font-size:12px;color:#64748b;font-family:Arial,Helvetica,sans-serif;">
                ${escapeHtml(art.sourceName)} &nbsp;·&nbsp; ${escapeHtml(pubDate)} &nbsp;·&nbsp;
                <a href="${safeHref(art.url)}" target="_blank" rel="noopener noreferrer" style="color:#1d4ed8;text-decoration:none;">Source link</a>
              </p>
            </td>
          </tr>`;
        })
        .join('');

      return `
      <tr>
        <td style="padding:20px 0 6px 0;">
          <h3 style="margin:0 0 8px 0;font-size:16px;font-weight:700;color:#1e3a8a;border-bottom:2px solid #e2e8f0;padding-bottom:6px;font-family:Arial,Helvetica,sans-serif;">
            ${escapeHtml(group.industry)}
          </h3>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
            ${rows}
          </table>
        </td>
      </tr>`;
    })
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f1f5f9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:640px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
          <!-- Header -->
          <tr>
            <td style="background-color:#0f172a;padding:28px 32px;text-align:left;">
              <p style="margin:0 0 6px 0;font-size:12px;letter-spacing:0.06em;color:#93c5fd;font-family:Arial,Helvetica,sans-serif;">
                ${escapeHtml(dateLabel)}
              </p>
              <h1 style="margin:0;font-size:24px;line-height:1.25;color:#ffffff;font-family:Arial,Helvetica,sans-serif;">
                Innovation Radar AI
              </h1>
              <p style="margin:6px 0 0 0;font-size:14px;color:#cbd5e1;font-family:Arial,Helvetica,sans-serif;">
                Discover the Latest Innovations Worldwide
              </p>
            </td>
          </tr>

          <!-- Intro -->
          <tr>
            <td style="padding:24px 32px 8px 32px;">
              <p style="margin:0;font-size:15px;line-height:1.6;color:#334155;font-family:Arial,Helvetica,sans-serif;">
                ${escapeHtml(settings.introNote)}
              </p>
              <p style="margin:12px 0 0 0;font-size:12px;color:#64748b;font-family:Arial,Helvetica,sans-serif;">
                ${topFive.length} top featured picks &nbsp;·&nbsp; ${articles.length} curated discoveries across ${new Set(articles.map((a) => a.industry)).size} industries
              </p>
            </td>
          </tr>

          <!-- Top 5 -->
          <tr>
            <td style="padding:16px 32px 8px 32px;">
              <h2 style="margin:0 0 4px 0;font-size:18px;font-weight:700;color:#0f172a;border-bottom:2px solid #1d4ed8;padding-bottom:8px;font-family:Arial,Helvetica,sans-serif;">
                Top 5 Innovations
              </h2>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                ${topFiveHtml || '<tr><td style="padding:16px 0;font-size:14px;color:#64748b;">No featured articles loaded yet.</td></tr>'}
              </table>
            </td>
          </tr>

          ${
            industryGroups.length > 0
              ? `<!-- Industry-wise -->
          <tr>
            <td style="padding:16px 32px 24px 32px;">
              <h2 style="margin:0 0 4px 0;font-size:18px;font-weight:700;color:#0f172a;border-bottom:2px solid #0f172a;padding-bottom:8px;font-family:Arial,Helvetica,sans-serif;">
                Industry-Wise Discoveries
              </h2>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                ${industryHtml}
              </table>
            </td>
          </tr>`
              : ''
          }

          <!-- Footer -->
          <tr>
            <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:24px 32px;">
              <p style="margin:0 0 8px 0;font-size:12px;line-height:1.6;color:#475569;font-family:Arial,Helvetica,sans-serif;">
                Sent by <strong>${escapeHtml(senderLabel)}</strong>${senderEmail ? ` (${escapeHtml(senderEmail)})` : ''}. All summaries link directly to their original public research sources.
              </p>
              <p style="margin:0;font-size:12px;line-height:1.6;color:#64748b;font-family:Arial,Helvetica,sans-serif;">
                Don't want to receive these updates?
                <a href="${safeHref(unsubscribeUrl)}" style="color:#1d4ed8;text-decoration:underline;">Unsubscribe here</a>
                or reply with <strong>UNSUBSCRIBE</strong>.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const textLines: string[] = [
    `${subject}`,
    '='.repeat(Math.min(subject.length, 64)),
    '',
    settings.introNote,
    '',
    'TOP 5 INNOVATIONS',
    '-'.repeat(24),
  ];

  topFive.forEach((art, idx) => {
    textLines.push(
      '',
      `${idx + 1}. ${art.title}`,
      `   ${art.industry} | ${art.sourceName} | ${formatNewsletterDate(art.publishedAt)}`,
      `   Summary: ${art.summary}`,
      `   Why it matters: ${art.whyItMatters}`,
      `   Applications: ${art.realWorldApplications.slice(0, 2).join('; ')}`,
      `   Read more: ${art.url}`
    );
  });

  if (industryGroups.length > 0) {
    textLines.push('', 'INDUSTRY-WISE DISCOVERIES', '-'.repeat(24));
    for (const group of industryGroups) {
      textLines.push('', `[${group.industry}]`);
      for (const art of group.articles) {
        textLines.push(`- ${art.title} (${art.sourceName}) -> ${art.url}`);
      }
    }
  }

  textLines.push(
    '',
    '---',
    `Sent by ${senderLabel} (${senderEmail}).`,
    `To unsubscribe, visit ${unsubscribeUrl} or reply with UNSUBSCRIBE.`
  );

  return {
    subject,
    html,
    text: textLines.join('\n'),
    unsubscribeUrl,
    industryGroups,
  };
}
