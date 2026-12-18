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
      className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/90 p-4"
    >
      <div>
        <h2 className="text-base font-semibold text-slate-50">{t('backup.sectionTitle')}</h2>
        <p className="mt-0.5 text-xs text-slate-400">{t('backup.sectionSubtitle')}</p>
      </div>

      {feedback && (
        <p
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200"
        >
          {t(feedback.key, { count: feedback.count ?? 0 })}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void exportJsonBackup()}
          className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-50"
        >
          {t('backup.exportButton')}
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => fileInputRef.current?.click()}
          className="flex-1 rounded-xl border border-sky-500/40 bg-sky-500/10 px-3.5 py-2.5 text-xs font-semibold text-sky-300 transition-colors hover:bg-sky-500/20 disabled:opacity-50"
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
