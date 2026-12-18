import { useTranslation } from 'react-i18next';
import { UserIcon } from '../components/Icons';

export function ProfilePage() {
  const { t } = useTranslation();

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/90 p-6 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
        <UserIcon className="h-6 w-6" />
      </div>
      <span className="mt-4 inline-block rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-0.5 text-xs font-semibold text-sky-300">
        {t('placeholders.profilePhase')}
      </span>
      <h1 className="mt-3 text-lg font-bold text-slate-50">
        {t('placeholders.profileTitle')}
      </h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
        {t('placeholders.profileDescription')}
      </p>
    </section>
  );
}
