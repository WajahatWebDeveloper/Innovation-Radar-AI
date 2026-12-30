import crypto from 'node:crypto';
import {
  INDUSTRIES,
  type FormSubmission,
  type SignupFormConfig,
} from '../src/types.ts';

const EMAIL_REGEX = /^[^\s@<>(),;:"'[\]\\]+@[^\s@<>(),;:"'[\]\\]+\.[a-zA-Z]{2,}$/;
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{3,64}$/;
const SAFE_HEX_REGEX = /^#[0-9a-fA-F]{6}$/;
const MAX_SUBMISSIONS = 500;
const MAX_FORMS = 50;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 25;

// Ephemeral in-memory registry (zero database)
const registeredForms = new Map<string, SignupFormConfig>();
const submissions: FormSubmission[] = [];
const ipHits = new Map<string, number[]>();

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeRedirectUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export function isValidFormId(id: string): boolean {
  return SAFE_ID_REGEX.test(id);
}

export function isRateLimited(ipKey: string): boolean {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;
  const hits = (ipHits.get(ipKey) || []).filter((t) => t > windowStart);
  if (hits.length >= RATE_LIMIT_MAX_REQUESTS) {
    ipHits.set(ipKey, hits);
    return true;
  }
  hits.push(now);
  ipHits.set(ipKey, hits);
  return false;
}

export function registerForms(rawForms: unknown): { registered: number } {
  if (!Array.isArray(rawForms)) {
    return { registered: 0 };
  }
  let count = 0;
  for (const item of rawForms.slice(0, MAX_FORMS)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const token = typeof obj.token === 'string' ? obj.token.trim() : '';
    if (!isValidFormId(id) || token.length < 8 || token.length > 128) continue;

    const accent =
      typeof obj.accentColor === 'string' && SAFE_HEX_REGEX.test(obj.accentColor.trim())
        ? obj.accentColor.trim()
        : '#1d4ed8';

    const config: SignupFormConfig = {
      id,
      token,
      name: String(obj.name || 'Newsletter Signup').trim().slice(0, 80),
      headline: String(obj.headline || 'Subscribe to Innovation Radar AI').trim().slice(0, 120),
      description: String(obj.description || 'Get the latest global innovations delivered directly to your inbox.').trim().slice(0, 320),
      buttonLabel: String(obj.buttonLabel || 'Subscribe').trim().slice(0, 40),
      accentColor: accent,
      successMessage: String(obj.successMessage || 'Thank you for subscribing! You will receive future Innovation Radar AI briefings.').trim().slice(0, 260),
      redirectUrl: sanitizeRedirectUrl(typeof obj.redirectUrl === 'string' ? obj.redirectUrl : undefined),
      showNameField: Boolean(obj.showNameField),
      requireName: Boolean(obj.requireName),
      showOrganizationField: Boolean(obj.showOrganizationField),
      showIndustryInterests: Boolean(obj.showIndustryInterests),
      consentLabel: String(obj.consentLabel || 'I agree to receive innovation research newsletter emails and can unsubscribe anytime.').trim().slice(0, 240),
      requireConsent: obj.requireConsent !== false,
      active: obj.active !== false,
      createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : new Date().toISOString(),
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    };

    registeredForms.set(id, config);
    count++;
  }
  return { registered: count };
}

export function getRegisteredForm(formId: string): SignupFormConfig | undefined {
  return registeredForms.get(formId);
}

export function handleIncomingSubmission(params: {
  body: Record<string, unknown>;
  sourceUrlHeader?: string;
}): { ok: boolean; status: number; error?: string; submission?: FormSubmission; redirectUrl?: string; successMessage?: string } {
  const { body, sourceUrlHeader } = params;

  // Honeypot anti-spam trap (silently accept bots without polluting subscriber queue)
  if (typeof body._hp === 'string' && body._hp.trim().length > 0) {
    return {
      ok: true,
      status: 200,
      successMessage: 'Thank you for subscribing.',
    };
  }

  const formId = typeof body.formId === 'string' ? body.formId.trim() : '';
  const providedToken =
    typeof body.token === 'string'
      ? body.token.trim()
      : typeof body._token === 'string'
        ? body._token.trim()
        : '';

  if (!isValidFormId(formId)) {
    return { ok: false, status: 400, error: 'Missing or invalid form ID.' };
  }

  const form = registeredForms.get(formId);
  if (!form) {
    return {
      ok: false,
      status: 404,
      error: 'Form not found or not yet synced. Open Innovation Radar AI Forms tab once to register this form.',
    };
  }
  if (!form.active) {
    return { ok: false, status: 403, error: 'This signup form is currently paused.' };
  }
  if (!providedToken || providedToken !== form.token) {
    return { ok: false, status: 403, error: 'Invalid form submission token.' };
  }

  const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!rawEmail || rawEmail.length > 254 || !EMAIL_REGEX.test(rawEmail)) {
    return { ok: false, status: 400, error: 'Please provide a valid email address.' };
  }

  const rawName = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
  if (form.showNameField && form.requireName && !rawName) {
    return { ok: false, status: 400, error: 'Please enter your name.' };
  }

  const rawConsent = body.consent;
  const consented =
    rawConsent === true ||
    rawConsent === 'true' ||
    rawConsent === 'on' ||
    rawConsent === '1' ||
    rawConsent === 'yes';
  if (form.requireConsent && !consented) {
    return { ok: false, status: 400, error: 'Please confirm your consent to receive newsletter emails.' };
  }

  const rawOrg = typeof body.organization === 'string' ? body.organization.trim().slice(0, 120) : '';
  let interests: string[] = [];
  if (Array.isArray(body.interests)) {
    interests = body.interests
      .map((i) => String(i || '').trim())
      .filter((i) => i.length > 0 && i.length <= 60)
      .slice(0, 10);
  } else if (typeof body.interests === 'string' && body.interests.trim()) {
    interests = body.interests
      .split(',')
      .map((i) => i.trim())
      .filter((i) => i.length > 0 && i.length <= 60)
      .slice(0, 10);
  }

  const safeSource = sanitizeRedirectUrl(
    typeof body.sourceUrl === 'string' ? body.sourceUrl : sourceUrlHeader
  );

  const entry: FormSubmission = {
    id: `fsub-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    formId: form.id,
    formName: form.name,
    email: rawEmail,
    name: rawName || undefined,
    organization: rawOrg || undefined,
    interests: interests.length > 0 ? interests : undefined,
    sourceUrl: safeSource,
    submittedAt: new Date().toISOString(),
    status: 'new',
  };

  submissions.unshift(entry);
  if (submissions.length > MAX_SUBMISSIONS) {
    submissions.length = MAX_SUBMISSIONS;
  }

  return {
    ok: true,
    status: 201,
    submission: entry,
    redirectUrl: form.redirectUrl,
    successMessage: form.successMessage,
  };
}

export function getSubmissionsForForms(formPairs: Array<{ id: string; token: string }>): FormSubmission[] {
  const allowed = new Map<string, string>();
  for (const pair of formPairs.slice(0, MAX_FORMS)) {
    if (isValidFormId(pair.id) && pair.token && pair.token.length >= 8) {
      const form = registeredForms.get(pair.id);
      if (form && form.token === pair.token) {
        allowed.set(pair.id, pair.token);
      }
    }
  }
  return submissions.filter((s) => allowed.has(s.formId));
}

export function renderHostedFormHtml(form: SignupFormConfig, origin: string): string {
  const actionUrl = `${origin.replace(/\/+$/, '')}/api/forms/submit`;
  const accent = SAFE_HEX_REGEX.test(form.accentColor) ? form.accentColor : '#1d4ed8';

  const interestOptions = form.showIndustryInterests
    ? `<div class="field">
        <label>Industries of interest (optional)</label>
        <div class="chips">
          ${INDUSTRIES.slice(0, 12)
            .map(
              (ind) => `<label class="chip"><input type="checkbox" name="interests" value="${escapeHtml(ind)}" /> <span>${escapeHtml(ind)}</span></label>`
            )
            .join('')}
        </div>
      </div>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${escapeHtml(form.headline)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f8fafc; color: #0f172a; padding: 28px 16px; }
    .card { max-width: 480px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 28px; }
    h1 { font-size: 22px; margin: 0 0 8px; line-height: 1.25; }
    .desc { font-size: 14px; line-height: 1.55; color: #475569; margin: 0 0 22px; }
    .field { margin-bottom: 16px; }
    label { display: block; font-size: 12px; font-weight: 600; color: #334155; margin-bottom: 6px; }
    input[type="text"], input[type="email"] { width: 100%; height: 42px; padding: 0 12px; font-size: 14px; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; color: #0f172a; }
    input[type="text"]:focus, input[type="email"]:focus { outline: 2px solid ${accent}; border-color: ${accent}; }
    .chips { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
    .chip { display: flex; align-items: center; gap: 6px; font-weight: 400; font-size: 12px; color: #334155; margin: 0; cursor: pointer; }
    .consent { display: flex; align-items: flex-start; gap: 8px; font-size: 12px; line-height: 1.45; color: #475569; margin-bottom: 18px; cursor: pointer; font-weight: 400; }
    .consent input { margin-top: 2px; flex-shrink: 0; }
    button { width: 100%; height: 44px; border: 0; border-radius: 8px; background: ${accent}; color: #fff; font-size: 14px; font-weight: 600; cursor: pointer; }
    button:hover { opacity: 0.92; }
    .hp { position: absolute; left: -9999px; width: 1px; height: 1px; overflow: hidden; }
    .foot { margin-top: 16px; font-size: 11px; color: #64748b; text-align: center; }
    .err { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; padding: 10px 12px; border-radius: 8px; font-size: 13px; margin-bottom: 14px; display: none; }
    .ok { background: #f0fdf4; border: 1px solid #bbf7d0; color: #166534; padding: 18px; border-radius: 8px; font-size: 14px; line-height: 1.5; text-align: center; display: none; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${escapeHtml(form.headline)}</h1>
    <p class="desc">${escapeHtml(form.description)}</p>
    <div id="err" class="err"></div>
    <div id="ok" class="ok">${escapeHtml(form.successMessage)}</div>
    <form id="subForm" action="${escapeHtml(actionUrl)}" method="POST">
      <input type="hidden" name="formId" value="${escapeHtml(form.id)}" />
      <input type="hidden" name="token" value="${escapeHtml(form.token)}" />
      <div class="hp" aria-hidden="true">
        <label>Leave empty</label>
        <input type="text" name="_hp" tabindex="-1" autocomplete="off" />
      </div>
      <div class="field">
        <label for="email">Email address *</label>
        <input id="email" name="email" type="email" required placeholder="you@example.com" />
      </div>
      ${
        form.showNameField
          ? `<div class="field">
              <label for="name">Full name${form.requireName ? ' *' : ' (optional)'}</label>
              <input id="name" name="name" type="text" ${form.requireName ? 'required' : ''} placeholder="Alex Rivera" />
            </div>`
          : ''
      }
      ${
        form.showOrganizationField
          ? `<div class="field">
              <label for="organization">Organization / role (optional)</label>
              <input id="organization" name="organization" type="text" placeholder="Engineering team" />
            </div>`
          : ''
      }
      ${interestOptions}
      ${
        form.requireConsent
          ? `<label class="consent">
              <input type="checkbox" name="consent" value="true" required />
              <span>${escapeHtml(form.consentLabel)}</span>
            </label>`
          : `<input type="hidden" name="consent" value="true" />`
      }
      <button type="submit">${escapeHtml(form.buttonLabel)}</button>
    </form>
    <div class="foot">Powered by Innovation Radar AI</div>
  </div>
  <script>
    (function () {
      var form = document.getElementById('subForm');
      var err = document.getElementById('err');
      var ok = document.getElementById('ok');
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        err.style.display = 'none';
        var fd = new FormData(form);
        var payload = {
          formId: fd.get('formId'),
          token: fd.get('token'),
          _hp: fd.get('_hp') || '',
          email: fd.get('email'),
          name: fd.get('name') || '',
          organization: fd.get('organization') || '',
          consent: fd.get('consent') === 'true' || fd.get('consent') === 'on',
          interests: fd.getAll('interests'),
          sourceUrl: document.referrer || window.location.href
        };
        fetch(${JSON.stringify(actionUrl)}, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify(payload)
        })
          .then(function (r) { return r.json().then(function (d) { return { status: r.status, data: d }; }); })
          .then(function (res) {
            if (!res.data.ok) {
              err.textContent = res.data.error || 'Could not submit form.';
              err.style.display = 'block';
              return;
            }
            if (res.data.redirectUrl) {
              window.location.href = res.data.redirectUrl;
              return;
            }
            form.style.display = 'none';
            ok.textContent = res.data.message || ok.textContent;
            ok.style.display = 'block';
          })
          .catch(function () {
            err.textContent = 'Network error. Please try again.';
            err.style.display = 'block';
          });
      });
    })();
  </script>
</body>
</html>`;
}
