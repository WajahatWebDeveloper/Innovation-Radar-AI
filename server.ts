import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { runResearchPipeline, testSingleFeed } from './server/rssEngine.ts';
import {
  escapeHtml as escapeFormHtml,
  getRegisteredForm,
  getSubmissionsForForms,
  handleIncomingSubmission,
  isRateLimited,
  isValidFormId,
  registerForms,
  renderHostedFormHtml,
} from './server/formsStore.ts';
import {
  actionBuckets,
  checkRateLimit,
  clearRateLimit,
  getClientKey,
  issueCsrfToken,
  loginBuckets,
  recordRateLimitHit,
  validateEmailAddress,
  validateFullName,
  validateStrongPassword,
  verifyCsrfAndOrigin,
} from './server/authSecurity.ts';
import { DEFAULT_RSS_SOURCES, type RssSource, INDUSTRIES, type Industry } from './src/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const VALID_INDUSTRIES = new Set<string>(INDUSTRIES);

function sanitizeSourcesInput(rawSources: unknown): RssSource[] {
  if (!Array.isArray(rawSources)) {
    return DEFAULT_RSS_SOURCES;
  }
  const cleaned: RssSource[] = [];
  for (const item of rawSources.slice(0, 40)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const url = typeof obj.url === 'string' ? obj.url.trim() : '';
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 80) : '';
    if (!url || !name) continue;
    const defaultIndustry =
      typeof obj.defaultIndustry === 'string' && VALID_INDUSTRIES.has(obj.defaultIndustry)
        ? (obj.defaultIndustry as Industry)
        : 'Emerging Technologies';
    cleaned.push({
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim().slice(0, 64)
          : `custom-${cleaned.length}`,
      name,
      url,
      defaultIndustry,
      category: typeof obj.category === 'string' ? obj.category.trim().slice(0, 40) : 'Research',
      active: Boolean(obj.active),
    });
  }
  return cleaned;
}

function escapeHtmlBasic(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '512kb' }));
  app.use(express.urlencoded({ extended: true, limit: '256kb' }));

  // Minimal security headers compatible with AI Studio iframe preview
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'innovation-radar-ai' });
  });

  // Issue CSRF protection token cookie (HttpOnly) + matching header value
  app.get('/api/auth/csrf', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const csrfToken = issueCsrfToken(req, res);
    res.json({ ok: true, csrfToken });
  });

  // Validate sign-up input and enforce signup rate limit (CSRF-protected)
  app.post('/api/auth/validate-signup', (req: Request, res: Response) => {
    const csrf = verifyCsrfAndOrigin(req);
    if (!csrf.ok) {
      res.status(403).json({ ok: false, error: csrf.error });
      return;
    }

    const ipKey = getClientKey(req);
    const limit = checkRateLimit(actionBuckets, `signup:${ipKey}`, 10, 15 * 60_000);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({
        ok: false,
        error: `Too many sign-up attempts. Please wait ${limit.retryAfterSec} seconds and try again.`,
      });
      return;
    }

    const nameRes = validateFullName(req.body?.fullName);
    if (!nameRes.ok) {
      res.status(400).json({ ok: false, error: nameRes.error });
      return;
    }
    const emailRes = validateEmailAddress(req.body?.email);
    if (!emailRes.ok) {
      res.status(400).json({ ok: false, error: emailRes.error });
      return;
    }
    const passRes = validateStrongPassword(req.body?.password);
    if (!passRes.ok) {
      res.status(400).json({ ok: false, error: passRes.error });
      return;
    }
    if (req.body?.password !== req.body?.confirmPassword) {
      res.status(400).json({ ok: false, error: 'Passwords do not match.' });
      return;
    }

    recordRateLimitHit(actionBuckets, `signup:${ipKey}`);
    res.json({ ok: true, fullName: nameRes.fullName, email: emailRes.email });
  });

  // Check login rate limit before authenticating (CSRF-protected)
  app.post('/api/auth/login-check', (req: Request, res: Response) => {
    const csrf = verifyCsrfAndOrigin(req);
    if (!csrf.ok) {
      res.status(403).json({ ok: false, error: csrf.error });
      return;
    }

    const emailRes = validateEmailAddress(req.body?.email);
    if (!emailRes.ok) {
      res.status(400).json({ ok: false, error: emailRes.error });
      return;
    }
    if (typeof req.body?.password !== 'string' || req.body.password.length === 0) {
      res.status(400).json({ ok: false, error: 'Please enter your password.' });
      return;
    }

    const key = getClientKey(req, emailRes.email);
    const limit = checkRateLimit(loginBuckets, `login:${key}`, 6, 15 * 60_000);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({
        ok: false,
        error: `Too many failed sign-in attempts. Please wait ${Math.ceil(limit.retryAfterSec / 60)} minute(s) before trying again.`,
      });
      return;
    }
    res.json({ ok: true, email: emailRes.email, remainingAttempts: limit.remaining });
  });

  // Record failed/successful login attempts for sliding-window rate limiting
  app.post('/api/auth/login-outcome', (req: Request, res: Response) => {
    const csrf = verifyCsrfAndOrigin(req);
    if (!csrf.ok) {
      res.status(403).json({ ok: false, error: csrf.error });
      return;
    }
    const emailRes = validateEmailAddress(req.body?.email);
    if (!emailRes.ok) {
      res.status(400).json({ ok: false, error: emailRes.error });
      return;
    }
    const key = `login:${getClientKey(req, emailRes.email)}`;
    if (req.body?.success === true) {
      clearRateLimit(loginBuckets, key);
    } else {
      recordRateLimitHit(loginBuckets, key);
    }
    res.json({ ok: true });
  });

  // Validate forgot-password / email-change / resend actions and apply rate limit
  app.post('/api/auth/action-check', (req: Request, res: Response) => {
    const csrf = verifyCsrfAndOrigin(req);
    if (!csrf.ok) {
      res.status(403).json({ ok: false, error: csrf.error });
      return;
    }
    const action = String(req.body?.action || '').trim();
    if (!['reset', 'verify_resend', 'email_change', 'password_change'].includes(action)) {
      res.status(400).json({ ok: false, error: 'Invalid auth action.' });
      return;
    }
    if (action === 'password_change') {
      const passRes = validateStrongPassword(req.body?.newPassword);
      if (!passRes.ok) {
        res.status(400).json({ ok: false, error: passRes.error });
        return;
      }
      if (req.body?.newPassword !== req.body?.confirmPassword) {
        res.status(400).json({ ok: false, error: 'New passwords do not match.' });
        return;
      }
    } else if (action !== 'verify_resend') {
      const emailRes = validateEmailAddress(req.body?.email);
      if (!emailRes.ok) {
        res.status(400).json({ ok: false, error: emailRes.error });
        return;
      }
    }

    const key = `${action}:${getClientKey(req, typeof req.body?.email === 'string' ? req.body.email : '')}`;
    const limit = checkRateLimit(actionBuckets, key, 5, 10 * 60_000);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({
        ok: false,
        error: `Too many requests. Please wait ${limit.retryAfterSec} seconds and try again.`,
      });
      return;
    }
    recordRateLimitHit(actionBuckets, key);
    res.json({ ok: true });
  });

  // Register client-managed signup forms in server memory so hosted/embedded website forms work immediately
  app.post('/api/forms/register', (req: Request, res: Response) => {
    const result = registerForms(req.body?.forms);
    res.json({ ok: true, registered: result.registered });
  });

  // Public cross-origin form submission endpoint (scoped CORS strictly to this route)
  app.options('/api/forms/submit', (_req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
    res.status(204).end();
  });

  app.post('/api/forms/submit', (req: Request, res: Response) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');

    const ipKey = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(ipKey)) {
      res.status(429).json({ ok: false, error: 'Too many submissions. Please wait a minute and try again.' });
      return;
    }

    const result = handleIncomingSubmission({
      body: (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>,
      sourceUrlHeader: req.get('referer') || req.get('origin'),
    });

    const acceptsJson =
      req.is('application/json') ||
      (req.get('accept') || '').includes('application/json');

    if (acceptsJson) {
      res.status(result.status).json({
        ok: result.ok,
        error: result.error,
        message: result.successMessage,
        redirectUrl: result.redirectUrl,
        submissionId: result.submission?.id,
      });
      return;
    }

    // Native HTML <form method="POST"> response
    if (!result.ok) {
      res.status(result.status).setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(`<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Submission Error</title><style>body{font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;padding:48px 16px}.card{max-width:460px;margin:0 auto;background:#fff;border:1px solid #fecaca;border-radius:12px;padding:28px}h1{font-size:18px;margin:0 0 8px;color:#991b1b}p{font-size:14px;color:#475569;margin:0}</style></head><body><div class="card"><h1>Could not subscribe</h1><p>${escapeFormHtml(result.error || 'Please check your input and try again.')}</p></div></body></html>`);
      return;
    }

    if (result.redirectUrl) {
      res.redirect(303, result.redirectUrl);
      return;
    }

    res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Subscribed</title><style>body{font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;padding:48px 16px}.card{max-width:460px;margin:0 auto;background:#fff;border:1px solid #bbf7d0;border-radius:12px;padding:28px}h1{font-size:18px;margin:0 0 8px;color:#166534}p{font-size:14px;color:#334155;margin:0;line-height:1.5}</style></head><body><div class="card"><h1>Subscription confirmed</h1><p>${escapeFormHtml(result.successMessage || 'Thank you for subscribing!')}</p></div></body></html>`);
  });

  // Poll incoming submissions strictly for forms verified by matching id + token
  app.post('/api/forms/submissions', (req: Request, res: Response) => {
    const rawForms = Array.isArray(req.body?.forms) ? req.body.forms : [];
    const pairs = rawForms
      .filter((p: unknown): p is { id: string; token: string } =>
        Boolean(p && typeof p === 'object' && typeof (p as { id?: unknown }).id === 'string' && typeof (p as { token?: unknown }).token === 'string')
      )
      .map((p: { id: string; token: string }) => ({ id: p.id.trim(), token: p.token.trim() }));
    const items = getSubmissionsForForms(pairs);
    res.json({ ok: true, submissions: items });
  });

  // Hosted responsive signup form page for direct sharing or iframe embedding
  app.get('/f/:formId', (req: Request, res: Response) => {
    const formId = String(req.params.formId || '').trim();
    if (!isValidFormId(formId)) {
      res.status(404).send('Form not found.');
      return;
    }
    const form = getRegisteredForm(formId);
    if (!form) {
      res.status(404).setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(`<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Form Not Ready</title><style>body{font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;padding:48px 16px}.card{max-width:460px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:28px}h1{font-size:18px;margin:0 0 8px}p{font-size:14px;color:#475569;margin:0;line-height:1.5}</style></head><body><div class="card"><h1>Form not active</h1><p>This signup form has not been registered in the current server session yet. Open the Innovation Radar AI dashboard Forms tab to activate it.</p></div></body></html>`);
      return;
    }
    if (!form.active) {
      res.status(403).setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(`<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Form Paused</title><style>body{font-family:system-ui,sans-serif;background:#f8fafc;color:#0f172a;padding:48px 16px}.card{max-width:460px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:28px}h1{font-size:18px;margin:0 0 8px}p{font-size:14px;color:#475569;margin:0}</style></head><body><div class="card"><h1>${escapeFormHtml(form.headline)}</h1><p>This signup form is temporarily paused.</p></div></body></html>`);
      return;
    }
    const proto = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
    const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
    const origin = process.env.APP_URL?.trim() || `${proto}://${host}`;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(renderHostedFormHtml(form, origin));
  });

  app.post('/api/fetch-feeds', async (req: Request, res: Response) => {
    try {
      const sources = sanitizeSourcesInput(req.body?.sources);
      const activeCount = sources.filter((s) => s.active).length;
      if (activeCount === 0) {
        res.status(400).json({ error: 'No active RSS sources selected. Enable at least one source in Settings.' });
        return;
      }
      const result = await runResearchPipeline(sources);
      res.json(result);
    } catch (err) {
      console.error('Error in /api/fetch-feeds:', err);
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unexpected error while fetching innovation feeds.',
      });
    }
  });

  app.post('/api/validate-feed', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl) {
      res.status(400).json({ ok: false, error: 'Please provide an RSS or Atom feed URL.' });
      return;
    }
    const check = await testSingleFeed(rawUrl);
    if (!check.ok) {
      res.status(400).json(check);
      return;
    }
    res.json(check);
  });

  // Safe, simple unsubscribe landing page linked from newsletter footer
  app.get('/api/unsubscribe', (req: Request, res: Response) => {
    const rawEmail = typeof req.query.email === 'string' ? req.query.email.trim().slice(0, 160) : '';
    const sender = typeof req.query.sender === 'string' ? req.query.sender.trim().slice(0, 160) : '';
    const safeEmail = escapeHtmlBasic(rawEmail || 'your email address');
    const safeSender = escapeHtmlBasic(sender);
    const mailtoHref =
      sender && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sender)
        ? `mailto:${encodeURIComponent(sender)}?subject=${encodeURIComponent('Unsubscribe from Innovation Radar AI')}&body=${encodeURIComponent(`Please remove ${rawEmail || 'my email address'} from the Innovation Radar AI newsletter list.`)}`
        : '';

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Unsubscribe – Innovation Radar AI</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 48px 20px; }
    .card { max-width: 480px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 32px; }
    h1 { font-size: 20px; margin: 0 0 12px; }
    p { font-size: 14px; line-height: 1.6; color: #475569; margin: 0 0 20px; }
    .btn { display: inline-block; background: #1d4ed8; color: #fff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 10px 18px; border-radius: 8px; }
    .note { font-size: 12px; color: #64748b; margin-top: 20px; padding-top: 16px; border-top: 1px solid #e2e8f0; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Unsubscribe from Innovation Radar AI</h1>
    <p>To remove <strong>${safeEmail}</strong> from future editions of this newsletter, send a one-click removal request to the newsletter sender.</p>
    ${mailtoHref ? `<a class="btn" href="${mailtoHref}">Request Removal via Email</a>` : `<p>Please reply directly to the newsletter email with the subject <strong>UNSUBSCRIBE</strong>.</p>`}
    <div class="note">
      ${safeSender ? `Sender contact: ${safeSender}<br/>` : ''}
      Innovation Radar AI stores subscriber lists locally without a central cloud database, so replying or emailing the sender ensures immediate manual removal.
    </div>
  </div>
</body>
</html>`);
  });

  // Always return valid JSON for unknown /api/* routes instead of HTML fallback pages
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ ok: false, error: 'API endpoint not found.' });
  });

  // Always return valid JSON for API middleware/parse errors
  app.use((err: unknown, req: Request, res: Response, next: express.NextFunction) => {
    if (req.path.startsWith('/api/')) {
      const msg = err instanceof Error ? err.message : 'Unexpected server error.';
      res.status(400).json({ ok: false, error: msg });
      return;
    }
    next(err);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Innovation Radar AI server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
