import { useState } from 'react';
import { type User } from 'firebase/auth';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import {
  confirmPasswordResetCode,
  reloadCurrentUser,
  resendVerificationEmail,
  sendPasswordReset,
  signInWithEmail,
  signUpWithEmail,
} from '../services/auth.ts';

export type OtherEmailView = 'signin' | 'signup' | 'forgot' | 'reset' | 'verify';

interface OtherEmailAuthPanelProps {
  view: OtherEmailView;
  onChangeView: (view: OtherEmailView) => void;
  onBackToOptions: () => void;
  onAuthSuccess: (user: User) => void;
  onSignOutUnverified?: () => void;
  unverifiedEmail?: string | null;
  resetOobCode?: string | null;
  resetTargetEmail?: string | null;
  onClearActionCode?: () => void;
}

const PASSWORD_CHECKS = [
  { label: 'At least 8 characters', test: (p: string) => p.length >= 8 },
  { label: 'Uppercase letter', test: (p: string) => /[A-Z]/.test(p) },
  { label: 'Lowercase letter', test: (p: string) => /[a-z]/.test(p) },
  { label: 'Number', test: (p: string) => /[0-9]/.test(p) },
];

export function OtherEmailAuthPanel({
  view,
  onChangeView,
  onBackToOptions,
  onAuthSuccess,
  onSignOutUnverified,
  unverifiedEmail,
  resetOobCode,
  resetTargetEmail,
  onClearActionCode,
}: OtherEmailAuthPanelProps) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const clearFeedback = () => {
    setError(null);
    setSuccess(null);
  };

  const switchView = (next: OtherEmailView) => {
    clearFeedback();
    setPassword('');
    setConfirmPassword('');
    onChangeView(next);
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setBusy(true);
    try {
      const user = await signInWithEmail({ email, password, rememberMe });
      if (!user.emailVerified) {
        onChangeView('verify');
        setSuccess('Please verify your email address before continuing.');
        return;
      }
      onAuthSuccess(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!PASSWORD_CHECKS.every((c) => c.test(password))) {
      setError('Password must meet all requirements listed below.');
      return;
    }

    setBusy(true);
    try {
      await signUpWithEmail({
        fullName,
        email,
        password,
        confirmPassword,
      });
      setPassword('');
      setConfirmPassword('');
      setSuccess(
        'Account created! We sent a verification link to your email address. Verify your email, then click "I\'ve Verified — Continue".'
      );
      onChangeView('verify');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setSuccess(
        'If an account exists for that email address, a password reset link has been sent. Check your inbox and spam folder.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset link.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!resetOobCode) {
      setError('Reset token is missing or expired. Please request a new reset email.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!PASSWORD_CHECKS.every((c) => c.test(password))) {
      setError('Password must meet all requirements listed below.');
      return;
    }

    setBusy(true);
    try {
      await confirmPasswordResetCode({
        oobCode: resetOobCode,
        newPassword: password,
        confirmPassword,
      });
      onClearActionCode?.();
      setPassword('');
      setConfirmPassword('');
      setSuccess('Your password has been updated. Sign in with your new password.');
      onChangeView('signin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    clearFeedback();
    setBusy(true);
    try {
      const updated = await reloadCurrentUser();
      if (!updated) {
        setError('Session ended. Please sign in again.');
        onChangeView('signin');
        return;
      }
      if (updated.emailVerified) {
        onAuthSuccess(updated);
      } else {
        setError('Your email is not verified yet. Open the verification link sent to your inbox and try again.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check verification status.');
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    clearFeedback();
    setBusy(true);
    try {
      await resendVerificationEmail();
      setSuccess('A fresh verification link has been sent to your email address.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend verification email.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 space-y-5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            if (view === 'verify' && onSignOutUnverified) {
              onSignOutUnverified();
            } else {
              onBackToOptions();
            }
          }}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to sign-in options
        </button>

        {(view === 'signin' || view === 'signup') && (
          <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => switchView('signin')}
              className={`px-2.5 py-1 font-medium rounded-md transition-colors ${
                view === 'signin' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchView('signup')}
              className={`px-2.5 py-1 font-medium rounded-md transition-colors ${
                view === 'signup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Sign Up
            </button>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
          <span>{success}</span>
        </div>
      )}

      {view === 'signin' && (
        <form onSubmit={handleSignIn} className="space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Sign in with Email
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Use your registered email address and password.
            </p>
          </div>

          <div>
            <label htmlFor="auth-email-in" className="block text-xs font-medium text-slate-700 mb-1">
              Email address
            </label>
            <input
              id="auth-email-in"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="auth-pass-in" className="block text-xs font-medium text-slate-700">
                Password
              </label>
              <button
                type="button"
                onClick={() => switchView('forgot')}
                className="text-xs font-medium text-blue-700 hover:text-blue-800"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <input
                id="auth-pass-in"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full h-10 pl-3 pr-10 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            Remember me on this device
          </label>

          <button
            type="submit"
            disabled={busy}
            className="w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            Sign In
          </button>

          <p className="text-xs text-center text-slate-500">
            Don’t have an account?{' '}
            <button
              type="button"
              onClick={() => switchView('signup')}
              className="font-medium text-blue-700 hover:text-blue-800"
            >
              Create New Account
            </button>
          </p>
        </form>
      )}

      {view === 'signup' && (
        <form onSubmit={handleSignUp} className="space-y-3.5">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Create New Account
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              We’ll send a verification link to activate your account.
            </p>
          </div>

          <div>
            <label htmlFor="auth-fullname" className="block text-xs font-medium text-slate-700 mb-1">
              Full name
            </label>
            <input
              id="auth-fullname"
              type="text"
              required
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Alex Rivera"
              className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="auth-email-up" className="block text-xs font-medium text-slate-700 mb-1">
              Email address
            </label>
            <input
              id="auth-email-up"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div>
            <label htmlFor="auth-pass-up" className="block text-xs font-medium text-slate-700 mb-1">
              Password
            </label>
            <div className="relative">
              <input
                id="auth-pass-up"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
                className="w-full h-10 pl-3 pr-10 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1 text-[11px]">
              {PASSWORD_CHECKS.map((chk) => {
                const met = chk.test(password);
                return (
                  <span
                    key={chk.label}
                    className={met ? 'text-emerald-700 font-medium' : 'text-slate-400'}
                  >
                    {met ? '✓ ' : '· '}
                    {chk.label}
                  </span>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="auth-pass-confirm" className="block text-xs font-medium text-slate-700 mb-1">
              Confirm password
            </label>
            <input
              id="auth-pass-confirm"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            Create New Account
          </button>

          <p className="text-xs text-center text-slate-500">
            Already registered?{' '}
            <button
              type="button"
              onClick={() => switchView('signin')}
              className="font-medium text-blue-700 hover:text-blue-800"
            >
              Sign In
            </button>
          </p>
        </form>
      )}

      {view === 'forgot' && (
        <form onSubmit={handleForgot} className="space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Forgot Password
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter your registered email address and we’ll send a password reset link.
            </p>
          </div>

          <div>
            <label htmlFor="auth-email-forgot" className="block text-xs font-medium text-slate-700 mb-1">
              Email address
            </label>
            <input
              id="auth-email-forgot"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            Send Reset Link
          </button>

          <p className="text-xs text-center text-slate-500">
            Remembered your password?{' '}
            <button
              type="button"
              onClick={() => switchView('signin')}
              className="font-medium text-blue-700 hover:text-blue-800"
            >
              Back to Sign In
            </button>
          </p>
        </form>
      )}

      {view === 'reset' && (
        <form onSubmit={handleResetConfirm} className="space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Set a New Password
            </h2>
            {resetTargetEmail && (
              <p className="text-xs text-slate-500 mt-0.5">
                Resetting password for <strong className="text-slate-700">{resetTargetEmail}</strong>
              </p>
            )}
          </div>

          <div>
            <label htmlFor="auth-reset-new" className="block text-xs font-medium text-slate-700 mb-1">
              New password
            </label>
            <input
              id="auth-reset-new"
              type={showPassword ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
              className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <div className="mt-2 grid grid-cols-2 gap-1 text-[11px]">
              {PASSWORD_CHECKS.map((chk) => {
                const met = chk.test(password);
                return (
                  <span
                    key={chk.label}
                    className={met ? 'text-emerald-700 font-medium' : 'text-slate-400'}
                  >
                    {met ? '✓ ' : '· '}
                    {chk.label}
                  </span>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="auth-reset-confirm" className="block text-xs font-medium text-slate-700 mb-1">
              Confirm new password
            </label>
            <input
              id="auth-reset-confirm"
              type={showPassword ? 'text' : 'password'}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            Reset Password
          </button>
        </form>
      )}

      {view === 'verify' && (
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-blue-50 p-2 text-blue-700 shrink-0">
              <MailCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Verify Your Email
              </h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                We sent an activation link to{' '}
                <strong className="font-mono text-slate-900">
                  {unverifiedEmail || email || 'your email address'}
                </strong>
                . Open the link to verify and activate your account.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => void handleCheckVerified()}
              disabled={busy}
              className="w-full h-10 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              I’ve Verified — Continue
            </button>
            <button
              type="button"
              onClick={() => void handleResendVerification()}
              disabled={busy}
              className="w-full h-10 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors"
            >
              Resend Verification Email
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
