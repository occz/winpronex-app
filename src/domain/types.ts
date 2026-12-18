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
}

export interface ActiveWorkoutState {
  routineDayId: string;
  routineDayName: string;
  startedAt: string;
  startedAtMs: number;
  restStartedAtMs: number | null;
  exercises: DraftWorkoutExercise[];
}

export type AppTab = 'routines' | 'records' | 'profile';
