import Dexie, { type Table } from 'dexie';
import type {
  BodyMetric,
  Exercise,
  Routine,
  RoutineDay,
  RoutineExercise,
  WorkoutSession,
  WorkoutSet,
} from '../domain/types';

export class WinpronexDatabase extends Dexie {
  exercises!: Table<Exercise, string>;
  routines!: Table<Routine, string>;
  routine_days!: Table<RoutineDay, string>;
  routine_exercises!: Table<RoutineExercise, string>;
  workout_sessions!: Table<WorkoutSession, string>;
  workout_sets!: Table<WorkoutSet, string>;
  body_metrics!: Table<BodyMetric, string>;

  constructor(name = 'WinpronexDB') {
    super(name);
    this.version(1).stores({
      exercises: 'id, user_id, i18n_key, muscle_group, type, is_custom, deleted_at, sync_status',
      routines: 'id, user_id, deleted_at, sync_status',
      routine_days: 'id, user_id, routine_id, order_index, deleted_at, sync_status',
      routine_exercises: 'id, user_id, routine_day_id, exercise_id, order_index, deleted_at, sync_status',
      workout_sessions: 'id, user_id, routine_day_id, started_at, finished_at, deleted_at, sync_status',
      workout_sets: 'id, user_id, session_id, exercise_id, set_number, completed, deleted_at, sync_status',
      body_metrics: 'id, user_id, recorded_at, deleted_at, sync_status',
    });
  }
}

export const db = new WinpronexDatabase();
