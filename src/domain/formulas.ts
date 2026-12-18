import type {
  Exercise,
  ExerciseLiveProjection,
  ExercisePersonalRecord,
  ExerciseType,
  PreviousDaySessionSummary,
  PreviousExerciseStats,
  RecordValueWithDate,
  SessionLiveProjection,
  WorkoutSession,
  WorkoutSet,
} from './types';

export const DEFAULT_BODY_WEIGHT_KG = 75;
export const STABILIZATION_KCAL_COEFF = 0.0012;
export const LOAD_WORK_KCAL_COEFF = 0.018;
export const LOAD_WORK_REFERENCE_MET = 4.5;
export const DEFAULT_REPS_PER_SET = 10;
export const DEFAULT_DURATION_SET_SEC = 45;
export const DEFAULT_REST_BETWEEN_SETS_SEC = 90;

export function roundToOneDecimal(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

export function resolveBodyWeightSnapshot(latestWeightKg: number | null | undefined): number {
  if (typeof latestWeightKg === 'number' && Number.isFinite(latestWeightKg) && latestWeightKg > 0) {
    return latestWeightKg;
  }
  return DEFAULT_BODY_WEIGHT_KG;
}

export function getEffectiveWeightKg(
  type: ExerciseType,
  weightKg: number | null,
  bodyWeightSnapshot: number,
): number | null {
  if (type === 'duration') {
    return null;
  }

  if (type === 'bodyweight') {
    const baseBodyWeight = resolveBodyWeightSnapshot(bodyWeightSnapshot);
    const extraLoad =
      typeof weightKg === 'number' && Number.isFinite(weightKg) && weightKg > 0 ? weightKg : 0;
    return roundToOneDecimal(baseBodyWeight + extraLoad);
  }

  if (typeof weightKg !== 'number' || !Number.isFinite(weightKg) || weightKg < 0) {
    return null;
  }

  return roundToOneDecimal(weightKg);
}

export interface Epley1RMInput {
  type: ExerciseType;
  weight_kg: number | null;
  reps: number | null;
  body_weight_snapshot: number;
}

/**
 * Epley 1RM formula:
 * - reps === 1 -> effectiveWeight (no inflation)
 * - reps > 1   -> effectiveWeight * (1 + reps / 30)
 * - duration   -> null
 */
export function calculateEpley1RM(input: Epley1RMInput): number | null {
  if (input.type === 'duration') {
    return null;
  }

  if (typeof input.reps !== 'number' || !Number.isFinite(input.reps) || input.reps <= 0) {
    return null;
  }

  const effectiveWeight = getEffectiveWeightKg(
    input.type,
    input.weight_kg,
    input.body_weight_snapshot,
  );
  if (effectiveWeight === null || effectiveWeight <= 0) {
    return null;
  }

  if (input.reps === 1) {
    return roundToOneDecimal(effectiveWeight);
  }

  return roundToOneDecimal(effectiveWeight * (1 + input.reps / 30));
}

export interface SetFor1RM {
  completed: boolean;
  weight_kg: number | null;
  reps: number | null;
  estimated_1rm?: number | null;
}

/**
 * Returns the maximum calculated 1RM across all completed sets of an exercise.
 */
export function getBestExercise1RM(
  sets: readonly SetFor1RM[],
  type?: ExerciseType,
  bodyWeightSnapshot: number = DEFAULT_BODY_WEIGHT_KG,
): number | null {
  if (type === 'duration') {
    return null;
  }

  let best: number | null = null;

  for (const set of sets) {
    if (!set.completed) continue;

    let value: number | null = null;
    if (
      typeof set.estimated_1rm === 'number' &&
      Number.isFinite(set.estimated_1rm) &&
      set.estimated_1rm > 0
    ) {
      value = set.estimated_1rm;
    } else if (type) {
      value = calculateEpley1RM({
        type,
        weight_kg: set.weight_kg,
        reps: set.reps,
        body_weight_snapshot: bodyWeightSnapshot,
      });
    }

    if (value !== null && (best === null || value > best)) {
      best = value;
    }
  }

  return best !== null ? roundToOneDecimal(best) : null;
}

export interface SetForDuration {
  completed: boolean;
  duration_sec: number | null;
}

export function getBestExerciseDurationSec(sets: readonly SetForDuration[]): number | null {
  let best: number | null = null;

  for (const set of sets) {
    if (!set.completed) continue;
    if (
      typeof set.duration_sec === 'number' &&
      Number.isFinite(set.duration_sec) &&
      set.duration_sec > 0
    ) {
      const rounded = Math.round(set.duration_sec);
      if (best === null || rounded > best) {
        best = rounded;
      }
    }
  }

  return best;
}

export function calculateKcalPerMin(met: number, bodyWeightSnapshot: number): number {
  const safeMet = Number.isFinite(met) && met > 0 ? met : 0;
  const safeWeight =
    Number.isFinite(bodyWeightSnapshot) && bodyWeightSnapshot > 0 ? bodyWeightSnapshot : 0;
  if (safeMet <= 0 || safeWeight <= 0) {
    return 0;
  }
  return (safeMet * 3.5 * safeWeight) / 200;
}

export interface SetCaloriesInput {
  type: ExerciseType;
  met: number;
  body_weight_snapshot: number;
  weight_kg?: number | null;
  reps: number | null;
  duration_sec: number | null;
}

/**
 * Pure calorie estimation per completed set:
 * - Strength (`weight_reps`, `bodyweight`): independent of elapsed/rest time.
 *   effectiveWeight = weight_kg (weight_reps) | body_weight_snapshot + max(0, weight_kg) (bodyweight)
 *   stabilizationKcal = reps * MET * 0.0012 * body_weight_snapshot
 *   loadKcal          = effectiveWeight * reps * 0.018 * (MET / 4.5)
 *   total             = roundToOneDecimal(stabilizationKcal + loadKcal)
 * - Isometric/Duration (`duration`):
 *   total             = roundToOneDecimal(((MET * 3.5 * body_weight_snapshot) / 200) * (duration_sec / 60))
 */
export function calculateSetCalories(input: SetCaloriesInput): number {
  const met =
    typeof input.met === 'number' && Number.isFinite(input.met) && input.met > 0 ? input.met : 0;
  const bodyWeight =
    typeof input.body_weight_snapshot === 'number' &&
    Number.isFinite(input.body_weight_snapshot) &&
    input.body_weight_snapshot > 0
      ? input.body_weight_snapshot
      : 0;

  if (met <= 0 || bodyWeight <= 0) {
    return 0;
  }

  if (input.type === 'duration') {
    const durationSec =
      typeof input.duration_sec === 'number' &&
      Number.isFinite(input.duration_sec) &&
      input.duration_sec > 0
        ? input.duration_sec
        : 0;
    if (durationSec <= 0) {
      return 0;
    }
    const kcalPerMin = calculateKcalPerMin(met, bodyWeight);
    return roundToOneDecimal(Math.max(0, kcalPerMin * (durationSec / 60)));
  }

  const reps =
    typeof input.reps === 'number' && Number.isFinite(input.reps) && input.reps > 0
      ? input.reps
      : 0;
  if (reps <= 0) {
    return 0;
  }

  const safeWeightKg =
    typeof input.weight_kg === 'number' && Number.isFinite(input.weight_kg) && input.weight_kg > 0
      ? input.weight_kg
      : 0;

  const effectiveWeightKg =
    input.type === 'bodyweight' ? bodyWeight + safeWeightKg : safeWeightKg;

  const stabilizationKcal = reps * met * STABILIZATION_KCAL_COEFF * bodyWeight;
  const loadKcal =
    effectiveWeightKg * reps * LOAD_WORK_KCAL_COEFF * (met / LOAD_WORK_REFERENCE_MET);

  return roundToOneDecimal(Math.max(0, stabilizationKcal + loadKcal));
}

export interface CompletedSetSnapshot {
  completed: boolean;
  weight_kg: number | null;
  reps: number | null;
  duration_sec: number | null;
  estimated_1rm: number | null;
  calories: number;
}

export interface ExerciseProjectionInput {
  exercise: Pick<Exercise, 'type' | 'met'>;
  bodyWeightSnapshot: number;
  currentSets: readonly CompletedSetSnapshot[];
  previousStats: PreviousExerciseStats | null;
}

export function calculateExerciseLiveProjection(
  input: ExerciseProjectionInput,
): ExerciseLiveProjection {
  const { exercise, bodyWeightSnapshot, currentSets, previousStats } = input;
  const completedSets = currentSets.filter((s) => s.completed);

  const currentCalories = roundToOneDecimal(
    completedSets.reduce(
      (sum, set) => sum + (Number.isFinite(set.calories) && set.calories > 0 ? set.calories : 0),
      0,
    ),
  );

  const currentBest1RM = getBestExercise1RM(completedSets, exercise.type, bodyWeightSnapshot);
  const currentBestDurationSec =
    exercise.type === 'duration' ? getBestExerciseDurationSec(completedSets) : null;

  const hasHistory =
    previousStats !== null &&
    Number.isFinite(previousStats.lastCalories) &&
    previousStats.lastCalories > 0;

  if (!hasHistory || !previousStats) {
    return {
      currentCalories,
      previousCalories: null,
      remainingCalories: 0,
      targetReached: false,
      hasHistory: false,
      estimatedSetsRemaining: 0,
      estimatedRepsRemaining: 0,
      estimatedDurationSecRemaining: 0,
      currentBest1RM,
      currentBestDurationSec,
    };
  }

  const previousCalories = roundToOneDecimal(previousStats.lastCalories);
  const remainingCalories = roundToOneDecimal(Math.max(0, previousCalories - currentCalories));
  const targetReached = currentCalories >= previousCalories;

  if (targetReached || remainingCalories <= 0) {
    return {
      currentCalories,
      previousCalories,
      remainingCalories: 0,
      targetReached: true,
      hasHistory: true,
      estimatedSetsRemaining: 0,
      estimatedRepsRemaining: 0,
      estimatedDurationSecRemaining: 0,
      currentBest1RM,
      currentBestDurationSec,
    };
  }

  if (exercise.type === 'duration') {
    const kcalPerMin = calculateKcalPerMin(exercise.met, bodyWeightSnapshot);
    const estimatedDurationSecRemaining =
      kcalPerMin > 0 ? Math.max(1, Math.ceil((remainingCalories / kcalPerMin) * 60)) : 0;

    const currentTotalDuration = completedSets.reduce(
      (sum, s) => sum + (s.duration_sec && s.duration_sec > 0 ? s.duration_sec : 0),
      0,
    );
    const avgSetDurationSec =
      completedSets.length > 0 && currentTotalDuration > 0
        ? currentTotalDuration / completedSets.length
        : previousStats.completedSetsCount > 0 && previousStats.totalDurationSec > 0
          ? previousStats.totalDurationSec / previousStats.completedSetsCount
          : DEFAULT_DURATION_SET_SEC;

    const estimatedSetsRemaining =
      avgSetDurationSec > 0
        ? Math.max(1, Math.ceil(estimatedDurationSecRemaining / avgSetDurationSec))
        : 0;

    return {
      currentCalories,
      previousCalories,
      remainingCalories,
      targetReached: false,
      hasHistory: true,
      estimatedSetsRemaining,
      estimatedRepsRemaining: 0,
      estimatedDurationSecRemaining,
      currentBest1RM,
      currentBestDurationSec,
    };
  }

  const currentTotalReps = completedSets.reduce(
    (sum, s) => sum + (s.reps && s.reps > 0 ? s.reps : 0),
    0,
  );

  const fallbackSetKcal = calculateSetCalories({
    type: exercise.type,
    met: exercise.met,
    body_weight_snapshot: bodyWeightSnapshot,
    weight_kg: null,
    reps: DEFAULT_REPS_PER_SET,
    duration_sec: null,
  });

  const avgKcalPerSet =
    completedSets.length > 0 && currentCalories > 0
      ? currentCalories / completedSets.length
      : previousStats.completedSetsCount > 0
        ? previousCalories / previousStats.completedSetsCount
        : fallbackSetKcal;

  const avgKcalPerRep =
    currentTotalReps > 0 && currentCalories > 0
      ? currentCalories / currentTotalReps
      : previousStats.totalReps > 0
        ? previousCalories / previousStats.totalReps
        : fallbackSetKcal / DEFAULT_REPS_PER_SET;

  const estimatedSetsRemaining =
    avgKcalPerSet > 0 ? Math.max(1, Math.ceil(remainingCalories / avgKcalPerSet)) : 0;
  const estimatedRepsRemaining =
    avgKcalPerRep > 0 ? Math.max(1, Math.ceil(remainingCalories / avgKcalPerRep)) : 0;

  return {
    currentCalories,
    previousCalories,
    remainingCalories,
    targetReached: false,
    hasHistory: true,
    estimatedSetsRemaining,
    estimatedRepsRemaining,
    estimatedDurationSecRemaining: 0,
    currentBest1RM,
    currentBestDurationSec,
  };
}

export interface SessionProjectionInput {
  currentCalories: number;
  currentCompletedSetsCount: number;
  currentCompletedReps: number;
  elapsedSec: number;
  previousDaySession: PreviousDaySessionSummary | null;
}

export function calculateSessionLiveProjection(
  input: SessionProjectionInput,
): SessionLiveProjection {
  const currentCalories = roundToOneDecimal(
    Number.isFinite(input.currentCalories) && input.currentCalories > 0
      ? input.currentCalories
      : 0,
  );
  const prev = input.previousDaySession;

  const hasHistory =
    prev !== null && Number.isFinite(prev.total_calories) && prev.total_calories > 0;

  if (!hasHistory || !prev) {
    return {
      currentCalories,
      previousTotalCalories: null,
      remainingCalories: 0,
      progressPercent: 0,
      targetReached: false,
      hasHistory: false,
      estimatedExercisesRemaining: 0,
      estimatedSetsRemaining: 0,
      estimatedRepsRemaining: 0,
      estimatedRemainingTimeSec: 0,
    };
  }

  const previousTotalCalories = roundToOneDecimal(prev.total_calories);
  const remainingCalories = roundToOneDecimal(
    Math.max(0, previousTotalCalories - currentCalories),
  );
  const targetReached = currentCalories >= previousTotalCalories;
  const progressPercent = targetReached
    ? 100
    : Math.min(100, Math.max(0, Math.round((currentCalories / previousTotalCalories) * 100)));

  if (targetReached || remainingCalories <= 0) {
    return {
      currentCalories,
      previousTotalCalories,
      remainingCalories: 0,
      progressPercent: 100,
      targetReached: true,
      hasHistory: true,
      estimatedExercisesRemaining: 0,
      estimatedSetsRemaining: 0,
      estimatedRepsRemaining: 0,
      estimatedRemainingTimeSec: 0,
    };
  }

  const avgKcalPerSet =
    input.currentCompletedSetsCount > 0 && currentCalories > 0
      ? currentCalories / input.currentCompletedSetsCount
      : prev.completedSetsCount > 0
        ? previousTotalCalories / prev.completedSetsCount
        : 0;

  const avgKcalPerRep =
    input.currentCompletedReps > 0 && currentCalories > 0
      ? currentCalories / input.currentCompletedReps
      : prev.totalReps > 0
        ? previousTotalCalories / prev.totalReps
        : 0;

  const avgKcalPerExercise =
    prev.exerciseCount > 0
      ? previousTotalCalories / prev.exerciseCount
      : avgKcalPerSet > 0
        ? avgKcalPerSet * 3
        : 0;

  const estimatedSetsRemaining =
    avgKcalPerSet > 0 ? Math.max(1, Math.ceil(remainingCalories / avgKcalPerSet)) : 0;
  const estimatedRepsRemaining =
    avgKcalPerRep > 0 ? Math.max(1, Math.ceil(remainingCalories / avgKcalPerRep)) : 0;
  const estimatedExercisesRemaining =
    avgKcalPerExercise > 0 ? Math.max(1, Math.ceil(remainingCalories / avgKcalPerExercise)) : 0;

  // Pace calculation (kcal/sec): prefer observed current pace once enough data exists, else previous session pace
  const safeElapsedSec = Number.isFinite(input.elapsedSec) && input.elapsedSec > 0 ? input.elapsedSec : 0;
  let paceKcalPerSec = 0;

  if (currentCalories > 0 && safeElapsedSec >= 30) {
    paceKcalPerSec = currentCalories / safeElapsedSec;
  } else if (prev.duration_sec > 0) {
    paceKcalPerSec = previousTotalCalories / prev.duration_sec;
  } else if (currentCalories > 0 && safeElapsedSec > 0) {
    paceKcalPerSec = currentCalories / safeElapsedSec;
  }

  const estimatedRemainingTimeSec =
    paceKcalPerSec > 0
      ? Math.max(0, Math.round(remainingCalories / paceKcalPerSec))
      : estimatedSetsRemaining * DEFAULT_REST_BETWEEN_SETS_SEC;

  return {
    currentCalories,
    previousTotalCalories,
    remainingCalories,
    progressPercent,
    targetReached: false,
    hasHistory: true,
    estimatedExercisesRemaining,
    estimatedSetsRemaining,
    estimatedRepsRemaining,
    estimatedRemainingTimeSec,
  };
}

export function calculateSetVolume(
  type: ExerciseType,
  weightKg: number | null,
  reps: number | null,
  bodyWeightSnapshot: number,
): number | null {
  if (type === 'duration') {
    return null;
  }
  if (typeof reps !== 'number' || !Number.isFinite(reps) || reps <= 0) {
    return null;
  }
  const effectiveWeight = getEffectiveWeightKg(type, weightKg, bodyWeightSnapshot);
  if (effectiveWeight === null || effectiveWeight <= 0) {
    return null;
  }
  return roundToOneDecimal(effectiveWeight * reps);
}

function updateRecord(
  current: RecordValueWithDate | null,
  candidateValue: number | null,
  date: string,
): RecordValueWithDate | null {
  if (candidateValue === null || !Number.isFinite(candidateValue) || candidateValue <= 0) {
    return current;
  }
  if (
    current === null ||
    candidateValue > current.value ||
    (candidateValue === current.value && date > current.date)
  ) {
    return { value: roundToOneDecimal(candidateValue), date };
  }
  return current;
}

export function computeExercisePersonalRecords(
  exercises: readonly Exercise[],
  sessions: readonly WorkoutSession[],
  sets: readonly WorkoutSet[],
): ExercisePersonalRecord[] {
  const sessionMap = new Map<string, WorkoutSession>();
  for (const session of sessions) {
    if (session.deleted_at === null && session.finished_at !== null) {
      sessionMap.set(session.id, session);
    }
  }

  const exerciseMap = new Map<string, Exercise>();
  for (const exercise of exercises) {
    if (exercise.deleted_at === null) {
      exerciseMap.set(exercise.id, exercise);
    }
  }

  const grouped = new Map<string, ExercisePersonalRecord>();

  for (const set of sets) {
    if (set.deleted_at !== null || !set.completed) continue;
    const session = sessionMap.get(set.session_id);
    const exercise = exerciseMap.get(set.exercise_id);
    if (!session || !exercise) continue;

    const recordDate = set.completed_at ?? session.finished_at ?? session.started_at;
    const bodyWeight = resolveBodyWeightSnapshot(session.body_weight_snapshot);

    let entry = grouped.get(exercise.id);
    if (!entry) {
      entry = {
        exercise,
        best1RM: null,
        maxWeightKg: null,
        bestSetVolume: null,
        bestDurationSec: null,
        totalCompletedSets: 0,
      };
      grouped.set(exercise.id, entry);
    }

    entry.totalCompletedSets += 1;

    if (exercise.type === 'duration') {
      const durationValue =
        typeof set.duration_sec === 'number' &&
        Number.isFinite(set.duration_sec) &&
        set.duration_sec > 0
          ? Math.round(set.duration_sec)
          : null;
      entry.bestDurationSec = updateRecord(entry.bestDurationSec, durationValue, recordDate);
    } else {
      const oneRm =
        typeof set.estimated_1rm === 'number' &&
        Number.isFinite(set.estimated_1rm) &&
        set.estimated_1rm > 0
          ? set.estimated_1rm
          : calculateEpley1RM({
              type: exercise.type,
              weight_kg: set.weight_kg,
              reps: set.reps,
              body_weight_snapshot: bodyWeight,
            });
      const effectiveWeight = getEffectiveWeightKg(exercise.type, set.weight_kg, bodyWeight);
      const volume = calculateSetVolume(exercise.type, set.weight_kg, set.reps, bodyWeight);

      entry.best1RM = updateRecord(entry.best1RM, oneRm, recordDate);
      entry.maxWeightKg = updateRecord(entry.maxWeightKg, effectiveWeight, recordDate);
      entry.bestSetVolume = updateRecord(entry.bestSetVolume, volume, recordDate);
    }
  }

  return Array.from(grouped.values()).sort(
    (a, b) => b.totalCompletedSets - a.totalCompletedSets,
  );
}
