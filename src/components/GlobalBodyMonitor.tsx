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

interface GlobalBodyMonitorProps {
  summaries: Record<BodyMetricKey, BodyMetricIndicatorSummary>;
  series: GlobalMonitorPoint[];
}

export function GlobalBodyMonitor({ summaries, series }: GlobalBodyMonitorProps) {
  const { t, i18n } = useTranslation();

  return (
    <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
      <div>
        <h2 className="text-base font-semibold text-slate-50">
          {t('profile.globalMonitorTitle')}
        </h2>
        <p className="mt-0.5 text-xs text-slate-400">{t('profile.globalMonitorSubtitle')}</p>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {BODY_METRIC_DEFINITIONS.map((def) => {
          const summary = summaries[def.key];
          const prevDelta = formatSignedDelta(summary.deltaPrevious, def.unit);
          const initialDelta = formatSignedDelta(summary.deltaInitial, def.unit);
          const initialPct = formatSignedPercent(summary.deltaInitialPercent);

          return (
            <article
              key={def.key}
              data-testid={`metric-summary-${def.key}`}
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-3"
            >
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: def.chartColor }}
                />
                <h3 className="truncate text-xs font-semibold text-slate-300">
                  {t(def.shortLabelKey)}
                </h3>
              </div>

              <p className="mt-1.5 font-mono text-base font-bold text-slate-50">
                {summary.currentValue !== null
                  ? t('profile.valueWithUnit', {
                      value: summary.currentValue,
                      unit: def.unit,
                    })
                  : t('profile.noDelta')}
              </p>

              <div className="mt-2 space-y-1 text-[11px] text-slate-400">
                <div className="flex items-center justify-between gap-1">
                  <span>{t('profile.vsPreviousLabel')}</span>
                  <span className="font-mono font-semibold text-slate-200">
                    {prevDelta ?? t('profile.noDelta')}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span>{t('profile.vsInitialLabel')}</span>
                  <span className="font-mono font-semibold text-slate-200">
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
        <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3">
          {series.length === 1 && (
            <p className="mb-2 text-xs text-slate-400">{t('profile.singlePointHint')}</p>
          )}
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={series} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="recorded_at"
                  tickFormatter={(val: string) => formatShortDate(val, i18n.language)}
                  stroke="#94a3b8"
                  tick={{ fontSize: 11 }}
                />
                <YAxis
                  tickFormatter={(val: number) => `${val}%`}
                  stroke="#94a3b8"
                  tick={{ fontSize: 11 }}
                />
                <ReferenceLine y={0} stroke="#475569" strokeDasharray="4 4" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                  }}
                  labelFormatter={(label) => formatShortDate(String(label), i18n.language)}
                  formatter={(value, name) => [
                    formatSignedPercent(typeof value === 'number' ? value : Number(value)) ??
                      t('profile.noDelta'),
                    String(name),
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                {BODY_METRIC_DEFINITIONS.map((def) => (
                  <Line
                    key={def.key}
                    type="monotone"
                    dataKey={getMetricChartDataKey(def.key)}
                    name={t(def.shortLabelKey)}
                    stroke={def.chartColor}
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
