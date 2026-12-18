import { sortBodyMetricsNewestFirst } from '../../domain/bodyMetricsLogic';
import {
  CALORIE_CALCULATION_VERSION,
  calculateEpley1RM,
  calculateLegacySetCalories,
  computeExercisePersonalRecords,
  evaluateSetCalories,
  getBestExercise1RM,
  getBestExerciseDurationSec,
  resolveBodyWeightSnapshot,
  roundToOneDecimal,
} from '../../domain/formulas';
import type {
  CalorieCalculationModel,
  Exercise,
  ExercisePersonalRecord,
  OneRmReference,
  PreviousDaySessionSummary,
  PreviousExerciseStats,
  PreviousSetReference,
  SessionHistoryEntry,
  SessionHistoryExerciseGroup,
  WorkoutSession,
  WorkoutSet,
} from '../../domain/types';
import { db, type WinpronexDatabase } from '../database';
import {
  createBaseMetadata,
  createSoftDeleteMetadata,
  createUpdateMetadata,
} from './base';

export interface UpdateWorkoutSetInput {
  setId: string;
  weight_kg: number | null;
  reps: number | null;
  duration_sec: number | null;
}

export interface SaveWorkoutSetInput {
  exercise_id: string;
  set_number: number;
  weight_kg: number | null;
  reps: number | null;
  duration_sec: number | null;
  estimated_1rm?: number | null;
  calories?: number;
  calculation_model?: CalorieCalculationModel;
  one_rm_snapshot?: number | null;
  estimated_rir_snapshot?: number | null;
  calculation_version?: string;
  completed: boolean;
  completed_at: string | null;
}

export interface SaveCompletedSessionInput {
  routine_day_id: string;
  started_at: string;
  finished_at: string;
  duration_sec: number;
  total_calories?: number;
  body_weight_snapshot?: number;
  sets: SaveWorkoutSetInput[];
}

function buildOneRmReferenceFromPersonalRecord(
  record: ExercisePersonalRecord,
): OneRmReference | null {
  const { exercise, best1RM } = record;
  if (exercise.type === 'duration' || !best1RM || !Number.isFinite(best1RM.value) || best1RM.value <= 0) {
    return null;
  }

  return {
    exercise_id: exercise.id,
    value: best1RM.value,
    exercise_type: exercise.type,
    load_basis: exercise.type === 'weight_reps' ? 'external_load' : 'bodyweight_plus_external',
    unit: exercise.load_unit ?? 'kg',
    variant_key: exercise.variant_key ?? null,
    is_valid: true,
    recorded_at: best1RM.date,
  };
}

function computeHistoricalSetCalories(
  set: WorkoutSet,
  exercise: Exercise | undefined,
  bodyWeightSnapshot: number,
): number {
  if (typeof set.calories === 'number' && Number.isFinite(set.calories) && set.calories > 0) {
    return set.calories;
  }
  if (!exercise || !set.completed) {
    return 0;
  }
  return calculateLegacySetCalories({
    type: exercise.type,
    met: exercise.met,
    body_weight_snapshot: bodyWeightSnapshot,
    weight_kg: set.weight_kg,
    reps: set.reps,
    duration_sec: set.duration_sec,
  });
}

export const sessionsRepository = {
  async getLatestBodyWeightSnapshot(database: WinpronexDatabase = db): Promise<number> {
    const metrics = sortBodyMetricsNewestFirst(await database.body_metrics.toArray());
    return resolveBodyWeightSnapshot(metrics[0]?.weight_kg);
  },

  /**
   * Resolves the current valid 1RM reference per requested exercise_id by reusing
   * the existing personal-records 1RM system across completed sessions.
   */
  async getValidOneRmByExercise(
    exerciseIds: string[],
    database: WinpronexDatabase = db,
  ): Promise<Record<string, OneRmReference | null>> {
    const result: Record<string, OneRmReference | null> = {};
    const uniqueIds = Array.from(new Set(exerciseIds));
    for (const id of uniqueIds) {
      result[id] = null;
    }

    if (uniqueIds.length === 0) {
      return result;
    }

    const [exercises, sessions, sets] = await Promise.all([
      database.exercises.toArray(),
      database.workout_sessions.toArray(),
      database.workout_sets.toArray(),
    ]);

    const records = computeExercisePersonalRecords(exercises, sessions, sets);
    const targetSet = new Set(uniqueIds);

    for (const record of records) {
      if (!targetSet.has(record.exercise.id)) continue;
      result[record.exercise.id] = buildOneRmReferenceFromPersonalRecord(record);
    }

    return result;
  },

  async saveCompletedSession(
    input: SaveCompletedSessionInput,
    database: WinpronexDatabase = db,
  ): Promise<{ session: WorkoutSession; sets: WorkoutSet[] }> {
    return database.transaction(
      'rw',
      [
        database.workout_sessions,
        database.workout_sets,
        database.body_metrics,
        database.exercises,
      ],
      async () => {
        const metrics = sortBodyMetricsNewestFirst(await database.body_metrics.toArray());

        const bodyWeightSnapshot = resolveBodyWeightSnapshot(
          input.body_weight_snapshot ?? metrics[0]?.weight_kg,
        );

        const [allExercises, existingSessions, existingSets] = await Promise.all([
          database.exercises.toArray(),
          database.workout_sessions.toArray(),
          database.workout_sets.toArray(),
        ]);
        const exerciseMap = new Map(allExercises.map((e) => [e.id, e]));

        const needsAutoCalories = input.sets.some(
          (s) => s.completed && (!Number.isFinite(s.calories) || (s.calories ?? 0) <= 0),
        );
        const existingOneRmByExercise = new Map<string, OneRmReference | null>();
        if (needsAutoCalories) {
          const priorRecords = computeExercisePersonalRecords(
            allExercises,
            existingSessions,
            existingSets,
          );
          for (const record of priorRecords) {
            existingOneRmByExercise.set(
              record.exercise.id,
              buildOneRmReferenceFromPersonalRecord(record),
            );
          }
        }

        const sessionMeta = createBaseMetadata();

        const workoutSets: WorkoutSet[] = input.sets.map((s) => {
          const exercise = exerciseMap.get(s.exercise_id);
          let estimated1rm: number | null = s.estimated_1rm ?? null;
          let calories = s.calories ?? 0;
          let calculationModel: CalorieCalculationModel = s.calculation_model ?? 'legacy';
          let oneRmSnapshot: number | null = s.one_rm_snapshot ?? null;
          let estimatedRirSnapshot: number | null = s.estimated_rir_snapshot ?? null;
          let calculationVersion: string = s.calculation_version ?? CALORIE_CALCULATION_VERSION;

          if (s.completed && exercise) {
            if (estimated1rm === null && exercise.type !== 'duration') {
              estimated1rm = calculateEpley1RM({
                type: exercise.type,
                weight_kg: s.weight_kg,
                reps: s.reps,
                body_weight_snapshot: bodyWeightSnapshot,
              });
            }
            if (!Number.isFinite(calories) || calories <= 0) {
              const evaluation = evaluateSetCalories({
                exercise_id: exercise.id,
                type: exercise.type,
                met: exercise.met,
                i18n_key: exercise.i18n_key,
                calorie_family: exercise.calorie_family,
                load_unit: exercise.load_unit,
                variant_key: exercise.variant_key,
                body_weight_snapshot: bodyWeightSnapshot,
                weight_kg: s.weight_kg,
                reps: s.reps,
                duration_sec: s.duration_sec,
                one_rm_reference: existingOneRmByExercise.get(exercise.id) ?? null,
              });
              calories = evaluation.calories;
              calculationModel = evaluation.calculation_model;
              oneRmSnapshot = evaluation.one_rm_snapshot;
              estimatedRirSnapshot = evaluation.estimated_rir_snapshot;
              calculationVersion = evaluation.calculation_version;
            }
          } else {
            estimated1rm = null;
            calories = 0;
            calculationModel = 'legacy';
            oneRmSnapshot = null;
            estimatedRirSnapshot = null;
          }

          return {
            ...createBaseMetadata(),
            session_id: sessionMeta.id,
            exercise_id: s.exercise_id,
            set_number: s.set_number,
            weight_kg: s.weight_kg,
            reps: s.reps,
            duration_sec: s.duration_sec,
            estimated_1rm: estimated1rm,
            calories: roundToOneDecimal(Math.max(0, calories)),
            calculation_model: calculationModel,
            one_rm_snapshot: oneRmSnapshot,
            estimated_rir_snapshot: estimatedRirSnapshot,
            calculation_version: calculationVersion,
            completed: s.completed,
            completed_at: s.completed_at,
          };
        });

        const computedTotalCalories = roundToOneDecimal(
          workoutSets.reduce((sum, s) => sum + (s.completed ? s.calories : 0), 0),
        );
        const totalCalories =
          typeof input.total_calories === 'number' &&
          Number.isFinite(input.total_calories) &&
          input.total_calories > 0
            ? roundToOneDecimal(input.total_calories)
            : computedTotalCalories;

        const session: WorkoutSession = {
          ...sessionMeta,
          routine_day_id: input.routine_day_id,
          started_at: input.started_at,
          finished_at: input.finished_at,
          duration_sec: Math.max(0, Math.floor(input.duration_sec)),
          total_calories: totalCalories,
          body_weight_snapshot: bodyWeightSnapshot,
        };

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

  /**
   * Returns last session's 1RM (or best duration) and calories per exercise
   * for live comparison in WorkoutPage.
   */
  async getPreviousExerciseStats(
    exerciseIds: string[],
    database: WinpronexDatabase = db,
  ): Promise<Record<string, PreviousExerciseStats | null>> {
    const result: Record<string, PreviousExerciseStats | null> = {};
    const uniqueIds = Array.from(new Set(exerciseIds));
    for (const id of uniqueIds) {
      result[id] = null;
    }

    if (uniqueIds.length === 0) {
      return result;
    }

    const [completedSessions, allSets, allExercises] = await Promise.all([
      this.getCompletedSessions(database),
      database.workout_sets.toArray(),
      database.exercises.toArray(),
    ]);

    if (completedSessions.length === 0) {
      return result;
    }

    const sessionMap = new Map<string, { order: number; session: WorkoutSession }>();
    completedSessions.forEach((session, index) => {
      sessionMap.set(session.id, { order: index, session });
    });

    const exerciseMap = new Map(allExercises.map((e) => [e.id, e]));
    const targetIdSet = new Set(uniqueIds);

    const relevantSets = allSets.filter(
      (s) =>
        s.deleted_at === null &&
        s.completed &&
        targetIdSet.has(s.exercise_id) &&
        sessionMap.has(s.session_id),
    );

    const latestSessionByExercise = new Map<string, { order: number; sessionId: string }>();
    for (const set of relevantSets) {
      const meta = sessionMap.get(set.session_id);
      if (!meta) continue;
      const current = latestSessionByExercise.get(set.exercise_id);
      if (!current || meta.order < current.order) {
        latestSessionByExercise.set(set.exercise_id, {
          order: meta.order,
          sessionId: set.session_id,
        });
      }
    }

    for (const [exerciseId, latest] of latestSessionByExercise.entries()) {
      const sessionMeta = sessionMap.get(latest.sessionId);
      const exercise = exerciseMap.get(exerciseId);
      if (!sessionMeta || !exercise) continue;

      const bodyWeight = resolveBodyWeightSnapshot(sessionMeta.session.body_weight_snapshot);
      const sessionAllSets = allSets.filter(
        (s) => s.session_id === latest.sessionId && s.deleted_at === null && s.completed,
      );
      const exSets = sessionAllSets.filter((s) => s.exercise_id === exerciseId);

      const lastCalories = roundToOneDecimal(
        exSets.reduce(
          (sum, s) => sum + computeHistoricalSetCalories(s, exercise, bodyWeight),
          0,
        ),
      );
      const last1RM = getBestExercise1RM(exSets, exercise.type, bodyWeight);
      const lastBestDurationSec =
        exercise.type === 'duration' ? getBestExerciseDurationSec(exSets) : null;
      const totalReps = exSets.reduce((sum, s) => sum + (s.reps && s.reps > 0 ? s.reps : 0), 0);
      const totalDurationSec = exSets.reduce(
        (sum, s) => sum + (s.duration_sec && s.duration_sec > 0 ? s.duration_sec : 0),
        0,
      );

      result[exerciseId] = {
        exercise_id: exerciseId,
        last1RM,
        lastBestDurationSec,
        lastCalories,
        completedSetsCount: exSets.length,
        totalReps,
        totalDurationSec,
      };
    }

    return result;
  },

  async getLastCompletedSessionSummaryForDay(
    routineDayId: string,
    database: WinpronexDatabase = db,
  ): Promise<PreviousDaySessionSummary | null> {
    const completedSessions = await this.getCompletedSessions(database);
    const matching = completedSessions.find((s) => s.routine_day_id === routineDayId);
    if (!matching || !matching.finished_at) {
      return null;
    }

    const [sets, allExercises] = await Promise.all([
      this.getSetsBySession(matching.id, database),
      database.exercises.toArray(),
    ]);

    const completedSets = sets.filter((s) => s.completed);
    const exerciseMap = new Map(allExercises.map((e) => [e.id, e]));
    const bodyWeight = resolveBodyWeightSnapshot(matching.body_weight_snapshot);

    const totalCalories =
      matching.total_calories > 0
        ? roundToOneDecimal(matching.total_calories)
        : roundToOneDecimal(
            completedSets.reduce(
              (sum, s) =>
                sum +
                computeHistoricalSetCalories(s, exerciseMap.get(s.exercise_id), bodyWeight),
              0,
            ),
          );

    const totalReps = completedSets.reduce(
      (sum, s) => sum + (s.reps && s.reps > 0 ? s.reps : 0),
      0,
    );
    const exerciseCount = new Set(completedSets.map((s) => s.exercise_id)).size;

    return {
      session_id: matching.id,
      finished_at: matching.finished_at,
      total_calories: totalCalories,
      duration_sec: matching.duration_sec,
      completedSetsCount: completedSets.length,
      totalReps,
      exerciseCount,
    };
  },

  async getSessionHistoryDetails(
    database: WinpronexDatabase = db,
  ): Promise<SessionHistoryEntry[]> {
    const [completedSessions, allSets, allExercises, allDays] = await Promise.all([
      this.getCompletedSessions(database),
      database.workout_sets.toArray(),
      database.exercises.toArray(),
      database.routine_days.toArray(),
    ]);

    const exerciseMap = new Map(allExercises.map((e) => [e.id, e]));
    const dayMap = new Map(allDays.map((d) => [d.id, d]));

    const setsBySession = new Map<string, WorkoutSet[]>();
    for (const set of allSets) {
      if (set.deleted_at !== null || !set.completed) continue;
      const list = setsBySession.get(set.session_id) ?? [];
      list.push(set);
      setsBySession.set(set.session_id, list);
    }

    return completedSessions.map((session) => {
      const sessionSets = [...(setsBySession.get(session.id) ?? [])].sort(
        (a, b) =>
          (a.completed_at ?? a.created_at).localeCompare(b.completed_at ?? b.created_at) ||
          a.set_number - b.set_number,
      );
      const bodyWeight = resolveBodyWeightSnapshot(session.body_weight_snapshot);

      const setsByExercise = new Map<string, WorkoutSet[]>();
      const orderedExerciseIds: string[] = [];
      for (const set of sessionSets) {
        if (!setsByExercise.has(set.exercise_id)) {
          orderedExerciseIds.push(set.exercise_id);
          setsByExercise.set(set.exercise_id, []);
        }
        setsByExercise.get(set.exercise_id)!.push(set);
      }

      const exercises: SessionHistoryExerciseGroup[] = [];
      let recomputedSessionCalories = 0;

      for (const exerciseId of orderedExerciseIds) {
        const exercise = exerciseMap.get(exerciseId);
        if (!exercise) continue;

        const exSets = (setsByExercise.get(exerciseId) ?? []).sort(
          (a, b) => a.set_number - b.set_number,
        );
        const totalCalories = roundToOneDecimal(
          exSets.reduce(
            (sum, s) => sum + computeHistoricalSetCalories(s, exercise, bodyWeight),
            0,
          ),
        );
        recomputedSessionCalories += totalCalories;

        exercises.push({
          exercise,
          sets: exSets,
          best1RM: getBestExercise1RM(exSets, exercise.type, bodyWeight),
          bestDurationSec:
            exercise.type === 'duration' ? getBestExerciseDurationSec(exSets) : null,
          totalCalories,
        });
      }

      const effectiveSession: WorkoutSession =
        session.total_calories > 0
          ? session
          : { ...session, total_calories: roundToOneDecimal(recomputedSessionCalories) };

      return {
        session: effectiveSession,
        routineDayName: dayMap.get(session.routine_day_id)?.name ?? null,
        exercises,
        completedSetsCount: sessionSets.length,
      };
    });
  },

  async getPersonalRecords(database: WinpronexDatabase = db): Promise<ExercisePersonalRecord[]> {
    const [exercises, sessions, sets] = await Promise.all([
      database.exercises.toArray(),
      database.workout_sessions.toArray(),
      database.workout_sets.toArray(),
    ]);

    return computeExercisePersonalRecords(exercises, sessions, sets);
  },

  async updateWorkoutSet(
    input: UpdateWorkoutSetInput,
    database: WinpronexDatabase = db,
  ): Promise<{ session: WorkoutSession; set: WorkoutSet }> {
    return database.transaction(
      'rw',
      [database.workout_sessions, database.workout_sets, database.exercises],
      async () => {
        const existingSet = await database.workout_sets.get(input.setId);
        if (!existingSet || existingSet.deleted_at !== null) {
          throw new Error('Workout set not found');
        }

        const session = await database.workout_sessions.get(existingSet.session_id);
        if (!session || session.deleted_at !== null) {
          throw new Error('Workout session not found');
        }

        const exercise = await database.exercises.get(existingSet.exercise_id);
        if (!exercise) {
          throw new Error('Exercise not found');
        }

        const bodyWeightSnapshot = resolveBodyWeightSnapshot(session.body_weight_snapshot);
        const sessionSets = (
          await database.workout_sets.where('session_id').equals(session.id).toArray()
        ).filter((s) => s.deleted_at === null);

        const nextWeightKg = exercise.type === 'duration' ? null : input.weight_kg;
        const nextReps = exercise.type === 'duration' ? null : input.reps;
        const nextDurationSec = exercise.type === 'duration' ? input.duration_sec : null;

        const estimated1rm = existingSet.completed
          ? calculateEpley1RM({
              type: exercise.type,
              weight_kg: nextWeightKg,
              reps: nextReps,
              body_weight_snapshot: bodyWeightSnapshot,
            })
          : null;

        const historicalOneRmRef: OneRmReference | null =
          existingSet.calculation_model === 'one_rm_estimated' &&
          typeof existingSet.one_rm_snapshot === 'number' &&
          Number.isFinite(existingSet.one_rm_snapshot) &&
          existingSet.one_rm_snapshot > 0 &&
          exercise.type === 'weight_reps'
            ? {
                exercise_id: exercise.id,
                value: existingSet.one_rm_snapshot,
                exercise_type: exercise.type,
                load_basis: 'external_load',
                unit: exercise.load_unit ?? 'kg',
                variant_key: exercise.variant_key ?? null,
                is_valid: true,
              }
            : null;

        const calorieEval = existingSet.completed
          ? evaluateSetCalories({
              exercise_id: exercise.id,
              type: exercise.type,
              met: exercise.met,
              i18n_key: exercise.i18n_key,
              calorie_family: exercise.calorie_family,
              load_unit: exercise.load_unit,
              variant_key: exercise.variant_key,
              body_weight_snapshot: bodyWeightSnapshot,
              weight_kg: nextWeightKg,
              reps: nextReps,
              duration_sec: nextDurationSec,
              one_rm_reference: historicalOneRmRef,
            })
          : null;

        const updateMeta = createUpdateMetadata();
        const updatedSet: WorkoutSet = {
          ...existingSet,
          weight_kg: nextWeightKg,
          reps: nextReps,
          duration_sec: nextDurationSec,
          estimated_1rm: estimated1rm,
          calories: calorieEval ? roundToOneDecimal(Math.max(0, calorieEval.calories)) : 0,
          calculation_model: calorieEval?.calculation_model ?? 'legacy',
          one_rm_snapshot: calorieEval?.one_rm_snapshot ?? null,
          estimated_rir_snapshot: calorieEval?.estimated_rir_snapshot ?? null,
          calculation_version: calorieEval?.calculation_version ?? CALORIE_CALCULATION_VERSION,
          ...updateMeta,
        };

        await database.workout_sets.put(updatedSet);

        const exerciseMap = new Map((await database.exercises.toArray()).map((e) => [e.id, e]));
        const totalCalories = roundToOneDecimal(
          sessionSets.reduce((sum, s) => {
            if (s.id === updatedSet.id) {
              return sum + (updatedSet.completed ? updatedSet.calories : 0);
            }
            if (!s.completed) return sum;
            return (
              sum +
              computeHistoricalSetCalories(s, exerciseMap.get(s.exercise_id), bodyWeightSnapshot)
            );
          }, 0),
        );

        const updatedSession: WorkoutSession = {
          ...session,
          total_calories: totalCalories,
          ...updateMeta,
        };

        await database.workout_sessions.put(updatedSession);
        return { session: updatedSession, set: updatedSet };
      },
    );
  },

  async softDeleteSession(sessionId: string, database: WinpronexDatabase = db): Promise<void> {
    await database.transaction(
      'rw',
      [database.workout_sessions, database.workout_sets],
      async () => {
        const session = await database.workout_sessions.get(sessionId);
        if (!session || session.deleted_at !== null) {
          return;
        }

        const deleteMeta = createSoftDeleteMetadata();
        await database.workout_sessions.update(sessionId, deleteMeta);

        const sets = await database.workout_sets.where('session_id').equals(sessionId).toArray();
        for (const set of sets) {
          if (set.deleted_at === null) {
            await database.workout_sets.update(set.id, deleteMeta);
          }
        }
      },
    );
  },
};
