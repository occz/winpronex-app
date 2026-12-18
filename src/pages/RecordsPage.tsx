import { useTranslation } from 'react-i18next';
import { TrophyIcon } from '../components/Icons';
import { useSavedSessionsCount } from '../hooks/useSavedSessionsCount';

export function RecordsPage() {
  const { t } = useTranslation();
  const savedCount = useSavedSessionsCount();

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/90 p-6 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
        <TrophyIcon className="h-6 w-6" />
      </div>
      <span className="mt-4 inline-block rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-0.5 text-xs font-semibold text-sky-300">
        {t('placeholders.recordsPhase')}
      </span>
      <h1 className="mt-3 text-lg font-bold text-slate-50">
        {t('placeholders.recordsTitle')}
      </h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
        {t('placeholders.recordsDescription')}
      </p>
      {savedCount > 0 && (
        <p className="mt-4 text-xs font-medium text-emerald-400">
          {t('placeholders.recordsSavedCount', { count: savedCount })}
        </p>
      )}
    </section>
  );
}
