import { useRef, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useBackup } from '../hooks/useBackup';

interface LocalBackupCardProps {
  onImported?: () => Promise<void>;
}

export function LocalBackupCard({ onImported }: LocalBackupCardProps) {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { busy, feedback, exportJsonBackup, importJsonBackup } = useBackup(onImported);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) {
      void importJsonBackup(file);
    }
  };

  return (
    <section
      data-testid="local-backup-card"
      className="space-y-3 rounded-2xl border border-subtle bg-surface p-4 shadow-xs"
    >
      <div>
        <h2 className="text-base font-bold text-primary">{t('backup.sectionTitle')}</h2>
        <p className="mt-0.5 text-xs text-secondary">{t('backup.sectionSubtitle')}</p>
      </div>

      {feedback && (
        <p
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className="rounded-xl border border-subtle bg-input px-3 py-2 text-xs font-medium text-primary"
        >
          {t(feedback.key, { count: feedback.count ?? 0 })}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void exportJsonBackup()}
          className="min-h-[2.625rem] flex-1 rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-xs font-semibold text-primary transition-colors hover:border-accent/50 disabled:opacity-50"
        >
          {t('backup.exportButton')}
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
          className="min-h-[2.625rem] flex-1 rounded-xl border border-accent-border bg-accent-soft px-3.5 py-2.5 text-xs font-semibold text-accent transition-colors hover:opacity-90 disabled:opacity-50"
        >
          {t('backup.importButton')}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          aria-label={t('backup.importInputAria')}
          onChange={handleFileChange}
          className="hidden"
        />
      </div>
    </section>
  );
}
