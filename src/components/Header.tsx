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
    <header className="fixed top-0 inset-x-0 z-40 h-14 border-b border-subtle/80 bg-app/88 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-2xl items-center justify-between px-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent-soft text-accent ring-1 ring-accent-border">
            <DumbbellIcon className="h-4 w-4" />
          </span>
          <span className="text-base font-bold tracking-tight text-primary">
            {t('app.name')}
          </span>
        </div>

        <div
          role="group"
          aria-label={t('language.switchAria')}
          className="inline-flex rounded-xl border border-subtle bg-surface p-0.5 shadow-xs"
        >
          <button
            type="button"
            onClick={() => handleSelectLanguage('es')}
            aria-pressed={currentLang === 'es'}
            className={`min-w-[2.25rem] rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
              currentLang === 'es'
                ? 'bg-accent text-accent-contrast shadow-xs'
                : 'text-muted hover:text-primary'
            }`}
          >
            {t('language.es')}
          </button>
          <button
            type="button"
            onClick={() => handleSelectLanguage('en')}
            aria-pressed={currentLang === 'en'}
            className={`min-w-[2.25rem] rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
              currentLang === 'en'
                ? 'bg-accent text-accent-contrast shadow-xs'
                : 'text-muted hover:text-primary'
            }`}
          >
            {t('language.en')}
          </button>
        </div>
      </div>
    </header>
  );
}
