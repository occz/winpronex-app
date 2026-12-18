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
      setDraft((prev) => createDraftFromMetric(latestMetric, prev.recorded_at || getTodayDateInputValue()));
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
    <section className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
      <h2 className="text-base font-semibold text-slate-50">{t('profile.formTitle')}</h2>

      <form onSubmit={(e) => void handleSubmit(e)} className="mt-3.5 space-y-3.5" noValidate>
        <div>
          <label
            htmlFor="body-metric-date"
            className="mb-1.5 block text-xs font-semibold text-slate-300"
          >
            {t('profile.dateLabel')}
          </label>
          <input
            id="body-metric-date"
            type="date"
            value={draft.recorded_at}
            onChange={(e) => handleFieldChange('recorded_at', e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {BODY_METRIC_DEFINITIONS.map((def) => {
            const inputId = `body-metric-${def.key}`;
            return (
              <div key={def.key}>
                <label
                  htmlFor={inputId}
                  className="mb-1.5 block text-xs font-semibold text-slate-300"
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
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-medium text-slate-100 placeholder:text-slate-600 focus:border-sky-500 focus:outline-none"
                />
              </div>
            );
          })}
        </div>

        {errorKey && (
          <p role="alert" className="text-xs text-slate-200 underline decoration-slate-500">
            {t(errorKey)}
          </p>
        )}

        {savedNotice && (
          <p
            role="status"
            className="rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs font-medium text-sky-200"
          >
            {t('profile.savedNotice')}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-400 disabled:opacity-50"
        >
          <PlusIcon className="h-4 w-4" />
          <span>{t('profile.saveRecord')}</span>
        </button>
      </form>
    </section>
  );
}
