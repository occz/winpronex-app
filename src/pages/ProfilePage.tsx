import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BodyMetricsForm } from '../components/BodyMetricsForm';
import { CloudSyncCard } from '../components/CloudSyncCard';
import { GlobalBodyMonitor } from '../components/GlobalBodyMonitor';
import { UserIcon } from '../components/Icons';
import { IndividualBodyMonitor } from '../components/IndividualBodyMonitor';
import { LocalBackupCard } from '../components/LocalBackupCard';
import { ResetDataCard } from '../components/ResetDataCard';
import type { BodyMetricKey } from '../domain/bodyMetricsLogic';
import { useBodyMetrics } from '../hooks/useBodyMetrics';
import type { SyncService } from '../sync/syncService';

interface ProfilePageProps {
  syncServiceOverride?: SyncService;
  onBodyMetricsChanged?: () => void | Promise<void>;
  onDataImported?: () => void | Promise<void>;
  onDataReset?: () => void | Promise<void>;
}

export function ProfilePage({
  syncServiceOverride,
  onBodyMetricsChanged,
  onDataImported,
  onDataReset,
}: ProfilePageProps) {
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

  const handleAddMetric: typeof addMetric = async (input) => {
    await addMetric(input);
    void onBodyMetricsChanged?.();
  };

  const handleSoftDeleteMetric: typeof softDeleteMetric = async (id) => {
    await softDeleteMetric(id);
    void onBodyMetricsChanged?.();
  };

  const handleReload = async () => {
    await reload();
    await onDataImported?.();
    void onBodyMetricsChanged?.();
  };

  const handleDataReset = async () => {
    await onDataReset?.();
    await reload();
  };

  if (loading) {
    return <div className="py-12 text-center text-sm text-muted">{t('app.loading')}</div>;
  }

  const { chartPoints, tableRows } = getIndividualSeries(selectedMetricKey);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-primary">{t('profile.title')}</h1>
        <p className="mt-1 text-sm text-secondary">{t('profile.subtitle')}</p>
      </div>

      <BodyMetricsForm latestMetric={latestMetric} saving={saving} onSubmit={handleAddMetric} />

      {metrics.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-subtle bg-surface px-6 py-10 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <UserIcon className="h-5 w-5" />
          </div>
          <h2 className="mt-3 text-base font-semibold text-primary">
            {t('profile.emptyTitle')}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-secondary">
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
            onSoftDelete={handleSoftDeleteMetric}
          />
        </>
      )}

      <LocalBackupCard onImported={handleReload} />
      <CloudSyncCard service={syncServiceOverride} />
      <ResetDataCard onReset={handleDataReset} />
    </div>
  );
}
