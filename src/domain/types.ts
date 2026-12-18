export type SyncStatus = 'pending' | 'synced';

export interface BaseEntity {
  id: string;
  user_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  sync_status: SyncStatus;
}

export type ExerciseType = 'weight_reps' | 'bodyweight' | 'duration';

export type CalorieCalculationModel = 'legacy' | 'one_rm_estimated';

export type ExerciseCalorieFamily =
  | 'heavy_compound'
  | 'medium_compound'
  | 'accessory_compound'
  | 'isolation';

export type OneRmLoadBasis =
  | 'external_load'
  | 'bodyweight_plus_external'
  | 'weighted_bodyweight_external';

export type LoadUnit = 'kg' | 'lb' | 'stack' | 'other';

export interface OneRmReference {
  exercise_id: string;
  value: number;
  exercise_type: ExerciseType;
  load_basis: OneRmLoadBasis;
  unit?: LoadUnit;
  variant_key?: string | null;
  is_valid?: boolean;
  recorded_at?: string;
}

export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'legs'
  | 'glutes'
  | 'calves'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'core'
  | 'full_body';

export interface Exercise extends BaseEntity {
  name: string;
  i18n_key: string | null;
  muscle_group: MuscleGroup;
  type: ExerciseType;
  met: number;
  sec_per_rep: number;
  is_custom: boolean;
  calorie_family?: ExerciseCalorieFamily;
  load_unit?: LoadUnit;
  variant_key?: string | null;
}

export interface Routine extends BaseEntity {
  name: string;
}

export interface RoutineDay extends BaseEntity {
  routine_id: string;
  name: string;
  order_index: number;
}

export interface RoutineExercise extends BaseEntity {
  routine_day_id: string;
  exercise_id: string;
  order_index: number;
  target_sets: number;
}

export interface WorkoutSession extends BaseEntity {
  routine_day_id: string;
  started_at: string;
  finished_at: string | null;
  duration_sec: number;
  total_calories: number;
  body_weight_snapshot: number;
}

export interface WorkoutSet extends BaseEntity {
  session_id: string;
  exercise_id: string;
  set_number: number;
  weight_kg: number | null;
  reps: number | null;
  duration_sec: number | null;
  estimated_1rm: number | null;
  calories: number;
  calculation_model?: CalorieCalculationModel;
  one_rm_snapshot?: number | null;
  estimated_rir_snapshot?: number | null;
  calculation_version?: string;
  completed: boolean;
  completed_at: string | null;
}

export interface BodyMetric extends BaseEntity {
  recorded_at: string;
  weight_kg: number;
  height_cm: number;
  waist_high_cm: number;
  waist_mid_cm: number;
  hip_cm: number;
}

export interface RoutineExerciseWithDetails extends RoutineExercise {
  exercise: Exercise;
}

export interface RoutineDayWithExercises extends RoutineDay {
  exercises: RoutineExerciseWithDetails[];
}

export interface PreviousSetReference {
  set_number: number;
  weight_kg: number | null;
  reps: number | null;
  duration_sec: number | null;
}

export interface PreviousExerciseStats {
  exercise_id: string;
  last1RM: number | null;
  lastBestDurationSec: number | null;
  lastCalories: number;
  completedSetsCount: number;
  totalReps: number;
  totalDurationSec: number;
}

export interface PreviousDaySessionSummary {
  session_id: string;
  finished_at: string;
  total_calories: number;
  duration_sec: number;
  completedSetsCount: number;
  totalReps: number;
  exerciseCount: number;
}

export interface ExerciseLiveProjection {
  currentCalories: number;
  previousCalories: number | null;
  remainingCalories: number;
  targetReached: boolean;
  hasHistory: boolean;
  estimatedSetsRemaining: number;
  estimatedRepsRemaining: number;
  estimatedDurationSecRemaining: number;
  currentBest1RM: number | null;
  currentBestDurationSec: number | null;
}

export interface SessionLiveProjection {
  currentCalories: number;
  previousTotalCalories: number | null;
  remainingCalories: number;
  progressPercent: number;
  targetReached: boolean;
  hasHistory: boolean;
  estimatedExercisesRemaining: number;
  estimatedSetsRemaining: number;
  estimatedRepsRemaining: number;
  estimatedRemainingTimeSec: number;
}

export interface DraftWorkoutSet {
  clientKey: string;
  set_number: number;
  weightInput: string;
  repsInput: string;
  durationInput: string;
  completed: boolean;
  completed_at: string | null;
}

export interface DraftWorkoutExercise {
  routine_exercise_id: string;
  exercise: Exercise;
  sets: DraftWorkoutSet[];
  previousSetsByNumber: Record<number, PreviousSetReference>;
  previousStats: PreviousExerciseStats | null;
  oneRmReference?: OneRmReference | null;
}

export interface ActiveWorkoutState {
  routineDayId: string;
  routineDayName: string;
  startedAt: string;
  startedAtMs: number;
  restStartedAtMs: number | null;
  bodyWeightSnapshot: number;
  previousDaySession: PreviousDaySessionSummary | null;
  exercises: DraftWorkoutExercise[];
}

export interface CompletedExerciseSummary {
  exercise: Exercise;
  completedSetsCount: number;
  best1RM: number | null;
  bestDurationSec: number | null;
  totalCalories: number;
}

export interface CompletedWorkoutSummary {
  sessionId: string;
  routineDayName: string;
  finishedAt: string;
  durationSec: number;
  totalCalories: number;
  bodyWeightSnapshot: number;
  exercises: CompletedExerciseSummary[];
}

export interface SessionHistoryExerciseGroup {
  exercise: Exercise;
  sets: WorkoutSet[];
  best1RM: number | null;
  bestDurationSec: number | null;
  totalCalories: number;
}

export interface SessionHistoryEntry {
  session: WorkoutSession;
  routineDayName: string | null;
  exercises: SessionHistoryExerciseGroup[];
  completedSetsCount: number;
}

export interface RecordValueWithDate {
  value: number;
  date: string;
}

export interface ExercisePersonalRecord {
  exercise: Exercise;
  best1RM: RecordValueWithDate | null;
  maxWeightKg: RecordValueWithDate | null;
  bestSetVolume: RecordValueWithDate | null;
  bestDurationSec: RecordValueWithDate | null;
  totalCompletedSets: number;
}

export type AppTab = 'routines' | 'records' | 'profile' | 'themes';
