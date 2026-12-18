import { useTranslation } from 'react-i18next';
import { setAppLanguage, type SupportedLanguage } from '../i18n';
import { DumbbellIcon } from './Icons';

export function Header() {
  const { t, i18n } = useTranslation();
  const currentLang: SupportedLanguage = i18n.language.startsWith('en') ? 'en' : 'es';

  const handleSelectLanguage = (lang: SupportedLanguage) => {
    if (lang !== currentLang) {
      void setAppLanguage(lang);
    }
  };

  return (
    <header className="fixed top-0 inset-x-0 z-40 h-14 border-b border-slate-800/90 bg-slate-950/95 backdrop-blur">
      <div className="mx-auto flex h-full max-w-2xl items-center justify-between px-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30">
            <DumbbellIcon className="h-4 w-4" />
          </span>
          <span className="text-base font-bold tracking-tight text-slate-50">
            {t('app.name')}
          </span>
        </div>

        <div
          role="group"
          aria-label={t('language.switchAria')}
          className="inline-flex rounded-lg border border-slate-800 bg-slate-900 p-0.5"
        >
          <button
            type="button"
            onClick={() => handleSelectLanguage('es')}
            aria-pressed={currentLang === 'es'}
            className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
              currentLang === 'es'
                ? 'bg-sky-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {t('language.es')}
          </button>
          <button
            type="button"
            onClick={() => handleSelectLanguage('en')}
            aria-pressed={currentLang === 'en'}
            className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
              currentLang === 'en'
                ? 'bg-sky-500 text-slate-950 shadow-sm'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {t('language.en')}
          </button>
        </div>
      </div>
    </header>
  );
}
