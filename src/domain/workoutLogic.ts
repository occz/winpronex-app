import type { TFunction } from 'i18next';
import type { SaveWorkoutSetInput } from '../db/repositories/sessionsRepository';
import type {
  ActiveWorkoutState,
  DraftWorkoutExercise,
  DraftWorkoutSet,
  ExerciseType,
  PreviousSetReference,
  RoutineDayWithExercises,
} from './types';

export interface SetValidationResult {
  valid: boolean;
  errorKey: string | null;
  parsedWeightKg: number | null;
  parsedReps: number | null;
  parsedDurationSec: number | null;
}

function parseOptionalNumber(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (normalized === '') {
    return null;
  }
  const value = Number(normalized);
  if (!Number.isFinite(value)) {
    return Number.NaN;
  }
  return value;
}

export function validateDraftSetForCompletion(
  set: DraftWorkoutSet,
  exerciseType: ExerciseType,
): SetValidationResult {
  if (exerciseType === 'duration') {
    const duration = parseOptionalNumber(set.durationInput);
    if (duration === null || Number.isNaN(duration) || duration <= 0) {
      return {
        valid: false,
        errorKey: 'workout.validationDuration',
        parsedWeightKg: null,
        parsedReps: null,
        parsedDurationSec: null,
      };
    }
    return {
      valid: true,
      errorKey: null,
      parsedWeightKg: null,
      parsedReps: null,
      parsedDurationSec: Math.round(duration),
    };
  }

  if (exerciseType === 'bodyweight') {
    const reps = parseOptionalNumber(set.repsInput);
    const extraWeight = parseOptionalNumber(set.weightInput);
    const hasInvalidWeight =
      extraWeight !== null && (Number.isNaN(extraWeight) || extraWeight < 0);

    if (reps === null || Number.isNaN(reps) || reps <= 0 || !Number.isInteger(reps) || hasInvalidWeight) {
      return {
        valid: false,
        errorKey: 'workout.validationBodyweight',
        parsedWeightKg: null,
        parsedReps: null,
        parsedDurationSec: null,
      };
    }

    return {
      valid: true,
      errorKey: null,
      parsedWeightKg: extraWeight && extraWeight > 0 ? extraWeight : null,
      parsedReps: reps,
      parsedDurationSec: null,
    };
  }

  // weight_reps
  const weight = parseOptionalNumber(set.weightInput);
  const reps = parseOptionalNumber(set.repsInput);

  if (
    weight === null ||
    Number.isNaN(weight) ||
    weight < 0 ||
    reps === null ||
    Number.isNaN(reps) ||
    reps <= 0 ||
    !Number.isInteger(reps)
  ) {
    return {
      valid: false,
      errorKey: 'workout.validationWeightReps',
      parsedWeightKg: null,
      parsedReps: null,
      parsedDurationSec: null,
    };
  }

  return {
    valid: true,
    errorKey: null,
    parsedWeightKg: weight,
    parsedReps: reps,
    parsedDurationSec: null,
  };
}

export function formatElapsedTime(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatPreviousSetReference(
  previous: PreviousSetReference | undefined,
  exerciseType: ExerciseType,
  t: TFunction,
): string {
  if (!previous) {
    return t('workout.noPrevious');
  }

  if (exerciseType === 'duration') {
    if (previous.duration_sec === null || previous.duration_sec <= 0) {
      return t('workout.noPrevious');
    }
    return t('workout.previousDuration', { seconds: previous.duration_sec });
  }

  if (exerciseType === 'bodyweight') {
    if (previous.reps === null || previous.reps <= 0) {
      return t('workout.noPrevious');
    }
    if (previous.weight_kg !== null && previous.weight_kg > 0) {
      return t('workout.previousBodyweightWeighted', {
        weight: previous.weight_kg,
        reps: previous.reps,
      });
    }
    return t('workout.previousBodyweightOnly', { reps: previous.reps });
  }

  if (previous.weight_kg === null || previous.reps === null) {
    return t('workout.noPrevious');
  }
  return t('workout.previousWeightReps', {
    weight: previous.weight_kg,
    reps: previous.reps,
  });
}

export function createInitialWorkoutState(
  day: RoutineDayWithExercises,
  previousByExercise: Record<string, Record<number, PreviousSetReference>>,
  nowMs: number = Date.now(),
): ActiveWorkoutState {
  const exercises: DraftWorkoutExercise[] = day.exercises.map((item) => {
    const count = Math.max(1, item.target_sets);
    const sets: DraftWorkoutSet[] = Array.from({ length: count }, (_, idx) => ({
      clientKey: crypto.randomUUID(),
      set_number: idx + 1,
      weightInput: '',
      repsInput: '',
      durationInput: '',
      completed: false,
      completed_at: null,
    }));

    return {
      routine_exercise_id: item.id,
      exercise: item.exercise,
      sets,
      previousSetsByNumber: previousByExercise[item.exercise.id] ?? {},
    };
  });

  return {
    routineDayId: day.id,
    routineDayName: day.name,
    startedAt: new Date(nowMs).toISOString(),
    startedAtMs: nowMs,
    restStartedAtMs: null,
    exercises,
  };
}

export function createEmptyDraftSet(setNumber: number): DraftWorkoutSet {
  return {
    clientKey: crypto.randomUUID(),
    set_number: setNumber,
    weightInput: '',
    repsInput: '',
    durationInput: '',
    completed: false,
    completed_at: null,
  };
}

export function buildSaveWorkoutSetsPayload(
  workout: ActiveWorkoutState,
): SaveWorkoutSetInput[] {
  const payload: SaveWorkoutSetInput[] = [];

  for (const item of workout.exercises) {
    for (const set of item.sets) {
      const validation = validateDraftSetForCompletion(set, item.exercise.type);
      if (set.completed && validation.valid) {
        payload.push({
          exercise_id: item.exercise.id,
          set_number: set.set_number,
          weight_kg: validation.parsedWeightKg,
          reps: validation.parsedReps,
          duration_sec: validation.parsedDurationSec,
          completed: true,
          completed_at: set.completed_at,
        });
      } else {
        const rawWeight = parseOptionalNumber(set.weightInput);
        const rawReps = parseOptionalNumber(set.repsInput);
        const rawDuration = parseOptionalNumber(set.durationInput);
        payload.push({
          exercise_id: item.exercise.id,
          set_number: set.set_number,
          weight_kg: rawWeight !== null && !Number.isNaN(rawWeight) ? rawWeight : null,
          reps: rawReps !== null && !Number.isNaN(rawReps) ? rawReps : null,
          duration_sec: rawDuration !== null && !Number.isNaN(rawDuration) ? rawDuration : null,
          completed: false,
          completed_at: null,
        });
      }
    }
  }

  return payload;
}

export function countWorkoutSetsProgress(workout: ActiveWorkoutState): {
  done: number;
  total: number;
} {
  let done = 0;
  let total = 0;
  for (const item of workout.exercises) {
    for (const set of item.sets) {
      total += 1;
      if (set.completed) {
        done += 1;
      }
    }
  }
  return { done, total };
}

export const MIN_TARGET_SETS = 1;
export const MAX_TARGET_SETS = 20;

export function clampTargetSets(sets: number): number {
  return Math.max(MIN_TARGET_SETS, Math.min(MAX_TARGET_SETS, Math.floor(sets)));
}

export function suggestNextDayName(existingCount: number, prefix: string): string {
  const letter = String.fromCharCode(65 + (existingCount % 26));
  return `${prefix} ${letter}`;
}
