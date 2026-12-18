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
      className="fixed inset-0 z-50 flex items-end justify-center bg-app/85 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-2xl border border-subtle bg-surface shadow-2xl sm:rounded-2xl">
        <div className="border-b border-subtle px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-success-soft text-success">
              <CheckIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-primary">{t('workout.summaryTitle')}</h2>
              <p className="truncate text-xs text-secondary">{summary.routineDayName}</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-subtle bg-input px-3.5 py-2.5">
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
                <ClockIcon className="h-3.5 w-3.5 text-accent" />
                <span>{t('workout.summaryDuration')}</span>
              </span>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-primary">
                {formatElapsedTime(summary.durationSec)}
              </p>
            </div>

            <div className="rounded-xl border border-subtle bg-input px-3.5 py-2.5">
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
                <TrophyIcon className="h-3.5 w-3.5 text-success" />
                <span>{t('workout.summaryTotalCalories')}</span>
              </span>
              <p className="mt-1 font-mono text-base font-bold tabular-nums text-success">
                {t('records.kcalValue', { kcal: summary.totalCalories })}
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted">
            {t('workout.summaryExercisesTitle')}
          </h3>

          <ul className="space-y-2">
            {summary.exercises.map((item, idx) => (
              <li
                key={`${item.exercise.id}-${idx}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-subtle bg-input px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-primary">
                    {getExerciseDisplayName(item.exercise, t)}
                  </p>
                  <p className="mt-0.5 text-xs tabular-nums text-muted">
                    {item.completedSetsCount > 0
                      ? t('records.setsCompleted', { count: item.completedSetsCount })
                      : t('workout.summaryNoCompletedSets')}
                  </p>
                </div>

                <div className="shrink-0 text-right tabular-nums">
                  {item.exercise.type === 'duration' ? (
                    item.bestDurationSec !== null && (
                      <p className="text-xs font-bold text-accent">
                        {t('workout.summaryBestDuration', { seconds: item.bestDurationSec })}
                      </p>
                    )
                  ) : (
                    item.best1RM !== null && (
                      <p className="text-xs font-bold text-accent">
                        {t('workout.summaryBest1RM', { value: item.best1RM })}
                      </p>
                    )
                  )}
                  <p className="mt-0.5 text-xs text-muted">
                    {t('records.kcalValue', { kcal: item.totalCalories })}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="border-t border-subtle p-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[2.875rem] w-full rounded-xl bg-accent py-3 text-sm font-bold text-accent-contrast transition-colors hover:bg-accent-hover"
          >
            {t('workout.summaryClose')}
          </button>
        </div>
      </div>
    </div>
  );
}
