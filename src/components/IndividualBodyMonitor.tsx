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
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const selectedDef =
    BODY_METRIC_DEFINITIONS.find((def) => def.key === selectedKey) ?? BODY_METRIC_DEFINITIONS[0];

  return (
    <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
      <div>
        <h2 className="text-base font-semibold text-slate-50">
          {t('profile.individualMonitorTitle')}
        </h2>
        <p className="mt-0.5 text-xs text-slate-400">
          {t('profile.individualMonitorSubtitle')}
        </p>
      </div>

      <div
        role="tablist"
        aria-label={t('profile.individualMonitorTitle')}
        className="flex gap-1.5 overflow-x-auto pb-1"
      >
        {BODY_METRIC_DEFINITIONS.map((def) => {
          const isSelected = def.key === selectedDef.key;
          return (
            <button
              key={def.key}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectKey(def.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                isSelected
                  ? 'bg-sky-500 text-slate-950'
                  : 'border border-slate-800 bg-slate-950 text-slate-300 hover:text-slate-100'
              }`}
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: isSelected ? '#020617' : def.chartColor }}
              />
              <span>{t(def.shortLabelKey)}</span>
            </button>
          );
        })}
      </div>

      {chartPoints.length > 0 && (
        <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3">
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartPoints} margin={{ top: 8, right: 12, left: -8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="recorded_at"
                  tickFormatter={(val: string) => formatShortDate(val, i18n.language)}
                  stroke="#94a3b8"
                  tick={{ fontSize: 11 }}
                />
                <YAxis
                  domain={['auto', 'auto']}
                  tickFormatter={(val: number) => `${val}`}
                  stroke="#94a3b8"
                  tick={{ fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #334155',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                  }}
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
                  stroke={selectedDef.chartColor}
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
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          {t('profile.historyTitle')}
        </h3>

        <div className="overflow-x-auto rounded-xl border border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-950/80 text-[11px] font-semibold uppercase text-slate-400">
              <tr>
                <th className="px-3 py-2.5">{t('profile.colDate')}</th>
                <th className="px-3 py-2.5 text-right">{t('profile.colValue')}</th>
                <th className="px-3 py-2.5 text-right">{t('profile.colDeltaPrev')}</th>
                <th className="px-3 py-2.5 text-right">{t('profile.colDeltaInitial')}</th>
                <th className="px-3 py-2.5 text-right">{t('profile.colActions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 bg-slate-950/40">
              {tableRows.map((row) => {
                const deltaPrev = formatSignedDelta(row.deltaFromPrevious, selectedDef.unit);
                const deltaInit = formatSignedDelta(row.deltaFromInitial, selectedDef.unit);
                const isConfirming = confirmDeleteId === row.id;

                return (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-200">
                      {formatShortDate(row.recorded_at, i18n.language)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-semibold text-slate-100">
                      {t('profile.valueWithUnit', { value: row.value, unit: selectedDef.unit })}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-300">
                      {deltaPrev ?? t('profile.noDelta')}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-slate-300">
                      {deltaInit ?? t('profile.noDelta')}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {isConfirming ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-md bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700"
                          >
                            {t('routines.cancel')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              void onSoftDelete(row.id);
                            }}
                            className="rounded-md bg-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-950 hover:bg-white"
                          >
                            {t('profile.deleteRecord')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(row.id)}
                          aria-label={`${t('profile.deleteRecord')} ${row.recorded_at}`}
                          className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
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
          <p className="mt-2 text-xs text-slate-400">{t('profile.confirmDeleteRecord')}</p>
        )}
      </div>
    </section>
  );
}
