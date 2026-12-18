import { useCallback, useEffect, useMemo, useState } from 'react';
import { sessionsRepository } from '../db/repositories';
import type {
  ActiveWorkoutState,
  CompletedWorkoutSummary,
  RoutineDayWithExercises,
} from '../domain/types';
import {
  ACTIVE_WORKOUT_DRAFT_STORAGE_KEY,
  computeElapsedSeconds,
  computeWorkoutMetrics,
  createEmptyDraftSet,
  createInitialWorkoutState,
  deserializeActiveWorkoutDraft,
  serializeActiveWorkoutDraft,
  validateDraftSetForCompletion,
} from '../domain/workoutLogic';
import { useWakeLock } from './useWakeLock';

export type DraftSetField = 'weightInput' | 'repsInput' | 'durationInput';

function loadPersistedDraft(): ActiveWorkoutState | null {
  if (typeof window === 'undefined') return null;
  try {
    return deserializeActiveWorkoutDraft(
      window.localStorage.getItem(ACTIVE_WORKOUT_DRAFT_STORAGE_KEY),
    );
  } catch {
    return null;
  }
}

function savePersistedDraft(workout: ActiveWorkoutState | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (workout) {
      window.localStorage.setItem(
        ACTIVE_WORKOUT_DRAFT_STORAGE_KEY,
        serializeActiveWorkoutDraft(workout),
      );
    } else {
      window.localStorage.removeItem(ACTIVE_WORKOUT_DRAFT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or restricted-mode errors
  }
}

export function useActiveWorkout() {
  const [initialDraft] = useState<ActiveWorkoutState | null>(() => loadPersistedDraft());
  const [workout, setWorkout] = useState<ActiveWorkoutState | null>(initialDraft);
  const [recoveredDraft, setRecoveredDraft] = useState<boolean>(initialDraft !== null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [validationError, setValidationError] = useState<{
    setKey: string;
    errorKey: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [lastCompletedSummary, setLastCompletedSummary] =
    useState<CompletedWorkoutSummary | null>(null);

  // Keep screen awake during active sessions when supported
  useWakeLock(workout !== null);

  // Persist active workout draft so mobile tab suspension or page reload never loses progress
  useEffect(() => {
    savePersistedDraft(workout);
  }, [workout]);

  // Refresh clock every second AND immediately on tab visibility / focus return
  useEffect(() => {
    if (!workout) return;
    const syncNow = () => setNowMs(Date.now());
    syncNow();
    const intervalId = window.setInterval(syncNow, 1000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncNow();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', syncNow);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', syncNow);
    };
  }, [workout !== null]);

  const refreshBodyWeightSnapshot = useCallback(async () => {
    try {
      const latestWeight = await sessionsRepository.getLatestBodyWeightSnapshot();
      setWorkout((prev) => {
        if (!prev || prev.bodyWeightSnapshot === latestWeight) return prev;
        return {
          ...prev,
          bodyWeightSnapshot: latestWeight,
        };
      });
    } catch {
      // Ignore transient IndexedDB closure errors on unmount or reset
    }
  }, []);

  // Refresh body weight snapshot when recovering a persisted draft on mount
  useEffect(() => {
    if (initialDraft) {
      void refreshBodyWeightSnapshot();
    }
  }, [initialDraft, refreshBodyWeightSnapshot]);

  const startWorkout = useCallback(async (day: RoutineDayWithExercises) => {
    const exerciseIds = day.exercises.map((item) => item.exercise.id);
    const [
      bodyWeightSnapshot,
      previousByExercise,
      previousStatsByExercise,
      previousDaySession,
      oneRmByExercise,
    ] = await Promise.all([
      sessionsRepository.getLatestBodyWeightSnapshot(),
      sessionsRepository.getPreviousSetsForExercises(exerciseIds),
      sessionsRepository.getPreviousExerciseStats(exerciseIds),
      sessionsRepository.getLastCompletedSessionSummaryForDay(day.id),
      sessionsRepository.getValidOneRmByExercise(exerciseIds),
    ]);

    const startMs = Date.now();
    setNowMs(startMs);
    setValidationError(null);
    setLastCompletedSummary(null);
    setRecoveredDraft(false);
    setWorkout(
      createInitialWorkoutState(day, previousByExercise, startMs, {
        bodyWeightSnapshot,
        previousStatsByExercise,
        previousDaySession,
        oneRmByExercise,
      }),
    );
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
      const finishedIso = new Date(finishedMs).toISOString();
      const durationSec = computeElapsedSeconds(workout.startedAtMs, finishedMs);
      const latestWeight = await sessionsRepository.getLatestBodyWeightSnapshot();
      const effectiveWorkout =
        workout.bodyWeightSnapshot === latestWeight
          ? workout
          : { ...workout, bodyWeightSnapshot: latestWeight };
      const metrics = computeWorkoutMetrics(effectiveWorkout, durationSec);

      const saved = await sessionsRepository.saveCompletedSession({
        routine_day_id: effectiveWorkout.routineDayId,
        started_at: effectiveWorkout.startedAt,
        finished_at: finishedIso,
        duration_sec: durationSec,
        total_calories: metrics.totalCalories,
        body_weight_snapshot: effectiveWorkout.bodyWeightSnapshot,
        sets: metrics.setsPayload,
      });

      setLastCompletedSummary({
        sessionId: saved.session.id,
        routineDayName: effectiveWorkout.routineDayName,
        finishedAt: finishedIso,
        durationSec,
        totalCalories: saved.session.total_calories,
        bodyWeightSnapshot: saved.session.body_weight_snapshot,
        exercises: metrics.exerciseSummaries,
      });

      setWorkout(null);
      setRecoveredDraft(false);
      setValidationError(null);
      return true;
    } finally {
      setSaving(false);
    }
  }, [workout, saving]);

  const discardWorkout = useCallback(() => {
    setWorkout(null);
    setRecoveredDraft(false);
    setValidationError(null);
  }, []);

  const dismissSummary = useCallback(() => {
    setLastCompletedSummary(null);
  }, []);

  const acknowledgeRecovery = useCallback(() => {
    setRecoveredDraft(false);
  }, []);

  const globalElapsedSec = workout ? computeElapsedSeconds(workout.startedAtMs, nowMs) : 0;

  const restElapsedSec =
    workout && workout.restStartedAtMs !== null
      ? computeElapsedSeconds(workout.restStartedAtMs, nowMs)
      : null;

  const liveMetrics = useMemo(() => {
    if (!workout) return null;
    return computeWorkoutMetrics(workout, globalElapsedSec);
  }, [workout, globalElapsedSec]);

  return {
    workout,
    recoveredDraft,
    globalElapsedSec,
    restElapsedSec,
    liveMetrics,
    validationError,
    saving,
    lastCompletedSummary,
    startWorkout,
    refreshBodyWeightSnapshot,
    updateSetField,
    toggleSetCompleted,
    addSet,
    removeSet,
    finishWorkout,
    discardWorkout,
    dismissSummary,
    acknowledgeRecovery,
  };
}
