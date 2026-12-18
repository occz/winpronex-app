import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatElapsedTime } from '../domain/workoutLogic';
import { ClockIcon } from './Icons';

interface WorkoutTimerBarProps {
  dayName: string;
  globalElapsedSec: number;
  restElapsedSec: number | null;
  completedSets: number;
  totalSets: number;
  saving: boolean;
  onFinish: () => Promise<void>;
  onDiscard: () => void;
}

export function WorkoutTimerBar({
  dayName,
  globalElapsedSec,
  restElapsedSec,
  completedSets,
  totalSets,
  saving,
  onFinish,
  onDiscard,
}: WorkoutTimerBarProps) {
  const { t } = useTranslation();
  const [confirmMode, setConfirmMode] = useState<'discard' | 'finish-empty' | null>(null);

  const handleFinishClick = () => {
    if (completedSets === 0) {
      setConfirmMode('finish-empty');
      return;
    }
    void onFinish();
  };

  return (
    <div className="sticky top-14 z-30 -mx-4 border-b border-slate-800 bg-slate-950/95 px-4 py-3 backdrop-blur">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="truncate text-base font-bold text-slate-50">{dayName}</h1>
          <p className="text-xs text-slate-400">
            {t('workout.completedProgress', { done: completedSets, total: totalSets })}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => setConfirmMode((prev) => (prev === 'discard' ? null : 'discard'))}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800 disabled:opacity-50"
          >
            {t('workout.discard')}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleFinishClick}
            className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {t('workout.finish')}
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900 px-3 py-2">
          <span className="flex items-center gap-1.5 text-xs text-slate-400">
            <ClockIcon className="h-3.5 w-3.5 text-sky-400" />
            <span>{t('workout.globalTimer')}</span>
          </span>
          <span
            data-testid="global-timer"
            className="font-mono text-sm font-bold tabular-nums text-slate-50"
          >
            {formatElapsedTime(globalElapsedSec)}
          </span>
        </div>

        <div
          className={`flex items-center justify-between rounded-xl border px-3 py-2 transition-colors ${
            restElapsedSec !== null
              ? 'border-sky-500/40 bg-sky-500/10'
              : 'border-slate-800 bg-slate-900'
          }`}
        >
          <span className="text-xs text-slate-400">{t('workout.restTimer')}</span>
          <span
            data-testid="rest-timer"
            className={`font-mono text-sm font-bold tabular-nums ${
              restElapsedSec !== null ? 'text-sky-300' : 'text-slate-400'
            }`}
          >
            {restElapsedSec !== null
              ? formatElapsedTime(restElapsedSec)
              : t('workout.restIdle')}
          </span>
        </div>
      </div>

      {confirmMode === 'discard' && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2">
          <p className="text-xs text-rose-200">{t('workout.confirmDiscard')}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmMode(null)}
              className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200"
            >
              {t('routines.cancel')}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmMode(null);
                onDiscard();
              }}
              className="rounded-lg bg-rose-500 px-2.5 py-1 text-xs font-semibold text-white"
            >
              {t('workout.discard')}
            </button>
          </div>
        </div>
      )}

      {confirmMode === 'finish-empty' && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2">
          <p className="text-xs text-amber-200">{t('workout.confirmFinishEmpty')}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmMode(null)}
              className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200"
            >
              {t('routines.cancel')}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setConfirmMode(null);
                void onFinish();
              }}
              className="rounded-lg bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-slate-950"
            >
              {t('workout.finish')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
