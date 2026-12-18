import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SessionLiveProjection } from '../domain/types';
import { formatElapsedTime } from '../domain/workoutLogic';
import { ClockIcon } from './Icons';

interface WorkoutTimerBarProps {
  dayName: string;
  globalElapsedSec: number;
  restElapsedSec: number | null;
  completedSets: number;
  totalSets: number;
  sessionProjection: SessionLiveProjection;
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
  sessionProjection,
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
    <div className="sticky top-14 z-30 -mx-4 border-b border-subtle/80 bg-app/92 px-4 py-3 backdrop-blur-md">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="truncate text-base font-bold text-primary">{dayName}</h1>
          <p className="text-xs text-secondary tabular-nums">
            {t('workout.completedProgress', { done: completedSets, total: totalSets })}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => setConfirmMode((prev) => (prev === 'discard' ? null : 'discard'))}
            className="min-h-[2.375rem] rounded-xl border border-subtle bg-surface px-3.5 py-1.5 text-xs font-semibold text-secondary hover:bg-elevated hover:text-primary disabled:opacity-50"
          >
            {t('workout.discard')}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleFinishClick}
            className="min-h-[2.375rem] rounded-xl bg-accent px-4 py-1.5 text-xs font-bold text-accent-contrast hover:bg-accent-hover disabled:opacity-50"
          >
            {t('workout.finish')}
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="flex items-center justify-between rounded-xl border border-subtle bg-surface px-3 py-2">
          <span className="flex items-center gap-1.5 text-xs text-secondary">
            <ClockIcon className="h-3.5 w-3.5 text-accent" />
            <span>{t('workout.globalTimer')}</span>
          </span>
          <span
            data-testid="global-timer"
            className="font-mono text-sm font-bold tabular-nums text-primary"
          >
            {formatElapsedTime(globalElapsedSec)}
          </span>
        </div>

        <div
          className={`flex items-center justify-between rounded-xl border px-3 py-2 transition-colors ${
            restElapsedSec !== null
              ? 'border-accent-border bg-accent-soft'
              : 'border-subtle bg-surface'
          }`}
        >
          <span className="text-xs text-secondary">{t('workout.restTimer')}</span>
          <span
            data-testid="rest-timer"
            className={`font-mono text-sm font-bold tabular-nums ${
              restElapsedSec !== null ? 'text-accent' : 'text-muted'
            }`}
          >
            {restElapsedSec !== null
              ? formatElapsedTime(restElapsedSec)
              : t('workout.restIdle')}
          </span>
        </div>
      </div>

      <div
        data-testid="session-calorie-bar"
        className="mt-2.5 rounded-xl border border-subtle bg-surface px-3 py-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold tabular-nums text-primary">
            {sessionProjection.hasHistory && sessionProjection.previousTotalCalories !== null
              ? t('workout.caloriesProgress', {
                  current: sessionProjection.currentCalories,
                  previous: sessionProjection.previousTotalCalories,
                })
              : t('workout.caloriesCurrentOnly', {
                  current: sessionProjection.currentCalories,
                })}
          </span>

          {sessionProjection.hasHistory ? (
            sessionProjection.targetReached ? (
              <span className="font-semibold text-success">
                {t('workout.sessionTargetReached')}
              </span>
            ) : (
              <span className="font-mono text-[11px] font-semibold tabular-nums text-accent">
                {t('workout.estimatedTimeLeft')}:{' '}
                {formatElapsedTime(sessionProjection.estimatedRemainingTimeSec)}
              </span>
            )
          ) : (
            <span className="text-[11px] text-muted">{t('workout.firstSessionDay')}</span>
          )}
        </div>

        {sessionProjection.hasHistory && (
          <>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-elevated">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  sessionProjection.targetReached ? 'bg-success' : 'bg-accent'
                }`}
                style={{ width: `${sessionProjection.progressPercent}%` }}
              />
            </div>

            {!sessionProjection.targetReached && (
              <p className="mt-1.5 text-[11px] tabular-nums text-secondary">
                {sessionProjection.estimatedRepsRemaining > 0
                  ? t('workout.sessionRemainingSummary', {
                      exercises: sessionProjection.estimatedExercisesRemaining,
                      sets: sessionProjection.estimatedSetsRemaining,
                      reps: sessionProjection.estimatedRepsRemaining,
                    })
                  : t('workout.sessionRemainingNoReps', {
                      exercises: sessionProjection.estimatedExercisesRemaining,
                      sets: sessionProjection.estimatedSetsRemaining,
                    })}
              </p>
            )}
          </>
        )}
      </div>

      {confirmMode === 'discard' && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger-border bg-danger-soft px-3 py-2.5">
          <p className="text-xs font-medium text-danger">{t('workout.confirmDiscard')}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmMode(null)}
              className="rounded-lg bg-surface px-3 py-1.5 text-xs font-semibold text-secondary hover:text-primary"
            >
              {t('routines.cancel')}
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmMode(null);
                onDiscard();
              }}
              className="rounded-lg bg-danger px-3 py-1.5 text-xs font-semibold text-danger-contrast"
            >
              {t('workout.discard')}
            </button>
          </div>
        </div>
      )}

      {confirmMode === 'finish-empty' && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-border bg-warning-soft px-3 py-2.5">
          <p className="text-xs font-medium text-warning">{t('workout.confirmFinishEmpty')}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmMode(null)}
              className="rounded-lg bg-surface px-3 py-1.5 text-xs font-semibold text-secondary hover:text-primary"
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
              className="rounded-lg bg-accent px-3 py-1.5 text-xs font-bold text-accent-contrast"
            >
              {t('workout.finish')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
