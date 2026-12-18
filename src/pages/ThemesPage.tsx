import { useTranslation } from 'react-i18next';
import { CheckIcon, PaletteIcon } from '../components/Icons';
import { useTheme } from '../theme/ThemeContext';
import { THEMES } from '../theme/themes';

export function ThemesPage() {
  const { t } = useTranslation();
  const { themeId, setTheme } = useTheme();

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent ring-1 ring-accent-border">
          <PaletteIcon className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-primary">{t('themes.title')}</h1>
          <p className="mt-0.5 text-sm text-secondary">{t('themes.subtitle')}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        {THEMES.map((item) => {
          const isActive = item.id === themeId;
          const { preview, chart } = item;

          return (
            <button
              key={item.id}
              type="button"
              data-testid={`theme-option-${item.id}`}
              aria-pressed={isActive}
              onClick={() => setTheme(item.id)}
              className={`group flex flex-col rounded-2xl border p-4 text-left transition-all ${
                isActive
                  ? 'border-accent bg-surface ring-2 ring-accent/30 shadow-md'
                  : 'border-subtle bg-surface hover:border-accent/60'
              }`}
            >
              {/* Mini UI preview frame */}
              <div
                aria-hidden="true"
                className="w-full overflow-hidden rounded-xl border p-3"
                style={{
                  backgroundColor: preview.appBg,
                  borderColor: preview.border,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-3 w-3 rounded-md"
                      style={{ backgroundColor: preview.accent }}
                    />
                    <span
                      className="h-2 w-14 rounded-full"
                      style={{ backgroundColor: preview.textPrimary }}
                    />
                  </div>
                  <span
                    className="h-4 w-10 rounded-full"
                    style={{ backgroundColor: preview.elevatedBg }}
                  />
                </div>

                <div
                  className="mt-2.5 rounded-lg border p-2.5"
                  style={{
                    backgroundColor: preview.surfaceBg,
                    borderColor: preview.border,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="space-y-1.5">
                      <span
                        className="block h-2 w-20 rounded-full"
                        style={{ backgroundColor: preview.textPrimary }}
                      />
                      <span
                        className="block h-1.5 w-14 rounded-full opacity-75"
                        style={{ backgroundColor: preview.textSecondary }}
                      />
                    </div>
                    <span
                      className="flex h-6 items-center rounded-md px-2 text-[10px] font-bold"
                      style={{
                        backgroundColor: preview.accent,
                        color: preview.accentContrast,
                      }}
                    >
                      ✓
                    </span>
                  </div>

                  {/* 5-indicator categorical chart swatch strip */}
                  <div className="mt-2.5 flex items-center gap-1.5">
                    {chart.series.map((swatchColor, index) => (
                      <span
                        key={`${item.id}-swatch-${index}`}
                        className="h-2 flex-1 rounded-full"
                        style={{ backgroundColor: swatchColor }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-3.5 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-primary">{t(item.nameKey)}</h2>
                    <span className="rounded-full border border-subtle bg-elevated px-2 py-0.5 text-[10px] font-semibold text-secondary">
                      {item.mode === 'dark' ? t('themes.modeDark') : t('themes.modeLight')}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-secondary">
                    {t(item.descriptionKey)}
                  </p>
                </div>

                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    isActive
                      ? 'border-accent bg-accent text-accent-contrast'
                      : 'border-subtle bg-elevated text-transparent group-hover:border-accent/50'
                  }`}
                >
                  <CheckIcon className="h-3.5 w-3.5" />
                </span>
              </div>

              {isActive && (
                <span className="mt-2.5 inline-flex w-fit items-center rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                  {t('themes.activeBadge')}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
