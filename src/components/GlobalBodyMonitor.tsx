import { useTranslation } from 'react-i18next';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BODY_METRIC_DEFINITIONS,
  formatSignedDelta,
  formatSignedPercent,
  getMetricChartDataKey,
  type BodyMetricIndicatorSummary,
  type BodyMetricKey,
  type GlobalMonitorPoint,
} from '../domain/bodyMetricsLogic';
import { formatShortDate } from '../domain/workoutLogic';
import { useTheme } from '../theme/ThemeContext';

interface GlobalBodyMonitorProps {
  summaries: Record<BodyMetricKey, BodyMetricIndicatorSummary>;
  series: GlobalMonitorPoint[];
}

export function GlobalBodyMonitor({ summaries, series }: GlobalBodyMonitorProps) {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();

  return (
    <section className="space-y-4 rounded-2xl border border-subtle bg-surface p-4 shadow-xs">
      <div>
        <h2 className="text-base font-bold text-primary">
          {t('profile.globalMonitorTitle')}
        </h2>
        <p className="mt-0.5 text-xs text-secondary">{t('profile.globalMonitorSubtitle')}</p>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {BODY_METRIC_DEFINITIONS.map((def, index) => {
          const summary = summaries[def.key];
          const prevDelta = formatSignedDelta(summary.deltaPrevious, def.unit);
          const initialDelta = formatSignedDelta(summary.deltaInitial, def.unit);
          const initialPct = formatSignedPercent(summary.deltaInitialPercent);
          const seriesColor = theme.chart.series[index] ?? def.chartColor;

          return (
            <article
              key={def.key}
              data-testid={`metric-summary-${def.key}`}
              className="rounded-xl border border-subtle bg-input p-3"
            >
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: seriesColor }}
                />
                <h3 className="truncate text-xs font-semibold text-secondary">
                  {t(def.shortLabelKey)}
                </h3>
              </div>

              <p className="mt-1.5 font-mono text-base font-bold tabular-nums text-primary">
                {summary.currentValue !== null
                  ? t('profile.valueWithUnit', {
                      value: summary.currentValue,
                      unit: def.unit,
                    })
                  : t('profile.noDelta')}
              </p>

              <div className="mt-2 space-y-1 text-[11px] tabular-nums text-muted">
                <div className="flex items-center justify-between gap-1">
                  <span>{t('profile.vsPreviousLabel')}</span>
                  <span className="font-mono font-semibold text-primary">
                    {prevDelta ?? t('profile.noDelta')}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span>{t('profile.vsInitialLabel')}</span>
                  <span className="font-mono font-semibold text-secondary">
                    {initialDelta !== null && initialPct !== null
                      ? `${initialDelta} (${initialPct})`
                      : t('profile.baselineLabel')}
                  </span>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {series.length > 0 && (
        <div className="rounded-xl border border-subtle bg-input p-3">
          {series.length === 1 && (
            <p className="mb-2 text-xs text-muted">{t('profile.singlePointHint')}</p>
          )}
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={series} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={theme.chart.grid} />
                <XAxis
                  dataKey="recorded_at"
                  tickFormatter={(val: string) => formatShortDate(val, i18n.language)}
                  stroke={theme.chart.axis}
                  tick={{ fontSize: 11, fill: theme.chart.axis }}
                />
                <YAxis
                  tickFormatter={(val: number) => `${val}%`}
                  stroke={theme.chart.axis}
                  tick={{ fontSize: 11, fill: theme.chart.axis }}
                />
                <ReferenceLine y={0} stroke={theme.chart.reference} strokeDasharray="4 4" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: theme.chart.tooltipBg,
                    border: `1px solid ${theme.chart.tooltipBorder}`,
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                    color: theme.chart.tooltipText,
                  }}
                  labelStyle={{ color: theme.chart.tooltipText, fontWeight: 600 }}
                  labelFormatter={(label) => formatShortDate(String(label), i18n.language)}
                  formatter={(value, name) => [
                    formatSignedPercent(typeof value === 'number' ? value : Number(value)) ??
                      t('profile.noDelta'),
                    String(name),
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '11px', color: theme.chart.axis }} />
                {BODY_METRIC_DEFINITIONS.map((def, index) => (
                  <Line
                    key={def.key}
                    type="monotone"
                    dataKey={getMetricChartDataKey(def.key)}
                    name={t(def.shortLabelKey)}
                    stroke={theme.chart.series[index] ?? def.chartColor}
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </section>
  );
}
