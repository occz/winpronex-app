import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BODY_METRIC_DEFINITIONS,
  formatSignedDelta,
  type BodyMetricKey,
  type IndividualMonitorPoint,
} from '../domain/bodyMetricsLogic';
import { formatShortDate } from '../domain/workoutLogic';
import { useTheme } from '../theme/ThemeContext';
import { TrashIcon } from './Icons';

interface IndividualBodyMonitorProps {
  selectedKey: BodyMetricKey;
  onSelectKey: (key: BodyMetricKey) => void;
  chartPoints: IndividualMonitorPoint[];
  tableRows: IndividualMonitorPoint[];
  onSoftDelete: (id: string) => Promise<void>;
}

export function IndividualBodyMonitor({
  selectedKey,
  onSelectKey,
  chartPoints,
  tableRows,
  onSoftDelete,
}: IndividualBodyMonitorProps) {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const selectedIndex = Math.max(
    0,
    BODY_METRIC_DEFINITIONS.findIndex((def) => def.key === selectedKey),
  );
  const selectedDef = BODY_METRIC_DEFINITIONS[selectedIndex] ?? BODY_METRIC_DEFINITIONS[0];
  const selectedColor = theme.chart.series[selectedIndex] ?? selectedDef.chartColor;

  return (
    <section className="space-y-4 rounded-2xl border border-subtle bg-surface p-4 shadow-xs">
      <div>
        <h2 className="text-base font-bold text-primary">
          {t('profile.individualMonitorTitle')}
        </h2>
        <p className="mt-0.5 text-xs text-secondary">
          {t('profile.individualMonitorSubtitle')}
        </p>
      </div>

      <div
        role="tablist"
        aria-label={t('profile.individualMonitorTitle')}
        className="flex gap-1.5 overflow-x-auto pb-1"
      >
        {BODY_METRIC_DEFINITIONS.map((def, index) => {
          const isSelected = def.key === selectedDef.key;
          const dotColor = theme.chart.series[index] ?? def.chartColor;
          return (
            <button
              key={def.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectKey(def.key)}
              className={`inline-flex min-h-[2.25rem] shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                isSelected
                  ? 'bg-accent text-accent-contrast'
                  : 'border border-subtle bg-input text-secondary hover:text-primary'
              }`}
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: isSelected ? theme.preview.accentContrast : dotColor,
                }}
              />
              <span>{t(def.shortLabelKey)}</span>
            </button>
          );
        })}
      </div>

      {chartPoints.length > 0 && (
        <div className="rounded-xl border border-subtle bg-input p-3">
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartPoints} margin={{ top: 8, right: 12, left: -8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={theme.chart.grid} />
                <XAxis
                  dataKey="recorded_at"
                  tickFormatter={(val: string) => formatShortDate(val, i18n.language)}
                  stroke={theme.chart.axis}
                  tick={{ fontSize: 11, fill: theme.chart.axis }}
                />
                <YAxis
                  domain={['auto', 'auto']}
                  tickFormatter={(val: number) => `${val}`}
                  stroke={theme.chart.axis}
                  tick={{ fontSize: 11, fill: theme.chart.axis }}
                />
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
                  formatter={(value) => [
                    t('profile.valueWithUnit', {
                      value: typeof value === 'number' ? value : Number(value),
                      unit: selectedDef.unit,
                    }),
                    t(selectedDef.shortLabelKey),
                  ]}
                />
                <Line
                  type="monotone"
                  dataKey="value"
                  name={t(selectedDef.shortLabelKey)}
                  stroke={selectedColor}
                  strokeWidth={2.5}
                  dot={{ r: 3.5 }}
                  activeDot={{ r: 5.5 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
          {t('profile.historyTitle')}
        </h3>

        <div className="overflow-x-auto rounded-xl border border-subtle">
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="border-b border-subtle bg-input text-[11px] font-semibold uppercase text-muted">
              <tr>
                <th className="px-3 py-2.5">{t('profile.colDate')}</th>
                <th className="px-3 py-2.5 text-right">{t('profile.colValue')}</th>
                <th className="px-3 py-2.5 text-right">{t('profile.colDeltaPrev')}</th>
                <th className="px-3 py-2.5 text-right">{t('profile.colDeltaInitial')}</th>
                <th className="px-3 py-2.5 text-right">{t('profile.colActions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-subtle/70 bg-surface">
              {tableRows.map((row) => {
                const deltaPrev = formatSignedDelta(row.deltaFromPrevious, selectedDef.unit);
                const deltaInit = formatSignedDelta(row.deltaFromInitial, selectedDef.unit);
                const isConfirming = confirmDeleteId === row.id;

                return (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium text-primary">
                      {formatShortDate(row.recorded_at, i18n.language)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-bold text-primary">
                      {t('profile.valueWithUnit', { value: row.value, unit: selectedDef.unit })}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-secondary">
                      {deltaPrev ?? t('profile.noDelta')}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-secondary">
                      {deltaInit ?? t('profile.noDelta')}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {isConfirming ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg bg-elevated px-2.5 py-1 text-[11px] font-semibold text-secondary hover:text-primary"
                          >
                            {t('routines.cancel')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              void onSoftDelete(row.id);
                            }}
                            className="rounded-lg bg-primary px-2.5 py-1 text-[11px] font-semibold text-app"
                          >
                            {t('profile.deleteRecord')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(row.id)}
                          aria-label={`${t('profile.deleteRecord')} ${row.recorded_at}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-elevated hover:text-primary"
                        >
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {confirmDeleteId && (
          <p className="mt-2 text-xs text-secondary">{t('profile.confirmDeleteRecord')}</p>
        )}
      </div>
    </section>
  );
}
