import { Radar, Rss, Mail, ShieldCheck, Loader2 } from 'lucide-react';

interface GoogleSignInScreenProps {
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export function GoogleSignInScreen({
  onSignIn,
  isSigningIn,
  notice,
}: GoogleSignInScreenProps) {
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
      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-10 lg:py-16 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left column: Value statement + official Google Sign-In */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <h1 className="font-display text-4xl sm:text-[2.75rem] font-semibold tracking-tight leading-[1.1] text-slate-900 [text-wrap:balance]">
              Discover the latest innovations worldwide.
            </h1>
            <p className="mt-5 text-base leading-relaxed text-slate-600 max-w-lg">
              Monitor public research feeds from IEEE Spectrum, MIT Technology Review, NASA, ScienceDaily, Phys.org, and university journals. Process, rank, and deliver curated HTML newsletters directly through your Gmail account.
            </p>

            <div className="mt-8 flex flex-col items-start gap-3">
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

              <p className="text-xs text-slate-500 max-w-md leading-relaxed">
                Connecting grants permission strictly to send newsletters through Gmail. No emails are sent without your confirmation, and your subscriber list stays locally in your browser with JSON backup.
              </p>

              {notice && (
                <div
                  role="alert"
                  className="mt-2 w-full max-w-md rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  {notice}
                </div>
              )}
            </div>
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
              <div className="font-medium text-slate-900">No Database Required</div>
              <div className="text-slate-500 mt-0.5">
                Subscribers remain editable in your browser with one-click JSON export and import.
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
