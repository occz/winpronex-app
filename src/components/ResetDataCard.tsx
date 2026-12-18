import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useResetData } from '../hooks/useBackup';
import { TrashIcon } from './Icons';

interface ResetDataCardProps {
  onReset?: () => Promise<void>;
}

export function ResetDataCard({ onReset }: ResetDataCardProps) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const { resetting, feedback, resetAllData } = useResetData(onReset);

  const handleConfirm = async () => {
    const ok = await resetAllData();
    if (ok) {
      setConfirming(false);
    }
  };

  return (
    <section
      data-testid="reset-data-card"
      className="space-y-3 rounded-2xl border border-danger-border bg-surface p-4 shadow-xs"
    >
      <div>
        <h2 className="text-base font-bold text-primary">{t('resetData.sectionTitle')}</h2>
        <p className="mt-0.5 text-xs text-secondary">{t('resetData.sectionSubtitle')}</p>
      </div>

      {feedback && (
        <p
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-3 py-2 text-xs font-medium ${
            feedback.type === 'error'
              ? 'border-danger-border bg-danger-soft text-danger'
              : 'border-success-border bg-success-soft text-success'
          }`}
        >
          {t(feedback.key)}
        </p>
      )}

      {confirming ? (
        <div className="space-y-3 rounded-xl border border-danger-border bg-danger-soft p-3">
          <p className="text-xs font-medium text-primary">{t('resetData.confirmMessage')}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={resetting}
              onClick={() => setConfirming(false)}
              className="min-h-[2.5rem] flex-1 rounded-xl border border-subtle bg-surface px-3.5 py-2 text-xs font-semibold text-secondary transition-colors hover:bg-elevated hover:text-primary disabled:opacity-50"
            >
              {t('resetData.cancelButton')}
            </button>
            <button
              type="button"
              disabled={resetting}
              onClick={() => void handleConfirm()}
              className="inline-flex min-h-[2.5rem] flex-1 items-center justify-center gap-1.5 rounded-xl bg-danger px-3.5 py-2 text-xs font-bold text-danger-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <TrashIcon className="h-3.5 w-3.5" />
              <span>{resetting ? t('resetData.resetting') : t('resetData.confirmButton')}</span>
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={resetting}
          onClick={() => setConfirming(true)}
          className="inline-flex min-h-[2.625rem] w-full items-center justify-center gap-1.5 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs font-bold text-danger transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <TrashIcon className="h-3.5 w-3.5" />
          <span>{t('resetData.triggerButton')}</span>
        </button>
      )}
    </section>
  );
}
