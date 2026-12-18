import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BodyMetricsForm } from '../components/BodyMetricsForm';
import { CloudSyncCard } from '../components/CloudSyncCard';
import { GlobalBodyMonitor } from '../components/GlobalBodyMonitor';
import { UserIcon } from '../components/Icons';
import { IndividualBodyMonitor } from '../components/IndividualBodyMonitor';
import { LocalBackupCard } from '../components/LocalBackupCard';
import type { BodyMetricKey } from '../domain/bodyMetricsLogic';
import { useBodyMetrics } from '../hooks/useBodyMetrics';
import type { SyncService } from '../sync/syncService';

interface ProfilePageProps {
  syncServiceOverride?: SyncService;
}

export function ProfilePage({ syncServiceOverride }: ProfilePageProps) {
  const { t } = useTranslation();
  const {
    loading,
    saving,
    metrics,
    latestMetric,
    summaries,
    globalSeries,
    getIndividualSeries,
    addMetric,
    softDeleteMetric,
    reload,
  } = useBodyMetrics();
  const [selectedMetricKey, setSelectedMetricKey] = useState<BodyMetricKey>('weight_kg');

  if (loading) {
    return <div className="py-12 text-center text-sm text-slate-400">{t('app.loading')}</div>;
  }

  const { chartPoints, tableRows } = getIndividualSeries(selectedMetricKey);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-50">{t('profile.title')}</h1>
        <p className="mt-1 text-sm text-slate-400">{t('profile.subtitle')}</p>
      </div>

      <BodyMetricsForm latestMetric={latestMetric} saving={saving} onSubmit={addMetric} />

      {metrics.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 px-6 py-10 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
            <UserIcon className="h-5 w-5" />
          </div>
          <h2 className="mt-3 text-base font-semibold text-slate-200">
            {t('profile.emptyTitle')}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-400">
            {t('profile.emptyDescription')}
          </p>
        </section>
      ) : (
        <>
          <GlobalBodyMonitor summaries={summaries} series={globalSeries} />
          <IndividualBodyMonitor
            selectedKey={selectedMetricKey}
            onSelectKey={setSelectedMetricKey}
            chartPoints={chartPoints}
            tableRows={tableRows}
            onSoftDelete={softDeleteMetric}
          />
        </>
      )}

      <LocalBackupCard onImported={reload} />
      <CloudSyncCard service={syncServiceOverride} />
    </div>
  );
}
