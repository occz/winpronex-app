import { useCallback, useEffect, useMemo, useState } from 'react';
import { bodyMetricsRepository, type AddBodyMetricInput } from '../db/repositories';
import {
  buildGlobalMonitorSeries,
  buildIndividualMonitorSeries,
  computeIndicatorSummaries,
  type BodyMetricKey,
  type IndividualMonitorPoint,
} from '../domain/bodyMetricsLogic';
import type { BodyMetric } from '../domain/types';

export function useBodyMetrics() {
  const [metrics, setMetrics] = useState<BodyMetric[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const reload = useCallback(async () => {
    try {
      const history = await bodyMetricsRepository.getBodyMetricsHistory();
      setMetrics(history);
      setLoading(false);
    } catch {
      // Ignore transient IndexedDB closure errors on unmount
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const addMetric = useCallback(
    async (input: AddBodyMetricInput) => {
      setSaving(true);
      try {
        await bodyMetricsRepository.addBodyMetric(input);
        await reload();
      } finally {
        setSaving(false);
      }
    },
    [reload],
  );

  const softDeleteMetric = useCallback(
    async (id: string) => {
      await bodyMetricsRepository.softDeleteBodyMetric(id);
      await reload();
    },
    [reload],
  );

  const latestMetric = metrics.length > 0 ? metrics[metrics.length - 1] : null;

  const summaries = useMemo(() => computeIndicatorSummaries(metrics), [metrics]);
  const globalSeries = useMemo(() => buildGlobalMonitorSeries(metrics), [metrics]);

  const getIndividualSeries = useCallback(
    (key: BodyMetricKey): {
      chartPoints: IndividualMonitorPoint[];
      tableRows: IndividualMonitorPoint[];
    } => {
      const chartPoints = buildIndividualMonitorSeries(metrics, key);
      const tableRows = chartPoints.slice().reverse();
      return { chartPoints, tableRows };
    },
    [metrics],
  );

  return {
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
  };
}
