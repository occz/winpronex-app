import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BODY_METRIC_DEFINITIONS,
  createDraftFromMetric,
  getTodayDateInputValue,
  validateBodyMetricFormInput,
  type BodyMetricFormDraft,
  type BodyMetricKey,
  type ParsedBodyMetricInput,
} from '../domain/bodyMetricsLogic';
import type { BodyMetric } from '../domain/types';
import { PlusIcon } from './Icons';

interface BodyMetricsFormProps {
  latestMetric: BodyMetric | null;
  saving: boolean;
  onSubmit: (input: ParsedBodyMetricInput) => Promise<void>;
}

export function BodyMetricsForm({ latestMetric, saving, onSubmit }: BodyMetricsFormProps) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<BodyMetricFormDraft>(() =>
    createDraftFromMetric(latestMetric, getTodayDateInputValue()),
  );
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const syncedLatestIdRef = useRef<string | null>(latestMetric?.id ?? null);

  useEffect(() => {
    const nextId = latestMetric?.id ?? null;
    if (nextId !== syncedLatestIdRef.current) {
      syncedLatestIdRef.current = nextId;
      setDraft((prev) =>
        createDraftFromMetric(latestMetric, prev.recorded_at || getTodayDateInputValue()),
      );
    }
  }, [latestMetric]);

  const handleFieldChange = (field: keyof BodyMetricFormDraft, value: string) => {
    setErrorKey(null);
    setSavedNotice(false);
    setDraft((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const validation = validateBodyMetricFormInput(draft);
    if (!validation.valid || !validation.parsed) {
      setErrorKey(validation.errorKey);
      setSavedNotice(false);
      return;
    }

    setErrorKey(null);
    await onSubmit(validation.parsed);
    setSavedNotice(true);
  };

  return (
    <section className="rounded-2xl border border-subtle bg-surface p-4 shadow-xs">
      <h2 className="text-base font-bold text-primary">{t('profile.formTitle')}</h2>

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-3.5 space-y-3.5" noValidate>
        <div>
          <label
            htmlFor="body-metric-date"
            className="mb-1.5 block text-xs font-semibold text-secondary"
          >
            {t('profile.dateLabel')}
          </label>
          <input
            id="body-metric-date"
            type="date"
            value={draft.recorded_at}
            onChange={(e) => handleFieldChange('recorded_at', e.target.value)}
            className="w-full rounded-xl border border-subtle bg-input px-3.5 py-2.5 text-sm font-medium tabular-nums text-primary focus:border-accent focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {BODY_METRIC_DEFINITIONS.map((def) => {
            const inputId = `body-metric-${def.key}`;
            return (
              <div key={def.key}>
                <label
                  htmlFor={inputId}
                  className="mb-1.5 block text-xs font-semibold text-secondary"
                >
                  {t(def.labelKey)}
                </label>
                <input
                  id={inputId}
                  type="number"
                  inputMode="decimal"
                  min="0.1"
                  step="0.1"
                  value={draft[def.key as BodyMetricKey]}
                  onChange={(e) => handleFieldChange(def.key, e.target.value)}
                  className="w-full rounded-xl border border-subtle bg-input px-3 py-2.5 text-sm font-semibold tabular-nums text-primary placeholder:text-muted focus:border-accent focus:outline-none"
                />
              </div>
            );
          })}
        </div>

        {errorKey && (
          <p role="alert" className="text-xs font-medium text-primary underline decoration-subtle">
            {t(errorKey)}
          </p>
        )}

        {savedNotice && (
          <p
            role="status"
            className="rounded-xl border border-accent-border bg-accent-soft px-3 py-2 text-xs font-semibold text-accent"
          >
            {t('profile.savedNotice')}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-[2.75rem] w-full items-center justify-center gap-1.5 rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-accent-contrast transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          <PlusIcon className="h-4 w-4" />
          <span>{t('profile.saveRecord')}</span>
        </button>
      </form>
    </section>
  );
}
