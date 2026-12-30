import { useState } from 'react';
import { type User } from 'firebase/auth';
import { Radar, Rss, Mail, ShieldCheck, Loader2, ArrowRight, UserPlus, LogIn } from 'lucide-react';
import { OtherEmailAuthPanel, type OtherEmailView } from './OtherEmailAuthPanel.tsx';

interface GoogleSignInScreenProps {
  onSignIn: () => void;
  onEnterDemo: () => void;
  onEmailAuthSuccess: (user: User) => void;
  onSignOutUnverified?: () => void;
  isSigningIn: boolean;
  notice: string | null;
  initialEmailView?: OtherEmailView | null;
  unverifiedEmail?: string | null;
  resetOobCode?: string | null;
  resetTargetEmail?: string | null;
  onClearActionCode?: () => void;
}

export function GoogleSignInScreen({
  onSignIn,
  onEnterDemo,
  onEmailAuthSuccess,
  onSignOutUnverified,
  isSigningIn,
  notice,
  initialEmailView = null,
  unverifiedEmail,
  resetOobCode,
  resetTargetEmail,
  onClearActionCode,
}: GoogleSignInScreenProps) {
  const [emailView, setEmailView] = useState<OtherEmailView | null>(initialEmailView);

  const activeEmailView = initialEmailView === 'verify' || initialEmailView === 'reset'
    ? emailView || initialEmailView
    : emailView;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Minimal single-line header */}
      <header className="w-full max-w-6xl mx-auto px-6 py-6 flex items-center justify-between gap-8">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <Radar className="w-5 h-5 text-blue-700" strokeWidth={2} />
          <span className="font-display font-semibold text-lg tracking-tight text-slate-900">
            Innovation Radar AI
          </span>
        </div>
        <div className="text-sm text-slate-500 whitespace-nowrap shrink-0 hidden sm:block">
          Free RSS research &amp; Gmail newsletter delivery
        </div>
      </header>

      {/* Main split hero */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-8 lg:py-14 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left column: Sign-in options OR Other Email Account form */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            {activeEmailView ? (
              <OtherEmailAuthPanel
                view={activeEmailView}
                onChangeView={(next) => setEmailView(next)}
                onBackToOptions={() => {
                  onClearActionCode?.();
                  setEmailView(null);
                }}
                onAuthSuccess={onEmailAuthSuccess}
                onSignOutUnverified={() => {
                  onSignOutUnverified?.();
                  setEmailView(null);
                }}
                unverifiedEmail={unverifiedEmail}
                resetOobCode={resetOobCode}
                resetTargetEmail={resetTargetEmail}
                onClearActionCode={onClearActionCode}
              />
            ) : (
              <>
                <h1 className="font-display text-4xl sm:text-[2.75rem] font-semibold tracking-tight leading-[1.1] text-slate-900 [text-wrap:balance]">
                  Discover the latest innovations worldwide.
                </h1>
                <p className="mt-5 text-base leading-relaxed text-slate-600 max-w-lg">
                  Monitor public research feeds from IEEE Spectrum, MIT Technology Review, NASA, ScienceDaily, Phys.org, and university journals. Sync subscribers with Google Sheets and deliver curated HTML newsletters directly through Gmail.
                </p>

                <div className="mt-8 flex flex-col items-start gap-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      className="gsi-material-button"
                      onClick={onSignIn}
                      disabled={isSigningIn}
                    >
                      <div className="gsi-material-button-content-wrapper">
                        {isSigningIn ? (
                          <Loader2 className="w-4 h-4 text-slate-600 animate-spin" />
                        ) : (
                          <div className="gsi-material-button-icon">
                            <svg
                              version="1.1"
                              xmlns="http://www.w3.org/2000/svg"
                              viewBox="0 0 48 48"
                              className="block w-full h-full"
                            >
                              <path
                                fill="#EA4335"
                                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                              />
                              <path
                                fill="#4285F4"
                                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                              />
                              <path
                                fill="#FBBC05"
                                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                              />
                              <path
                                fill="#34A853"
                                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                              />
                              <path fill="none" d="M0 0h48v48H0z" />
                            </svg>
                          </div>
                        )}
                        <span className="gsi-material-button-contents">
                          {isSigningIn ? 'Connecting to Google...' : 'Sign in with Google'}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={onEnterDemo}
                      disabled={isSigningIn}
                      className="inline-flex items-center gap-2 h-11 px-5 text-sm font-medium text-slate-700 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200/70 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      Try Demo Account
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Separate Other Email Account option */}
                  <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800">
                        Other Email Account
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Sign in with any email address
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setEmailView('signin')}
                        disabled={isSigningIn}
                        className="inline-flex items-center justify-center gap-1.5 h-10 px-3 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap disabled:opacity-50"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        Sign In
                      </button>
                      <button
                        type="button"
                        onClick={() => setEmailView('signup')}
                        disabled={isSigningIn}
                        className="inline-flex items-center justify-center gap-1.5 h-10 px-3 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap disabled:opacity-50"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Create New Account
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-slate-500 max-w-md leading-relaxed">
                    Google sign-in enables Gmail newsletter delivery and Google Sheets subscriber sync with permission. Email accounts require email verification before accessing the dashboard.
                  </p>

                  {notice && (
                    <div
                      role="alert"
                      className="w-full max-w-md rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                    >
                      {notice}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Right column: Editorial illustration */}
          <div className="lg:col-span-6 flex items-stretch">
            <div className="w-full rounded-xl border border-slate-200 bg-white overflow-hidden flex items-center justify-center min-h-[280px]">
              <img
                src="/src/assets/images/innovation_radar_editorial_1798645951413.jpg"
                alt="Editorial drafting illustration of concentric innovation radar connecting renewable energy, microchip, robotics, biotechnology, aerospace, and agriculture"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </main>

      {/* Quiet bottom capability row */}
      <footer className="w-full max-w-6xl mx-auto px-6 py-8 border-t border-slate-200">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
          <div className="flex items-start gap-3">
            <Rss className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
            <div>
              <div className="font-medium text-slate-900">18 Industries via Public RSS</div>
              <div className="text-slate-500 mt-0.5">
                Real articles fetched live from open research sources with zero paid API keys.
              </div>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Mail className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
            <div>
              <div className="font-medium text-slate-900">Direct Gmail Delivery</div>
              <div className="text-slate-500 mt-0.5">
                Sends responsive HTML digests with live progress, retry clarity, and duplicate protection.
              </div>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
            <div>
              <div className="font-medium text-slate-900">Protected Account Access</div>
              <div className="text-slate-500 mt-0.5">
                Verified email sign-in, strong password rules, rate limiting, and CSRF protection.
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
