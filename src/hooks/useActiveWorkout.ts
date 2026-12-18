import { useCallback, useEffect, useState } from 'react';
import { sessionsRepository } from '../db/repositories';
import type { ActiveWorkoutState, RoutineDayWithExercises } from '../domain/types';
import {
  buildSaveWorkoutSetsPayload,
  createEmptyDraftSet,
  createInitialWorkoutState,
  validateDraftSetForCompletion,
} from '../domain/workoutLogic';

export type DraftSetField = 'weightInput' | 'repsInput' | 'durationInput';

export function useActiveWorkout() {
  const [workout, setWorkout] = useState<ActiveWorkoutState | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [validationError, setValidationError] = useState<{
    setKey: string;
    errorKey: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!workout) return;
    setNowMs(Date.now());
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [workout !== null]);

  const startWorkout = useCallback(async (day: RoutineDayWithExercises) => {
    const exerciseIds = day.exercises.map((item) => item.exercise.id);
    const previousByExercise = await sessionsRepository.getPreviousSetsForExercises(exerciseIds);
    const startMs = Date.now();
    setNowMs(startMs);
    setValidationError(null);
    setWorkout(createInitialWorkoutState(day, previousByExercise, startMs));
  }, []);

  const updateSetField = useCallback(
    (routineExerciseId: string, setKey: string, field: DraftSetField, value: string) => {
      setValidationError((prev) => (prev?.setKey === setKey ? null : prev));
      setWorkout((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          exercises: prev.exercises.map((ex) => {
            if (ex.routine_exercise_id !== routineExerciseId) return ex;
            return {
              ...ex,
              sets: ex.sets.map((s) =>
                s.clientKey === setKey ? { ...s, [field]: value } : s,
              ),
            };
          }),
        };
      });
    },
    [],
  );

  const toggleSetCompleted = useCallback(
    (routineExerciseId: string, setKey: string): boolean => {
      if (!workout) return false;
      const targetExercise = workout.exercises.find(
        (ex) => ex.routine_exercise_id === routineExerciseId,
      );
      const targetSet = targetExercise?.sets.find((s) => s.clientKey === setKey);
      if (!targetExercise || !targetSet) return false;

      if (targetSet.completed) {
        setValidationError((prev) => (prev?.setKey === setKey ? null : prev));
        setWorkout((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            exercises: prev.exercises.map((ex) => {
              if (ex.routine_exercise_id !== routineExerciseId) return ex;
              return {
                ...ex,
                sets: ex.sets.map((s) =>
                  s.clientKey === setKey
                    ? { ...s, completed: false, completed_at: null }
                    : s,
                ),
              };
            }),
          };
        });
        return true;
      }

      const validation = validateDraftSetForCompletion(targetSet, targetExercise.exercise.type);
      if (!validation.valid && validation.errorKey) {
        setValidationError({ setKey, errorKey: validation.errorKey });
        return false;
      }

      const completedAtMs = Date.now();
      const completedAtIso = new Date(completedAtMs).toISOString();
      setValidationError(null);
      setNowMs(completedAtMs);
      setWorkout((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          restStartedAtMs: completedAtMs,
          exercises: prev.exercises.map((ex) => {
            if (ex.routine_exercise_id !== routineExerciseId) return ex;
            return {
              ...ex,
              sets: ex.sets.map((s) =>
                s.clientKey === setKey
                  ? { ...s, completed: true, completed_at: completedAtIso }
                  : s,
              ),
            };
          }),
        };
      });
      return true;
    },
    [workout],
  );

  const addSet = useCallback((routineExerciseId: string) => {
    setWorkout((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises.map((ex) => {
          if (ex.routine_exercise_id !== routineExerciseId) return ex;
          const nextNumber = ex.sets.length + 1;
          return {
            ...ex,
            sets: [...ex.sets, createEmptyDraftSet(nextNumber)],
          };
        }),
      };
    });
  }, []);

  const removeSet = useCallback((routineExerciseId: string, setKey: string) => {
    setValidationError((prev) => (prev?.setKey === setKey ? null : prev));
    setWorkout((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        exercises: prev.exercises.map((ex) => {
          if (ex.routine_exercise_id !== routineExerciseId) return ex;
          if (ex.sets.length <= 1) return ex;
          const filtered = ex.sets
            .filter((s) => s.clientKey !== setKey)
            .map((s, index) => ({ ...s, set_number: index + 1 }));
          return { ...ex, sets: filtered };
        }),
      };
    });
  }, []);

  const finishWorkout = useCallback(async () => {
    if (!workout || saving) return false;
    setSaving(true);
    try {
      const finishedMs = Date.now();
      const durationSec = Math.max(0, Math.floor((finishedMs - workout.startedAtMs) / 1000));
      const setsPayload = buildSaveWorkoutSetsPayload(workout);

      await sessionsRepository.saveCompletedSession({
        routine_day_id: workout.routineDayId,
        started_at: workout.startedAt,
        finished_at: new Date(finishedMs).toISOString(),
        duration_sec: durationSec,
        sets: setsPayload,
      });

      setWorkout(null);
      setValidationError(null);
      return true;
    } finally {
      setSaving(false);
    }
  }, [workout, saving]);

  const discardWorkout = useCallback(() => {
    setWorkout(null);
    setValidationError(null);
  }, []);

  const globalElapsedSec = workout
    ? Math.max(0, Math.floor((nowMs - workout.startedAtMs) / 1000))
    : 0;

  const restElapsedSec =
    workout && workout.restStartedAtMs !== null
      ? Math.max(0, Math.floor((nowMs - workout.restStartedAtMs) / 1000))
      : null;

  return {
    workout,
    globalElapsedSec,
    restElapsedSec,
    validationError,
    saving,
    startWorkout,
    updateSetField,
    toggleSetCompleted,
    addSet,
    removeSet,
    finishWorkout,
    discardWorkout,
  };
}
