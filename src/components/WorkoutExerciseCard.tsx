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
    <section className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
      <div className="mb-3 space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-sky-400">
              {getExerciseDisplayName(exercise, t)}
            </h2>
            <p className="text-xs text-slate-400">
              {t(`muscleGroups.${exercise.muscle_group}`)} · {t(`exerciseTypes.${exercise.type}`)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {previousStats ? (
              <>
                {isDuration && previousStats.lastBestDurationSec !== null && (
                  <span className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-0.5 font-medium text-slate-200">
                    {t('workout.lastBestDurationLabel', {
                      seconds: previousStats.lastBestDurationSec,
                    })}
                  </span>
                )}
                {!isDuration && previousStats.last1RM !== null && (
                  <span className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-0.5 font-medium text-slate-200">
                    {t('workout.lastOneRmLabel', { value: previousStats.last1RM })}
                  </span>
                )}
                {previousStats.lastCalories > 0 && (
                  <span className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-0.5 font-medium text-slate-300">
                    {t('workout.lastCaloriesLabel', { kcal: previousStats.lastCalories })}
                  </span>
                )}
              </>
            ) : (
              <span className="rounded-lg border border-slate-800 bg-slate-950/70 px-2 py-0.5 text-slate-400">
                {t('workout.firstTimeExercise')}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-1.5 text-xs">
          <span className="font-medium text-slate-300">
            {t('workout.exerciseCurrentCalories', { kcal: projection.currentCalories })}
          </span>

          {projection.hasHistory && (
            projection.targetReached ? (
              <span className="font-semibold text-emerald-400">
                {t('workout.exerciseTargetReached')}
              </span>
            ) : isDuration ? (
              <span className="text-sky-300">
                {t('workout.exerciseRemainingDuration', {
                  seconds: projection.estimatedDurationSecRemaining,
                  sets: projection.estimatedSetsRemaining,
                })}
              </span>
            ) : (
              <span className="text-sky-300">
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
            <tr className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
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
              <th className="w-16 pb-1 text-center">{t('workout.colDone')}</th>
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
                      set.completed ? 'bg-emerald-500/12' : 'bg-slate-950/60'
                    }`}
                  >
                    <td className="rounded-l-xl py-2 text-center font-semibold text-slate-300">
                      {set.set_number}
                    </td>

                    <td className="px-2 py-2 text-center text-xs text-slate-400">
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
                          className={`w-full rounded-lg border px-2 py-1.5 text-center text-sm font-semibold text-slate-100 placeholder:text-slate-600 focus:outline-none ${
                            rowHasError
                              ? 'border-rose-500 bg-rose-500/10'
                              : set.completed
                                ? 'border-emerald-500/40 bg-emerald-950/30'
                                : 'border-slate-700 bg-slate-900 focus:border-sky-500'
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
                            className={`w-full rounded-lg border px-2 py-1.5 text-center text-sm font-semibold text-slate-100 placeholder:text-slate-600 focus:outline-none ${
                              rowHasError && !isBodyweight
                                ? 'border-rose-500 bg-rose-500/10'
                                : set.completed
                                  ? 'border-emerald-500/40 bg-emerald-950/30'
                                  : 'border-slate-700 bg-slate-900 focus:border-sky-500'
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
                            className={`w-full rounded-lg border px-2 py-1.5 text-center text-sm font-semibold text-slate-100 placeholder:text-slate-600 focus:outline-none ${
                              rowHasError
                                ? 'border-rose-500 bg-rose-500/10'
                                : set.completed
                                  ? 'border-emerald-500/40 bg-emerald-950/30'
                                  : 'border-slate-700 bg-slate-900 focus:border-sky-500'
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
                          className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                            set.completed
                              ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                              : 'border-slate-700 bg-slate-800 text-slate-300 hover:border-sky-500 hover:text-sky-400'
                          }`}
                        >
                          <CheckIcon className="h-4 w-4" />
                        </button>

                        {sets.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onRemoveSet(item.routine_exercise_id, set.clientKey)}
                            aria-label={`${t('workout.removeSet')} ${set.set_number}`}
                            className="flex h-7 w-6 items-center justify-center rounded text-slate-500 hover:text-rose-400"
                          >
                            <CloseIcon className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>

                  {rowHasError && validationError && (
                    <tr>
                      <td colSpan={colSpan} className="px-2 pb-1 text-xs text-rose-400">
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
        className="mt-2 w-full rounded-xl border border-dashed border-slate-700 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-sky-500/60 hover:text-sky-400"
      >
        {t('workout.addSet')}
      </button>
    </section>
  );
}
