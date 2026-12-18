import type { PreviousSetReference, WorkoutSession, WorkoutSet } from '../../domain/types';
import { db, type WinpronexDatabase } from '../database';
import { createBaseMetadata } from './base';

export interface SaveWorkoutSetInput {
  exercise_id: string;
  set_number: number;
  weight_kg: number | null;
  reps: number | null;
  duration_sec: number | null;
  completed: boolean;
  completed_at: string | null;
}

export interface SaveCompletedSessionInput {
  routine_day_id: string;
  started_at: string;
  finished_at: string;
  duration_sec: number;
  sets: SaveWorkoutSetInput[];
}

export const sessionsRepository = {
  async saveCompletedSession(
    input: SaveCompletedSessionInput,
    database: WinpronexDatabase = db,
  ): Promise<{ session: WorkoutSession; sets: WorkoutSet[] }> {
    return database.transaction(
      'rw',
      [database.workout_sessions, database.workout_sets, database.body_metrics],
      async () => {
        const metrics = (await database.body_metrics.toArray())
          .filter((m) => m.deleted_at === null)
          .sort((a, b) => b.recorded_at.localeCompare(a.recorded_at));

        const bodyWeightSnapshot = metrics.length > 0 ? metrics[0].weight_kg : 0;

        const session: WorkoutSession = {
          ...createBaseMetadata(),
          routine_day_id: input.routine_day_id,
          started_at: input.started_at,
          finished_at: input.finished_at,
          duration_sec: Math.max(0, Math.floor(input.duration_sec)),
          total_calories: 0,
          body_weight_snapshot: bodyWeightSnapshot,
        };

        const workoutSets: WorkoutSet[] = input.sets.map((s) => ({
          ...createBaseMetadata(),
          session_id: session.id,
          exercise_id: s.exercise_id,
          set_number: s.set_number,
          weight_kg: s.weight_kg,
          reps: s.reps,
          duration_sec: s.duration_sec,
          estimated_1rm: null,
          calories: 0,
          completed: s.completed,
          completed_at: s.completed_at,
        }));

        await database.workout_sessions.add(session);
        if (workoutSets.length > 0) {
          await database.workout_sets.bulkAdd(workoutSets);
        }

        return { session, sets: workoutSets };
      },
    );
  },

  async getCompletedSessions(database: WinpronexDatabase = db): Promise<WorkoutSession[]> {
    const sessions = await database.workout_sessions.toArray();
    return sessions
      .filter((s) => s.deleted_at === null && s.finished_at !== null)
      .sort((a, b) => (b.finished_at ?? '').localeCompare(a.finished_at ?? ''));
  },

  async getSetsBySession(
    sessionId: string,
    database: WinpronexDatabase = db,
  ): Promise<WorkoutSet[]> {
    const sets = await database.workout_sets.where('session_id').equals(sessionId).toArray();
    return sets
      .filter((s) => s.deleted_at === null)
      .sort((a, b) => a.set_number - b.set_number);
  },

  /**
   * Returns the sets from the latest completed session for each requested exercise,
   * indexed by exercise_id -> set_number.
   */
  async getPreviousSetsForExercises(
    exerciseIds: string[],
    database: WinpronexDatabase = db,
  ): Promise<Record<string, Record<number, PreviousSetReference>>> {
    const result: Record<string, Record<number, PreviousSetReference>> = {};
    const uniqueIds = Array.from(new Set(exerciseIds));
    for (const id of uniqueIds) {
      result[id] = {};
    }

    if (uniqueIds.length === 0) {
      return result;
    }

    const completedSessions = await this.getCompletedSessions(database);
    if (completedSessions.length === 0) {
      return result;
    }

    const sessionOrder = new Map<string, number>();
    completedSessions.forEach((session, index) => {
      sessionOrder.set(session.id, index);
    });

    const targetIdSet = new Set(uniqueIds);
    const allSets = await database.workout_sets.toArray();
    const relevantSets = allSets.filter(
      (s) =>
        s.deleted_at === null &&
        s.completed &&
        targetIdSet.has(s.exercise_id) &&
        sessionOrder.has(s.session_id),
    );

    // Group by exercise -> latest session index
    const latestSessionByExercise = new Map<string, { order: number; sessionId: string }>();
    for (const set of relevantSets) {
      const order = sessionOrder.get(set.session_id);
      if (order === undefined) continue;
      const current = latestSessionByExercise.get(set.exercise_id);
      if (!current || order < current.order) {
        latestSessionByExercise.set(set.exercise_id, { order, sessionId: set.session_id });
      }
    }

    for (const set of relevantSets) {
      const latest = latestSessionByExercise.get(set.exercise_id);
      if (!latest || latest.sessionId !== set.session_id) continue;

      result[set.exercise_id][set.set_number] = {
        set_number: set.set_number,
        weight_kg: set.weight_kg,
        reps: set.reps,
        duration_sec: set.duration_sec,
      };
    }

    return result;
  },
};
