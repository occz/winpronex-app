import { useTranslation } from 'react-i18next';
import { getExerciseDisplayName } from '../domain/exerciseDisplay';
import type { CompletedWorkoutSummary } from '../domain/types';
import { formatElapsedTime } from '../domain/workoutLogic';
import { CheckIcon, ClockIcon, TrophyIcon } from './Icons';

interface WorkoutSummaryModalProps {
  summary: CompletedWorkoutSummary;
  onClose: () => void;
}

export function WorkoutSummaryModal({ summary, onClose }: WorkoutSummaryModalProps) {
  const { t } = useTranslation();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('workout.summaryTitle')}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/85 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-2xl border border-slate-800 bg-slate-900 shadow-2xl sm:rounded-2xl">
        <div className="border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <CheckIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-50">{t('workout.summaryTitle')}</h2>
              <p className="truncate text-xs text-slate-400">{summary.routineDayName}</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5">
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                <ClockIcon className="h-3.5 w-3.5 text-sky-400" />
                <span>{t('workout.summaryDuration')}</span>
              </span>
              <p className="mt-1 font-mono text-base font-bold text-slate-100">
                {formatElapsedTime(summary.durationSec)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5">
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                <TrophyIcon className="h-3.5 w-3.5 text-emerald-400" />
                <span>{t('workout.summaryTotalCalories')}</span>
              </span>
              <p className="mt-1 font-mono text-base font-bold text-emerald-400">
                {t('records.kcalValue', { kcal: summary.totalCalories })}
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t('workout.summaryExercisesTitle')}
          </h3>

          <ul className="space-y-2">
            {summary.exercises.map((item, idx) => (
              <li
                key={`${item.exercise.id}-${idx}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-100">
                    {getExerciseDisplayName(item.exercise, t)}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {item.completedSetsCount > 0
                      ? t('records.setsCompleted', { count: item.completedSetsCount })
                      : t('workout.summaryNoCompletedSets')}
                  </p>
                </div>

                <div className="shrink-0 text-right">
                  {item.exercise.type === 'duration' ? (
                    item.bestDurationSec !== null && (
                      <p className="text-xs font-semibold text-sky-300">
                        {t('workout.summaryBestDuration', { seconds: item.bestDurationSec })}
                      </p>
                    )
                  ) : (
                    item.best1RM !== null && (
                      <p className="text-xs font-semibold text-sky-300">
                        {t('workout.summaryBest1RM', { value: item.best1RM })}
                      </p>
                    )
                  )}
                  <p className="mt-0.5 text-xs text-slate-400">
                    {t('records.kcalValue', { kcal: item.totalCalories })}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="border-t border-slate-800 p-4">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-sky-500 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-400"
          >
            {t('workout.summaryClose')}
          </button>
        </div>
      </div>
    </div>
  );
}
