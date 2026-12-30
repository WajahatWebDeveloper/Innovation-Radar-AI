import { AlertTriangle, Mail, Send, X } from 'lucide-react';

export interface ConfirmSendModalProps {
  open: boolean;
  isTest: boolean;
  subject: string;
  senderEmail: string;
  senderName: string;
  recipients: string[];
  articleCount: number;
  topPickCount: number;
  alreadySentToday: boolean;
  dailyLimitWarning: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmSendModal({
  open,
  isTest,
  subject,
  senderEmail,
  senderName,
  recipients,
  articleCount,
  topPickCount,
  alreadySentToday,
  dailyLimitWarning,
  onConfirm,
  onCancel,
}: ConfirmSendModalProps) {
  if (!open) return null;

  const overDailyLimit = recipients.length > dailyLimitWarning;
  const previewRecipients = recipients.slice(0, 6);
  const remainingCount = Math.max(0, recipients.length - previewRecipients.length);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-send-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-lg bg-blue-50 p-2 text-blue-700">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="confirm-send-title"
                className="font-display text-lg font-semibold text-slate-900"
              >
                {isTest
                  ? 'Confirm Test Email'
                  : `Send Newsletter to ${recipients.length} Subscriber${recipients.length === 1 ? '' : 's'}?`}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                This will send email{recipients.length === 1 ? '' : 's'} through your connected Gmail account.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-5 space-y-4 text-sm">
          {alreadySentToday && !isTest && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-amber-900">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" />
              <div>
                <div className="font-medium">Duplicate issue check</div>
                <div className="text-xs mt-0.5 text-amber-800">
                  This exact research edition was already sent earlier. Confirm only if you intend to resend it.
                </div>
              </div>
            </div>
          )}

          {overDailyLimit && !isTest && (
            <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-red-900">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-red-700" />
              <div>
                <div className="font-medium">Gmail daily limit warning</div>
                <div className="text-xs mt-0.5 text-red-800">
                  Sending to {recipients.length} recipients exceeds your configured safety threshold ({dailyLimitWarning}/day). Standard Gmail accounts typically cap at 500 recipients per day.
                </div>
              </div>
            </div>
          )}

          <dl className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50/70">
            <div className="px-4 py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500 shrink-0">From</dt>
              <dd className="text-slate-900 font-medium text-right truncate">
                {senderName} ({senderEmail})
              </dd>
            </div>
            <div className="px-4 py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500 shrink-0">Subject</dt>
              <dd className="text-slate-900 font-medium text-right">{subject}</dd>
            </div>
            <div className="px-4 py-2.5 flex justify-between gap-4">
              <dt className="text-slate-500 shrink-0">Content</dt>
              <dd className="text-slate-700 text-right tabular-nums">
                {topPickCount} top picks · {articleCount} total articles
              </dd>
            </div>
            <div className="px-4 py-2.5">
              <dt className="text-slate-500 mb-1.5">
                Recipient{recipients.length === 1 ? '' : 's'} ({recipients.length})
              </dt>
              <dd className="font-mono text-xs text-slate-800 space-y-1">
                {previewRecipients.map((email) => (
                  <div key={email} className="truncate">
                    {email}
                  </div>
                ))}
                {remainingCount > 0 && (
                  <div className="text-slate-500 font-sans pt-0.5">
                    + {remainingCount} more selected subscriber{remainingCount === 1 ? '' : 's'}
                  </div>
                )}
              </dd>
            </div>
          </dl>
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={recipients.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-4 h-4" />
            {isTest ? 'Confirm & Send Test' : `Confirm & Send (${recipients.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}
