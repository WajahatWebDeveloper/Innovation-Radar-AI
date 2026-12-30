import { useState } from 'react';
import { type User } from 'firebase/auth';
import {
  ShieldCheck,
  Mail,
  KeyRound,
  LogOut,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Link2,
} from 'lucide-react';
import {
  isGoogleLinked,
  isPasswordLinked,
  linkGoogleToCurrentAccount,
  refreshGoogleAccessToken,
  requestEmailChange,
  updateAccountFullName,
  updateAccountPassword,
} from '../services/auth.ts';

interface AccountTabProps {
  user: User | null;
  accessToken: string | null;
  isDemo: boolean;
  onUserUpdated: (user: User, token?: string | null) => void;
  onRequestGoogleSignIn: () => void;
  onLogout: () => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'error') => void;
}

export function AccountTab({
  user,
  accessToken,
  isDemo,
  onUserUpdated,
  onRequestGoogleSignIn,
  onLogout,
  onNotify,
}: AccountTabProps) {
  const hasGoogle = isGoogleLinked(user);
  const hasPassword = isPasswordLinked(user);

  const [fullName, setFullName] = useState(user?.displayName || '');
  const [nameBusy, setNameBusy] = useState(false);

  const [newEmail, setNewEmail] = useState('');
  const [emailCurrentPassword, setEmailCurrentPassword] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passBusy, setPassBusy] = useState(false);
  const [passStatus, setPassStatus] = useState<{ tone: 'success' | 'error'; msg: string } | null>(null);

  const [linkBusy, setLinkBusy] = useState(false);

  const handleUpdateName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      onNotify('Sign in with a real account to update your profile name.', 'info');
      return;
    }
    setNameBusy(true);
    try {
      const updated = await updateAccountFullName(fullName);
      onUserUpdated(updated);
      onNotify('Full name updated.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update name.', 'error');
    } finally {
      setNameBusy(false);
    }
  };

  const handleEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailStatus(null);
    setEmailBusy(true);
    try {
      await requestEmailChange({
        currentPassword: emailCurrentPassword,
        newEmail,
      });
      setEmailCurrentPassword('');
      setNewEmail('');
      setEmailStatus({
        tone: 'success',
        msg: 'Verification link sent to your new email address. Your login email will update after you click that link.',
      });
      onNotify('Verification email sent to confirm your new address.', 'success');
    } catch (err) {
      setEmailStatus({
        tone: 'error',
        msg: err instanceof Error ? err.message : 'Unable to request email change.',
      });
    } finally {
      setEmailBusy(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassStatus(null);
    if (newPassword !== confirmPassword) {
      setPassStatus({ tone: 'error', msg: 'New passwords do not match.' });
      return;
    }
    setPassBusy(true);
    try {
      await updateAccountPassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPassStatus({ tone: 'success', msg: 'Your password has been updated securely.' });
      onNotify('Password updated.', 'success');
    } catch (err) {
      setPassStatus({
        tone: 'error',
        msg: err instanceof Error ? err.message : 'Unable to update password.',
      });
    } finally {
      setPassBusy(false);
    }
  };

  const handleConnectGoogle = async () => {
    setLinkBusy(true);
    try {
      const res = hasGoogle
        ? await refreshGoogleAccessToken()
        : await linkGoogleToCurrentAccount();
      onUserUpdated(res.user, res.accessToken);
      onNotify('Google Workspace connected for Gmail sending and Google Sheets sync.', 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not connect Google account.', 'error');
    } finally {
      setLinkBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Account Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold text-slate-900">
            {isDemo ? 'Demo Account' : user?.displayName || 'Your Account'}
          </h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span className="font-mono text-slate-700">
              {isDemo ? 'demo@innovationradar.local' : user?.email}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {isDemo
                ? 'Demo preview session'
                : user?.emailVerified
                  ? 'Email verified'
                  : 'Verification pending'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {isDemo
                ? 'Read-only sandbox'
                : [hasGoogle ? 'Google' : null, hasPassword ? 'Email & Password' : null]
                    .filter(Boolean)
                    .join(' + ') || 'Authenticated'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {isDemo && (
            <button
              type="button"
              onClick={onRequestGoogleSignIn}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 whitespace-nowrap"
            >
              Sign in with Google
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            {isDemo ? 'Exit Demo' : 'Secure Sign Out'}
          </button>
        </div>
      </section>

      {/* Google Workspace connection status (for Email/Password accounts or expired tokens) */}
      {!isDemo && (!hasGoogle || !accessToken) && (
        <section className="rounded-xl border border-blue-200 bg-blue-50/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Link2 className="w-5 h-5 text-blue-700 mt-0.5 shrink-0" />
            <div>
              <div className="text-sm font-semibold text-slate-900">
                {hasGoogle
                  ? 'Reconnect Google for Gmail & Sheets'
                  : 'Link Google to enable Gmail sending & Google Sheets sync'}
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                {hasGoogle
                  ? 'Your Google Workspace session token is not currently active in memory. Reconnect to send newsletters or sync sheets.'
                  : 'You are signed in with your email and password. Link a Google account anytime to send newsletters via Gmail and sync Google Sheets.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleConnectGoogle()}
            disabled={linkBusy}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {linkBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {hasGoogle ? 'Reconnect Google' : 'Connect Google'}
          </button>
        </section>
      )}

      {/* Profile Name + Security */}
      {!isDemo && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Update Full Name */}
          <form
            onSubmit={handleUpdateName}
            className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-700" />
              <h3 className="font-display text-base font-semibold text-slate-900">
                Profile Name
              </h3>
            </div>
            <div>
              <label htmlFor="acct-name" className="block text-xs font-medium text-slate-700 mb-1">
                Full name
              </label>
              <input
                id="acct-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <button
              type="submit"
              disabled={nameBusy}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60"
            >
              {nameBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Name
            </button>
          </form>

          {/* Provider info when signed in strictly with Google */}
          {!hasPassword ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-2">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-blue-700" />
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Email &amp; Password Management
                </h3>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                This account signs in through Google. Your email address, password, and two-step verification are managed directly inside your Google Account security settings.
              </p>
            </div>
          ) : (
            <form
              onSubmit={handleEmailChange}
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-blue-700" />
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Change Email Address
                </h3>
              </div>
              <p className="text-xs text-slate-500">
                A verification link will be sent to your new email before the change takes effect.
              </p>
              {emailStatus && (
                <div
                  className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                    emailStatus.tone === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-red-200 bg-red-50 text-red-800'
                  }`}
                >
                  {emailStatus.tone === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
                  )}
                  <span>{emailStatus.msg}</span>
                </div>
              )}
              <div>
                <label htmlFor="acct-new-email" className="block text-xs font-medium text-slate-700 mb-1">
                  New email address
                </label>
                <input
                  id="acct-new-email"
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="new@example.com"
                  className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label htmlFor="acct-email-pw" className="block text-xs font-medium text-slate-700 mb-1">
                  Current password (for verification)
                </label>
                <input
                  id="acct-email-pw"
                  type="password"
                  required
                  value={emailCurrentPassword}
                  onChange={(e) => setEmailCurrentPassword(e.target.value)}
                  className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <button
                type="submit"
                disabled={emailBusy}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60"
              >
                {emailBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Send Verification to New Email
              </button>
            </form>
          )}

          {hasPassword && (
            <form
              onSubmit={handlePasswordChange}
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 lg:col-span-2"
            >
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-700" />
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Update Password
                </h3>
              </div>

              {passStatus && (
                <div
                  className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${
                    passStatus.tone === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-red-200 bg-red-50 text-red-800'
                  }`}
                >
                  {passStatus.tone === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
                  )}
                  <span>{passStatus.msg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="pw-current" className="block text-xs font-medium text-slate-700 mb-1">
                    Current password
                  </label>
                  <input
                    id="pw-current"
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="pw-new" className="block text-xs font-medium text-slate-700 mb-1">
                    New password
                  </label>
                  <input
                    id="pw-new"
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="8+ chars, A-Z, a-z, 0-9"
                    className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label htmlFor="pw-confirm" className="block text-xs font-medium text-slate-700 mb-1">
                    Confirm new password
                  </label>
                  <input
                    id="pw-confirm"
                    type="password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={passBusy}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60"
              >
                {passBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Update Password
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
