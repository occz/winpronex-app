import { describe, expect, it } from 'vitest';
import {
  BODY_METRIC_DEFINITIONS,
  buildGlobalMonitorSeries,
  buildIndividualMonitorSeries,
  computeIndicatorSummaries,
  formatSignedDelta,
  formatSignedPercent,
  validateBodyMetricFormInput,
} from '../domain/bodyMetricsLogic';
import type { BodyMetric } from '../domain/types';

function makeMetric(overrides: Partial<BodyMetric>): BodyMetric {
  return {
    id: crypto.randomUUID(),
    user_id: null,
    created_at: '2026-12-01T10:00:00.000Z',
    updated_at: '2026-12-01T10:00:00.000Z',
    deleted_at: null,
    sync_status: 'pending',
    recorded_at: '2026-12-01',
    weight_kg: 80,
    height_cm: 178,
    waist_high_cm: 82,
    waist_mid_cm: 86,
    hip_cm: 98,
    ...overrides,
  };
}

describe('Phase 3 pure body metrics logic (src/domain/bodyMetricsLogic.ts)', () => {
  it('handles 0 records cleanly with null summaries and empty series', () => {
    const summaries = computeIndicatorSummaries([]);
    for (const def of BODY_METRIC_DEFINITIONS) {
      expect(summaries[def.key].currentValue).toBeNull();
      expect(summaries[def.key].deltaPrevious).toBeNull();
      expect(summaries[def.key].deltaInitial).toBeNull();
      expect(summaries[def.key].deltaInitialPercent).toBeNull();
    }
    expect(buildGlobalMonitorSeries([])).toEqual([]);
    expect(buildIndividualMonitorSeries([], 'weight_kg')).toEqual([]);
  });

  it('handles 1 record cleanly: baseline at 0% and null deltas', () => {
    const only = makeMetric({ recorded_at: '2026-12-01', weight_kg: 80 });
    const summaries = computeIndicatorSummaries([only]);

    expect(summaries.weight_kg.currentValue).toBe(80);
    expect(summaries.weight_kg.deltaPrevious).toBeNull();
    expect(summaries.weight_kg.deltaInitial).toBeNull();
    expect(summaries.weight_kg.deltaInitialPercent).toBeNull();

    const globalSeries = buildGlobalMonitorSeries([only]);
    expect(globalSeries).toHaveLength(1);
    expect(globalSeries[0]).toMatchObject({
      weight_kg_pct: 0,
      height_cm_pct: 0,
      waist_high_cm_pct: 0,
      waist_mid_cm_pct: 0,
      hip_cm_pct: 0,
    });
  });

  it('computes accurate deltas vs previous and initial across multiple records and ignores soft-deleted entries', () => {
    const m1 = makeMetric({
      recorded_at: '2026-12-01',
      created_at: '2026-12-01T08:00:00.000Z',
      weight_kg: 80,
      height_cm: 178,
      waist_high_cm: 82,
      waist_mid_cm: 86,
      hip_cm: 98,
    });
    const m2 = makeMetric({
      recorded_at: '2026-12-08',
      created_at: '2026-12-08T08:00:00.000Z',
      weight_kg: 81.2,
      height_cm: 178,
      waist_high_cm: 81,
      waist_mid_cm: 85,
      hip_cm: 98.5,
    });
    const m3 = makeMetric({
      recorded_at: '2026-12-15',
      created_at: '2026-12-15T08:00:00.000Z',
      weight_kg: 82,
      height_cm: 178,
      waist_high_cm: 80,
      waist_mid_cm: 84.5,
      hip_cm: 99,
    });

    // Pass unsorted to prove deterministic chronological sorting
    const summaries = computeIndicatorSummaries([m3, m1, m2]);
    expect(summaries.weight_kg.currentValue).toBe(82);
    expect(summaries.weight_kg.deltaPrevious).toBe(0.8);
    expect(summaries.weight_kg.deltaInitial).toBe(2);
    expect(summaries.weight_kg.deltaInitialPercent).toBe(2.5);
    expect(summaries.waist_mid_cm.deltaPrevious).toBe(-0.5);
    expect(summaries.waist_mid_cm.deltaInitial).toBe(-1.5);
    expect(summaries.height_cm.deltaPrevious).toBe(0);
    expect(summaries.height_cm.deltaInitial).toBe(0);
    expect(summaries.height_cm.deltaInitialPercent).toBe(0);

    // Global monitor series normalized from 0%
    const globalSeries = buildGlobalMonitorSeries([m3, m1, m2]);
    expect(globalSeries).toHaveLength(3);
    expect(globalSeries[0].weight_kg_pct).toBe(0);
    expect(globalSeries[1].weight_kg_pct).toBe(1.5);
    expect(globalSeries[2].weight_kg_pct).toBe(2.5);
    expect(globalSeries[2].height_cm_pct).toBe(0);

    for (const pt of globalSeries) {
      for (const val of [
        pt.weight_kg_pct,
        pt.height_cm_pct,
        pt.waist_high_cm_pct,
        pt.waist_mid_cm_pct,
        pt.hip_cm_pct,
      ]) {
        expect(Number.isFinite(val)).toBe(true);
        expect(Number.isNaN(val)).toBe(false);
      }
    }

    // Soft-delete intermediate record m2 -> m3 deltaPrevious now compares against m1
    const afterIntermediateDelete = computeIndicatorSummaries([
      m1,
      { ...m2, deleted_at: '2026-12-16T00:00:00.000Z' },
      m3,
    ]);
    expect(afterIntermediateDelete.weight_kg.deltaPrevious).toBe(2);
    expect(afterIntermediateDelete.weight_kg.deltaInitial).toBe(2);

    // Soft-delete latest record m3 -> m2 becomes current
    const afterLatestDelete = computeIndicatorSummaries([
      m1,
      m2,
      { ...m3, deleted_at: '2026-12-16T00:00:00.000Z' },
    ]);
    expect(afterLatestDelete.weight_kg.currentValue).toBe(81.2);
    expect(afterLatestDelete.weight_kg.deltaPrevious).toBe(1.2);
  });

  it('never produces NaN or Infinity on degenerate baselines or same-date entries', () => {
    const badBase = makeMetric({
      recorded_at: '2026-12-01',
      created_at: '2026-12-01T08:00:00.000Z',
      weight_kg: 0,
      height_cm: 175,
    });
    const sameDaySecond = makeMetric({
      recorded_at: '2026-12-01',
      created_at: '2026-12-01T18:00:00.000Z',
      weight_kg: 80,
      height_cm: 175,
    });

    const series = buildGlobalMonitorSeries([sameDaySecond, badBase]);
    expect(series).toHaveLength(2);
    expect(series[1].weight_kg_pct).toBe(0);
    expect(Number.isFinite(series[1].weight_kg_pct)).toBe(true);
    expect(Number.isNaN(series[1].weight_kg_pct)).toBe(false);
  });

  it('validates form inputs and formats signed deltas cleanly', () => {
    expect(
      validateBodyMetricFormInput({
        recorded_at: '2026-12-18',
        weight_kg: '0',
        height_cm: '178',
        waist_high_cm: '80',
        waist_mid_cm: '84',
        hip_cm: '98',
      }).valid,
    ).toBe(false);

    const validRes = validateBodyMetricFormInput({
      recorded_at: '2026-12-18',
      weight_kg: '82,4',
      height_cm: '178',
      waist_high_cm: '80.5',
      waist_mid_cm: '84',
      hip_cm: '98',
    });
    expect(validRes.valid).toBe(true);
    expect(validRes.parsed?.weight_kg).toBe(82.4);

    expect(formatSignedDelta(0.8, 'kg')).toBe('+0.8 kg');
    expect(formatSignedDelta(-1.5, 'cm')).toBe('-1.5 cm');
    expect(formatSignedDelta(0, 'kg')).toBe('0 kg');
    expect(formatSignedDelta(null, 'kg')).toBeNull();
    expect(formatSignedPercent(2.5)).toBe('+2.5%');
    expect(formatSignedPercent(-1.2)).toBe('-1.2%');
    expect(formatSignedPercent(0)).toBe('0%');
  });
});
