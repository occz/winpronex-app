import { roundToOneDecimal } from './formulas';
import type { BodyMetric } from './types';

export type BodyMetricKey =
  | 'weight_kg'
  | 'height_cm'
  | 'waist_high_cm'
  | 'waist_mid_cm'
  | 'hip_cm';

export type BodyMetricUnit = 'kg' | 'cm';

export interface BodyMetricDefinition {
  key: BodyMetricKey;
  unit: BodyMetricUnit;
  labelKey: string;
  shortLabelKey: string;
  /** Neutral, distinguishable categorical stroke color (no value-judgment green/red). */
  chartColor: string;
}

export const BODY_METRIC_DEFINITIONS: readonly BodyMetricDefinition[] = [
  {
    key: 'weight_kg',
    unit: 'kg',
    labelKey: 'profile.metrics.weight',
    shortLabelKey: 'profile.metricsShort.weight',
    chartColor: '#38bdf8', // sky-400
  },
  {
    key: 'height_cm',
    unit: 'cm',
    labelKey: 'profile.metrics.height',
    shortLabelKey: 'profile.metricsShort.height',
    chartColor: '#818cf8', // indigo-400
  },
  {
    key: 'waist_high_cm',
    unit: 'cm',
    labelKey: 'profile.metrics.waistHigh',
    shortLabelKey: 'profile.metricsShort.waistHigh',
    chartColor: '#fbbf24', // amber-400
  },
  {
    key: 'waist_mid_cm',
    unit: 'cm',
    labelKey: 'profile.metrics.waistMid',
    shortLabelKey: 'profile.metricsShort.waistMid',
    chartColor: '#c084fc', // purple-400
  },
  {
    key: 'hip_cm',
    unit: 'cm',
    labelKey: 'profile.metrics.hip',
    shortLabelKey: 'profile.metricsShort.hip',
    chartColor: '#22d3ee', // cyan-400
  },
];

export interface BodyMetricIndicatorSummary {
  key: BodyMetricKey;
  unit: BodyMetricUnit;
  currentValue: number | null;
  previousValue: number | null;
  initialValue: number | null;
  deltaPrevious: number | null;
  deltaInitial: number | null;
  deltaInitialPercent: number | null;
  latestDate: string | null;
}

export interface GlobalMonitorPoint {
  id: string;
  recorded_at: string;
  weight_kg_pct: number;
  height_cm_pct: number;
  waist_high_cm_pct: number;
  waist_mid_cm_pct: number;
  hip_cm_pct: number;
}

export interface IndividualMonitorPoint {
  id: string;
  recorded_at: string;
  value: number;
  deltaFromPrevious: number | null;
  deltaFromInitial: number | null;
}

export interface BodyMetricFormDraft {
  recorded_at: string;
  weight_kg: string;
  height_cm: string;
  waist_high_cm: string;
  waist_mid_cm: string;
  hip_cm: string;
}

export interface ParsedBodyMetricInput {
  recorded_at: string;
  weight_kg: number;
  height_cm: number;
  waist_high_cm: number;
  waist_mid_cm: number;
  hip_cm: number;
}

export interface BodyMetricValidationResult {
  valid: boolean;
  errorKey: string | null;
  parsed: ParsedBodyMetricInput | null;
}

export function sortBodyMetricsChronologically(metrics: readonly BodyMetric[]): BodyMetric[] {
  return metrics
    .filter((m) => m.deleted_at === null)
    .slice()
    .sort(
      (a, b) =>
        a.recorded_at.localeCompare(b.recorded_at) ||
        a.created_at.localeCompare(b.created_at) ||
        a.id.localeCompare(b.id),
    );
}

export function sortBodyMetricsNewestFirst(metrics: readonly BodyMetric[]): BodyMetric[] {
  return sortBodyMetricsChronologically(metrics).reverse();
}

function safePercentChange(current: number, baseline: number): number {
  if (!Number.isFinite(current) || !Number.isFinite(baseline) || baseline <= 0) {
    return 0;
  }
  const pct = ((current - baseline) / baseline) * 100;
  return Number.isFinite(pct) ? roundToOneDecimal(pct) : 0;
}

export function computeIndicatorSummaries(
  metrics: readonly BodyMetric[],
): Record<BodyMetricKey, BodyMetricIndicatorSummary> {
  const chronological = sortBodyMetricsChronologically(metrics);
  const count = chronological.length;
  const first = count > 0 ? chronological[0] : null;
  const latest = count > 0 ? chronological[count - 1] : null;
  const previous = count > 1 ? chronological[count - 2] : null;

  const summaries = {} as Record<BodyMetricKey, BodyMetricIndicatorSummary>;

  for (const def of BODY_METRIC_DEFINITIONS) {
    const key = def.key;
    if (!first || !latest) {
      summaries[key] = {
        key,
        unit: def.unit,
        currentValue: null,
        previousValue: null,
        initialValue: null,
        deltaPrevious: null,
        deltaInitial: null,
        deltaInitialPercent: null,
        latestDate: null,
      };
      continue;
    }

    const currentValue = roundToOneDecimal(latest[key]);
    const initialValue = roundToOneDecimal(first[key]);
    const previousValue = previous ? roundToOneDecimal(previous[key]) : null;
    const deltaPrevious =
      previousValue !== null ? roundToOneDecimal(currentValue - previousValue) : null;
    const deltaInitial =
      count > 1 ? roundToOneDecimal(currentValue - initialValue) : null;
    const deltaInitialPercent =
      count > 1 ? safePercentChange(currentValue, initialValue) : null;

    summaries[key] = {
      key,
      unit: def.unit,
      currentValue,
      previousValue,
      initialValue,
      deltaPrevious,
      deltaInitial,
      deltaInitialPercent,
      latestDate: latest.recorded_at,
    };
  }

  return summaries;
}

/**
 * Produces a unified time-series normalized as % change relative to the first record
 * (all 5 indicators start at 0% on the initial date) for scale-neutral comparison.
 */
export function buildGlobalMonitorSeries(metrics: readonly BodyMetric[]): GlobalMonitorPoint[] {
  const chronological = sortBodyMetricsChronologically(metrics);
  if (chronological.length === 0) {
    return [];
  }

  const baseline = chronological[0];

  return chronological.map((entry, index) => {
    if (index === 0) {
      return {
        id: entry.id,
        recorded_at: entry.recorded_at,
        weight_kg_pct: 0,
        height_cm_pct: 0,
        waist_high_cm_pct: 0,
        waist_mid_cm_pct: 0,
        hip_cm_pct: 0,
      };
    }

    return {
      id: entry.id,
      recorded_at: entry.recorded_at,
      weight_kg_pct: safePercentChange(entry.weight_kg, baseline.weight_kg),
      height_cm_pct: safePercentChange(entry.height_cm, baseline.height_cm),
      waist_high_cm_pct: safePercentChange(entry.waist_high_cm, baseline.waist_high_cm),
      waist_mid_cm_pct: safePercentChange(entry.waist_mid_cm, baseline.waist_mid_cm),
      hip_cm_pct: safePercentChange(entry.hip_cm, baseline.hip_cm),
    };
  });
}

export function buildIndividualMonitorSeries(
  metrics: readonly BodyMetric[],
  key: BodyMetricKey,
): IndividualMonitorPoint[] {
  const chronological = sortBodyMetricsChronologically(metrics);
  if (chronological.length === 0) {
    return [];
  }

  const initialValue = roundToOneDecimal(chronological[0][key]);

  return chronological.map((entry, index) => {
    const value = roundToOneDecimal(entry[key]);
    const prevValue = index > 0 ? roundToOneDecimal(chronological[index - 1][key]) : null;
    return {
      id: entry.id,
      recorded_at: entry.recorded_at,
      value,
      deltaFromPrevious: prevValue !== null ? roundToOneDecimal(value - prevValue) : null,
      deltaFromInitial: index > 0 ? roundToOneDecimal(value - initialValue) : null,
    };
  });
}

function parsePositiveMetricNumber(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return null;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return roundToOneDecimal(parsed);
}

export function validateBodyMetricFormInput(
  draft: BodyMetricFormDraft,
): BodyMetricValidationResult {
  const trimmedDate = draft.recorded_at.trim();
  if (!trimmedDate || Number.isNaN(Date.parse(trimmedDate))) {
    return {
      valid: false,
      errorKey: 'profile.validationDateRequired',
      parsed: null,
    };
  }

  const weight_kg = parsePositiveMetricNumber(draft.weight_kg);
  const height_cm = parsePositiveMetricNumber(draft.height_cm);
  const waist_high_cm = parsePositiveMetricNumber(draft.waist_high_cm);
  const waist_mid_cm = parsePositiveMetricNumber(draft.waist_mid_cm);
  const hip_cm = parsePositiveMetricNumber(draft.hip_cm);

  if (
    weight_kg === null ||
    height_cm === null ||
    waist_high_cm === null ||
    waist_mid_cm === null ||
    hip_cm === null
  ) {
    return {
      valid: false,
      errorKey: 'profile.validationPositiveRequired',
      parsed: null,
    };
  }

  return {
    valid: true,
    errorKey: null,
    parsed: {
      recorded_at: trimmedDate,
      weight_kg,
      height_cm,
      waist_high_cm,
      waist_mid_cm,
      hip_cm,
    },
  };
}

export function formatSignedDelta(value: number | null, unit: BodyMetricUnit): string | null {
  if (value === null || !Number.isFinite(value)) {
    return null;
  }
  const rounded = roundToOneDecimal(value);
  if (rounded === 0) {
    return `0 ${unit}`;
  }
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded} ${unit}`;
}

export function formatSignedPercent(value: number | null): string | null {
  if (value === null || !Number.isFinite(value)) {
    return null;
  }
  const rounded = roundToOneDecimal(value);
  if (rounded === 0) {
    return '0%';
  }
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded}%`;
}

export function getTodayDateInputValue(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createDraftFromMetric(
  latest: BodyMetric | null,
  dateValue: string = getTodayDateInputValue(),
): BodyMetricFormDraft {
  if (!latest) {
    return {
      recorded_at: dateValue,
      weight_kg: '',
      height_cm: '',
      waist_high_cm: '',
      waist_mid_cm: '',
      hip_cm: '',
    };
  }

  return {
    recorded_at: dateValue,
    weight_kg: String(latest.weight_kg),
    height_cm: String(latest.height_cm),
    waist_high_cm: String(latest.waist_high_cm),
    waist_mid_cm: String(latest.waist_mid_cm),
    hip_cm: String(latest.hip_cm),
  };
}

export function getMetricChartDataKey(key: BodyMetricKey): keyof GlobalMonitorPoint {
  return `${key}_pct` as keyof GlobalMonitorPoint;
}
