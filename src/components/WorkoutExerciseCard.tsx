import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { getExerciseDisplayName } from '../domain/exerciseDisplay';
import type { DraftWorkoutExercise, ExerciseLiveProjection } from '../domain/types';
import { formatPreviousSetReference } from '../domain/workoutLogic';
import type { DraftSetField } from '../hooks/useActiveWorkout';
import { CheckIcon, CloseIcon } from './Icons';

interface WorkoutExerciseCardProps {
  item: DraftWorkoutExercise;
  projection: ExerciseLiveProjection;
  validationError: { setKey: string; errorKey: string } | null;
  onUpdateField: (
    routineExerciseId: string,
    setKey: string,
    field: DraftSetField,
    value: string,
  ) => void;
  onToggleComplete: (routineExerciseId: string, setKey: string) => void;
  onAddSet: (routineExerciseId: string) => void;
  onRemoveSet: (routineExerciseId: string, setKey: string) => void;
}

export function WorkoutExerciseCard({
  item,
  projection,
  validationError,
  onUpdateField,
  onToggleComplete,
  onAddSet,
  onRemoveSet,
}: WorkoutExerciseCardProps) {
  const { t } = useTranslation();
  const { exercise, sets, previousSetsByNumber, previousStats } = item;
  const isDuration = exercise.type === 'duration';
  const isBodyweight = exercise.type === 'bodyweight';

  return (
    <section className="rounded-2xl border border-subtle bg-surface p-4 shadow-xs">
      <div className="mb-3 space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-accent">
              {getExerciseDisplayName(exercise, t)}
            </h2>
            <p className="text-xs text-muted">
              {t(`muscleGroups.${exercise.muscle_group}`)} · {t(`exerciseTypes.${exercise.type}`)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
            {previousStats ? (
              <>
                {isDuration && previousStats.lastBestDurationSec !== null && (
                  <span className="rounded-lg border border-subtle bg-input px-2 py-0.5 font-semibold text-primary">
                    {t('workout.lastBestDurationLabel', {
                      seconds: previousStats.lastBestDurationSec,
                    })}
                  </span>
                )}
                {!isDuration && previousStats.last1RM !== null && (
                  <span className="rounded-lg border border-subtle bg-input px-2 py-0.5 font-semibold text-primary">
                    {t('workout.lastOneRmLabel', { value: previousStats.last1RM })}
                  </span>
                )}
                {previousStats.lastCalories > 0 && (
                  <span className="rounded-lg border border-subtle bg-input px-2 py-0.5 font-medium text-secondary">
                    {t('workout.lastCaloriesLabel', { kcal: previousStats.lastCalories })}
                  </span>
                )}
              </>
            ) : (
              <span className="rounded-lg border border-subtle bg-input px-2 py-0.5 text-muted">
                {t('workout.firstTimeExercise')}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle/80 bg-input px-3 py-1.5 text-xs tabular-nums">
          <span className="font-semibold text-secondary">
            {t('workout.exerciseCurrentCalories', { kcal: projection.currentCalories })}
          </span>

          {projection.hasHistory && (
            projection.targetReached ? (
              <span className="font-semibold text-success">
                {t('workout.exerciseTargetReached')}
              </span>
            ) : isDuration ? (
              <span className="font-medium text-accent">
                {t('workout.exerciseRemainingDuration', {
                  seconds: projection.estimatedDurationSecRemaining,
                  sets: projection.estimatedSetsRemaining,
                })}
              </span>
            ) : (
              <span className="font-medium text-accent">
                {t('workout.exerciseRemainingSetsReps', {
                  sets: projection.estimatedSetsRemaining,
                  reps: projection.estimatedRepsRemaining,
                })}
              </span>
            )
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-y-1.5 text-sm">
          <thead>
            <tr className="text-[11px] font-semibold uppercase tracking-wide text-muted">
              <th className="w-10 pb-1 text-center">{t('workout.colSet')}</th>
              <th className="pb-1 text-center">{t('workout.colPrevious')}</th>
              {isDuration ? (
                <th className="w-28 pb-1 text-center">{t('workout.colTimeSec')}</th>
              ) : (
                <>
                  <th className="w-20 pb-1 text-center">
                    {isBodyweight ? t('workout.colExtraKg') : t('workout.colKg')}
                  </th>
                  <th className="w-20 pb-1 text-center">{t('workout.colReps')}</th>
                </>
              )}
              <th className="w-20 pb-1 text-center">{t('workout.colDone')}</th>
            </tr>
          </thead>
          <tbody>
            {sets.map((set) => {
              const previousText = formatPreviousSetReference(
                previousSetsByNumber[set.set_number],
                exercise.type,
                t,
              );
              const rowHasError = validationError?.setKey === set.clientKey;
              const colSpan = isDuration ? 4 : 5;

              return (
                <Fragment key={set.clientKey}>
                  <tr
                    className={`rounded-xl transition-colors ${
                      set.completed ? 'bg-success-soft' : 'bg-input'
                    }`}
                  >
                    <td className="rounded-l-xl py-2 text-center font-bold tabular-nums text-secondary">
                      {set.set_number}
                    </td>

                    <td className="px-2 py-2 text-center text-xs tabular-nums text-muted">
                      {previousText}
                    </td>

                    {isDuration ? (
                      <td className="px-1.5 py-1.5">
                        <input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          step="1"
                          value={set.durationInput}
                          onChange={(e) =>
                            onUpdateField(
                              item.routine_exercise_id,
                              set.clientKey,
                              'durationInput',
                              e.target.value,
                            )
                          }
                          aria-label={`${t('workout.colTimeSec')} ${set.set_number}`}
                          placeholder={t('workout.durationPlaceholder')}
                          className={`min-h-[2.375rem] w-full rounded-xl border px-2 py-1.5 text-center text-sm font-semibold tabular-nums text-primary placeholder:text-muted focus:outline-none ${
                            rowHasError
                              ? 'border-danger bg-danger-soft'
                              : set.completed
                                ? 'border-success-border bg-surface/60'
                                : 'border-subtle bg-surface focus:border-accent'
                          }`}
                        />
                      </td>
                    ) : (
                      <>
                        <td className="px-1.5 py-1.5">
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="0.5"
                            value={set.weightInput}
                            onChange={(e) =>
                              onUpdateField(
                                item.routine_exercise_id,
                                set.clientKey,
                                'weightInput',
                                e.target.value,
                              )
                            }
                            aria-label={`${isBodyweight ? t('workout.colExtraKg') : t('workout.colKg')} ${set.set_number}`}
                            placeholder={
                              isBodyweight
                                ? t('workout.optionalWeightPlaceholder')
                                : t('workout.weightPlaceholder')
                            }
                            className={`min-h-[2.375rem] w-full rounded-xl border px-2 py-1.5 text-center text-sm font-semibold tabular-nums text-primary placeholder:text-muted focus:outline-none ${
                              rowHasError && !isBodyweight
                                ? 'border-danger bg-danger-soft'
                                : set.completed
                                  ? 'border-success-border bg-surface/60'
                                  : 'border-subtle bg-surface focus:border-accent'
                            }`}
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <input
                            type="number"
                            inputMode="numeric"
                            min="0"
                            step="1"
                            value={set.repsInput}
                            onChange={(e) =>
                              onUpdateField(
                                item.routine_exercise_id,
                                set.clientKey,
                                'repsInput',
                                e.target.value,
                              )
                            }
                            aria-label={`${t('workout.colReps')} ${set.set_number}`}
                            placeholder={t('workout.repsPlaceholder')}
                            className={`min-h-[2.375rem] w-full rounded-xl border px-2 py-1.5 text-center text-sm font-semibold tabular-nums text-primary placeholder:text-muted focus:outline-none ${
                              rowHasError
                                ? 'border-danger bg-danger-soft'
                                : set.completed
                                  ? 'border-success-border bg-surface/60'
                                  : 'border-subtle bg-surface focus:border-accent'
                            }`}
                          />
                        </td>
                      </>
                    )}

                    <td className="rounded-r-xl px-1.5 py-1.5">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => onToggleComplete(item.routine_exercise_id, set.clientKey)}
                          aria-pressed={set.completed}
                          aria-label={
                            set.completed
                              ? `${t('workout.markIncompleteAria')} ${set.set_number}`
                              : `${t('workout.markCompleteAria')} ${set.set_number}`
                          }
                          className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                            set.completed
                              ? 'border-success bg-success text-success-contrast'
                              : 'border-subtle bg-elevated text-secondary hover:border-accent hover:text-accent'
                          }`}
                        >
                          <CheckIcon className="h-4 w-4" />
                        </button>

                        {sets.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onRemoveSet(item.routine_exercise_id, set.clientKey)}
                            aria-label={`${t('workout.removeSet')} ${set.set_number}`}
                            className="flex h-8 w-7 items-center justify-center rounded-lg text-muted hover:text-danger"
                          >
                            <CloseIcon className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>

                  {rowHasError && validationError && (
                    <tr>
                      <td colSpan={colSpan} className="px-2 pb-1 text-xs font-medium text-danger">
                        {t(validationError.errorKey)}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <button
        type="button"
        onClick={() => onAddSet(item.routine_exercise_id)}
        className="mt-2.5 min-h-[2.5rem] w-full rounded-xl border border-dashed border-subtle py-2 text-xs font-semibold text-secondary transition-colors hover:border-accent hover:text-accent"
      >
        {t('workout.addSet')}
      </button>
    </section>
  );
}
