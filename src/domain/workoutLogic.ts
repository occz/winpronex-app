import type { TFunction } from 'i18next';
import type { SaveWorkoutSetInput } from '../db/repositories/sessionsRepository';
import { getExerciseDisplayName } from './exerciseDisplay';
import {
  CALORIE_CALCULATION_VERSION,
  DEFAULT_BODY_WEIGHT_KG,
  calculateEpley1RM,
  calculateExerciseLiveProjection,
  calculateSessionLiveProjection,
  evaluateSetCalories,
  getBestExercise1RM,
  getBestExerciseDurationSec,
  resolveBodyWeightSnapshot,
  roundToOneDecimal,
  type CompletedSetSnapshot,
} from './formulas';
import type {
  ActiveWorkoutState,
  CompletedExerciseSummary,
  DraftWorkoutExercise,
  DraftWorkoutSet,
  ExerciseLiveProjection,
  ExercisePersonalRecord,
  ExerciseType,
  OneRmReference,
  PreviousDaySessionSummary,
  PreviousExerciseStats,
  PreviousSetReference,
  RoutineDayWithExercises,
  SessionLiveProjection,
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

    if (
      reps === null ||
      Number.isNaN(reps) ||
      reps <= 0 ||
      !Number.isInteger(reps) ||
      hasInvalidWeight
    ) {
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

export interface InitialWorkoutContext {
  bodyWeightSnapshot?: number;
  previousStatsByExercise?: Record<string, PreviousExerciseStats | null>;
  previousDaySession?: PreviousDaySessionSummary | null;
  oneRmByExercise?: Record<string, OneRmReference | null>;
}

export function createInitialWorkoutState(
  day: RoutineDayWithExercises,
  previousByExercise: Record<string, Record<number, PreviousSetReference>>,
  nowMs: number = Date.now(),
  context: InitialWorkoutContext = {},
): ActiveWorkoutState {
  const bodyWeightSnapshot = resolveBodyWeightSnapshot(
    context.bodyWeightSnapshot ?? DEFAULT_BODY_WEIGHT_KG,
  );
  const previousStatsByExercise = context.previousStatsByExercise ?? {};
  const oneRmByExercise = context.oneRmByExercise ?? {};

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
      previousStats: previousStatsByExercise[item.exercise.id] ?? null,
      oneRmReference: oneRmByExercise[item.exercise.id] ?? null,
    };
  });

  return {
    routineDayId: day.id,
    routineDayName: day.name,
    startedAt: new Date(nowMs).toISOString(),
    startedAtMs: nowMs,
    restStartedAtMs: null,
    bodyWeightSnapshot,
    previousDaySession: context.previousDaySession ?? null,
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

export interface ComputedWorkoutMetrics {
  totalCalories: number;
  sessionProjection: SessionLiveProjection;
  exerciseProjections: Record<string, ExerciseLiveProjection>;
  setsPayload: SaveWorkoutSetInput[];
  exerciseSummaries: CompletedExerciseSummary[];
}

export function computeWorkoutMetrics(
  workout: ActiveWorkoutState,
  elapsedSec: number,
): ComputedWorkoutMetrics {
  const bodyWeightSnapshot = resolveBodyWeightSnapshot(workout.bodyWeightSnapshot);

  const setsPayload: SaveWorkoutSetInput[] = [];
  const exerciseProjections: Record<string, ExerciseLiveProjection> = {};
  const exerciseSummaries: CompletedExerciseSummary[] = [];

  let totalCalories = 0;
  let totalCompletedSets = 0;
  let totalCompletedReps = 0;

  for (const item of workout.exercises) {
    const snapshots: CompletedSetSnapshot[] = [];
    let exerciseCalories = 0;
    let exerciseCompletedSetsCount = 0;

    for (const set of item.sets) {
      const validation = validateDraftSetForCompletion(set, item.exercise.type);
      if (set.completed && validation.valid) {
        const estimated1rm = calculateEpley1RM({
          type: item.exercise.type,
          weight_kg: validation.parsedWeightKg,
          reps: validation.parsedReps,
          body_weight_snapshot: bodyWeightSnapshot,
        });
        const calorieEval = evaluateSetCalories({
          exercise_id: item.exercise.id,
          type: item.exercise.type,
          met: item.exercise.met,
          i18n_key: item.exercise.i18n_key,
          calorie_family: item.exercise.calorie_family,
          load_unit: item.exercise.load_unit,
          variant_key: item.exercise.variant_key,
          body_weight_snapshot: bodyWeightSnapshot,
          weight_kg: validation.parsedWeightKg,
          reps: validation.parsedReps,
          duration_sec: validation.parsedDurationSec,
          one_rm_reference: item.oneRmReference ?? null,
        });
        const calories = calorieEval.calories;

        snapshots.push({
          completed: true,
          weight_kg: validation.parsedWeightKg,
          reps: validation.parsedReps,
          duration_sec: validation.parsedDurationSec,
          estimated_1rm: estimated1rm,
          calories,
        });

        setsPayload.push({
          exercise_id: item.exercise.id,
          set_number: set.set_number,
          weight_kg: validation.parsedWeightKg,
          reps: validation.parsedReps,
          duration_sec: validation.parsedDurationSec,
          estimated_1rm: estimated1rm,
          calories,
          calculation_model: calorieEval.calculation_model,
          one_rm_snapshot: calorieEval.one_rm_snapshot,
          estimated_rir_snapshot: calorieEval.estimated_rir_snapshot,
          calculation_version: calorieEval.calculation_version,
          completed: true,
          completed_at: set.completed_at,
        });

        exerciseCalories += calories;
        exerciseCompletedSetsCount += 1;
        totalCalories += calories;
        totalCompletedSets += 1;
        if (validation.parsedReps && validation.parsedReps > 0) {
          totalCompletedReps += validation.parsedReps;
        }
      } else {
        const rawWeight = parseOptionalNumber(set.weightInput);
        const rawReps = parseOptionalNumber(set.repsInput);
        const rawDuration = parseOptionalNumber(set.durationInput);

        snapshots.push({
          completed: false,
          weight_kg: rawWeight !== null && !Number.isNaN(rawWeight) ? rawWeight : null,
          reps: rawReps !== null && !Number.isNaN(rawReps) ? rawReps : null,
          duration_sec: rawDuration !== null && !Number.isNaN(rawDuration) ? rawDuration : null,
          estimated_1rm: null,
          calories: 0,
        });

        setsPayload.push({
          exercise_id: item.exercise.id,
          set_number: set.set_number,
          weight_kg: rawWeight !== null && !Number.isNaN(rawWeight) ? rawWeight : null,
          reps: rawReps !== null && !Number.isNaN(rawReps) ? rawReps : null,
          duration_sec: rawDuration !== null && !Number.isNaN(rawDuration) ? rawDuration : null,
          estimated_1rm: null,
          calories: 0,
          calculation_model: 'legacy',
          one_rm_snapshot: null,
          estimated_rir_snapshot: null,
          calculation_version: CALORIE_CALCULATION_VERSION,
          completed: false,
          completed_at: null,
        });
      }
    }

    exerciseProjections[item.routine_exercise_id] = calculateExerciseLiveProjection({
      exercise: item.exercise,
      bodyWeightSnapshot,
      currentSets: snapshots,
      previousStats: item.previousStats,
    });

    exerciseSummaries.push({
      exercise: item.exercise,
      completedSetsCount: exerciseCompletedSetsCount,
      best1RM: getBestExercise1RM(snapshots, item.exercise.type, bodyWeightSnapshot),
      bestDurationSec:
        item.exercise.type === 'duration' ? getBestExerciseDurationSec(snapshots) : null,
      totalCalories: roundToOneDecimal(exerciseCalories),
    });
  }

  const roundedTotalCalories = roundToOneDecimal(totalCalories);
  const sessionProjection = calculateSessionLiveProjection({
    currentCalories: roundedTotalCalories,
    currentCompletedSetsCount: totalCompletedSets,
    currentCompletedReps: totalCompletedReps,
    elapsedSec,
    previousDaySession: workout.previousDaySession,
  });

  return {
    totalCalories: roundedTotalCalories,
    sessionProjection,
    exerciseProjections,
    setsPayload,
    exerciseSummaries,
  };
}

export function buildSaveWorkoutSetsPayload(
  workout: ActiveWorkoutState,
): SaveWorkoutSetInput[] {
  return computeWorkoutMetrics(workout, 0).setsPayload;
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

export function filterPersonalRecordsByLanguage(
  records: readonly ExercisePersonalRecord[],
  query: string,
  t: TFunction,
): ExercisePersonalRecord[] {
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) {
    return [...records];
  }
  return records.filter((record) => {
    const localizedName = getExerciseDisplayName(record.exercise, t).toLocaleLowerCase();
    const localizedMuscle = t(`muscleGroups.${record.exercise.muscle_group}`).toLocaleLowerCase();
    return localizedName.includes(normalized) || localizedMuscle.includes(normalized);
  });
}

export function formatShortDate(isoDate: string, language: string): string {
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  const parsed = dateOnlyMatch
    ? new Date(Number(dateOnlyMatch[1]), Number(dateOnlyMatch[2]) - 1, Number(dateOnlyMatch[3]))
    : new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  const locale = language.startsWith('en') ? 'en-US' : 'es-AR';
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function formatDateTime(isoDate: string, language: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  const locale = language.startsWith('en') ? 'en-US' : 'es-AR';
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

export const ACTIVE_WORKOUT_DRAFT_STORAGE_KEY = 'winpronex_active_workout_draft_v1';

export function computeElapsedSeconds(startedAtMs: number | null, nowMs: number): number {
  if (startedAtMs === null || !Number.isFinite(startedAtMs) || !Number.isFinite(nowMs)) {
    return 0;
  }
  return Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));
}

export function serializeActiveWorkoutDraft(workout: ActiveWorkoutState): string {
  return JSON.stringify(workout);
}

export function deserializeActiveWorkoutDraft(raw: string | null): ActiveWorkoutState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ActiveWorkoutState>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.routineDayId !== 'string' ||
      typeof parsed.routineDayName !== 'string' ||
      typeof parsed.startedAt !== 'string' ||
      !Array.isArray(parsed.exercises)
    ) {
      return null;
    }

    const parsedStartMs =
      typeof parsed.startedAtMs === 'number' && Number.isFinite(parsed.startedAtMs)
        ? parsed.startedAtMs
        : Date.parse(parsed.startedAt);
    if (!Number.isFinite(parsedStartMs)) {
      return null;
    }

    const restStartedAtMs =
      typeof parsed.restStartedAtMs === 'number' && Number.isFinite(parsed.restStartedAtMs)
        ? parsed.restStartedAtMs
        : null;

    for (const ex of parsed.exercises) {
      if (
        !ex ||
        typeof ex !== 'object' ||
        typeof ex.routine_exercise_id !== 'string' ||
        !ex.exercise ||
        typeof ex.exercise.id !== 'string' ||
        !Array.isArray(ex.sets)
      ) {
        return null;
      }
    }

    return {
      routineDayId: parsed.routineDayId,
      routineDayName: parsed.routineDayName,
      startedAt: parsed.startedAt,
      startedAtMs: parsedStartMs,
      restStartedAtMs,
      bodyWeightSnapshot: resolveBodyWeightSnapshot(parsed.bodyWeightSnapshot),
      previousDaySession: parsed.previousDaySession ?? null,
      exercises: parsed.exercises,
    };
  } catch {
    return null;
  }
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
