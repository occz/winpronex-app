import type {
  Routine,
  RoutineDay,
  RoutineDayWithExercises,
  RoutineExercise,
  RoutineExerciseWithDetails,
} from '../../domain/types';
import { clampTargetSets } from '../../domain/workoutLogic';
import { db, type WinpronexDatabase } from '../database';
import { createBaseMetadata, createSoftDeleteMetadata, createUpdateMetadata } from './base';

export const routinesRepository = {
  async ensureDefaultRoutine(
    defaultName: string,
    database: WinpronexDatabase = db,
  ): Promise<Routine> {
    return database.transaction('rw', database.routines, async () => {
      const existing = (await database.routines.toArray()).filter((r) => r.deleted_at === null);
      if (existing.length > 0) {
        return existing[0];
      }

      const routine: Routine = {
        ...createBaseMetadata(),
        name: defaultName.trim() || 'Main Routine',
      };
      await database.routines.add(routine);
      return routine;
    });
  },

  async getRoutineDaysWithExercises(
    routineId: string,
    database: WinpronexDatabase = db,
  ): Promise<RoutineDayWithExercises[]> {
    const [allDays, allRoutineExercises, allExercises] = await Promise.all([
      database.routine_days.where('routine_id').equals(routineId).toArray(),
      database.routine_exercises.toArray(),
      database.exercises.toArray(),
    ]);

    const exerciseMap = new Map(
      allExercises.filter((ex) => ex.deleted_at === null).map((ex) => [ex.id, ex]),
    );

    const activeDays = allDays
      .filter((day) => day.deleted_at === null)
      .sort((a, b) => a.order_index - b.order_index);

    return activeDays.map((day) => {
      const dayExercises: RoutineExerciseWithDetails[] = allRoutineExercises
        .filter((re) => re.routine_day_id === day.id && re.deleted_at === null)
        .sort((a, b) => a.order_index - b.order_index)
        .reduce<RoutineExerciseWithDetails[]>((acc, re) => {
          const exercise = exerciseMap.get(re.exercise_id);
          if (exercise) {
            acc.push({ ...re, exercise });
          }
          return acc;
        }, []);

      return {
        ...day,
        exercises: dayExercises,
      };
    });
  },

  async createDay(
    routineId: string,
    name: string,
    database: WinpronexDatabase = db,
  ): Promise<RoutineDay> {
    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new Error('Routine day name cannot be empty');
    }

    return database.transaction('rw', database.routine_days, async () => {
      const existingDays = (
        await database.routine_days.where('routine_id').equals(routineId).toArray()
      ).filter((d) => d.deleted_at === null);

      const nextIndex = existingDays.length;
      const day: RoutineDay = {
        ...createBaseMetadata(),
        routine_id: routineId,
        name: trimmedName,
        order_index: nextIndex,
      };

      await database.routine_days.add(day);
      return day;
    });
  },

  async updateDayName(
    dayId: string,
    name: string,
    database: WinpronexDatabase = db,
  ): Promise<void> {
    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new Error('Routine day name cannot be empty');
    }
    await database.routine_days.update(dayId, {
      name: trimmedName,
      ...createUpdateMetadata(),
    });
  },

  async deleteDay(dayId: string, database: WinpronexDatabase = db): Promise<void> {
    await database.transaction(
      'rw',
      [database.routine_days, database.routine_exercises],
      async () => {
        const targetDay = await database.routine_days.get(dayId);
        if (!targetDay || targetDay.deleted_at !== null) {
          return;
        }

        const deleteMeta = createSoftDeleteMetadata();
        await database.routine_days.update(dayId, deleteMeta);

        const dayExercises = await database.routine_exercises
          .where('routine_day_id')
          .equals(dayId)
          .toArray();
        for (const item of dayExercises) {
          if (item.deleted_at === null) {
            await database.routine_exercises.update(item.id, deleteMeta);
          }
        }

        const remainingDays = (
          await database.routine_days.where('routine_id').equals(targetDay.routine_id).toArray()
        )
          .filter((d) => d.deleted_at === null)
          .sort((a, b) => a.order_index - b.order_index);

        const updateMeta = createUpdateMetadata();
        for (let i = 0; i < remainingDays.length; i++) {
          if (remainingDays[i].order_index !== i) {
            await database.routine_days.update(remainingDays[i].id, {
              order_index: i,
              ...updateMeta,
            });
          }
        }
      },
    );
  },

  async reorderDays(
    orderedDayIds: string[],
    database: WinpronexDatabase = db,
  ): Promise<void> {
    await database.transaction('rw', database.routine_days, async () => {
      const updateMeta = createUpdateMetadata();
      for (let index = 0; index < orderedDayIds.length; index++) {
        await database.routine_days.update(orderedDayIds[index], {
          order_index: index,
          ...updateMeta,
        });
      }
    });
  },

  async addExerciseToDay(
    routineDayId: string,
    exerciseId: string,
    targetSets = 3,
    database: WinpronexDatabase = db,
  ): Promise<RoutineExercise> {
    const safeTargetSets = clampTargetSets(targetSets);

    return database.transaction('rw', database.routine_exercises, async () => {
      const existing = (
        await database.routine_exercises.where('routine_day_id').equals(routineDayId).toArray()
      ).filter((item) => item.deleted_at === null);

      const entry: RoutineExercise = {
        ...createBaseMetadata(),
        routine_day_id: routineDayId,
        exercise_id: exerciseId,
        order_index: existing.length,
        target_sets: safeTargetSets,
      };

      await database.routine_exercises.add(entry);
      return entry;
    });
  },

  async updateRoutineExerciseTargetSets(
    routineExerciseId: string,
    targetSets: number,
    database: WinpronexDatabase = db,
  ): Promise<void> {
    const safeTargetSets = clampTargetSets(targetSets);
    await database.routine_exercises.update(routineExerciseId, {
      target_sets: safeTargetSets,
      ...createUpdateMetadata(),
    });
  },

  async removeExerciseFromDay(
    routineExerciseId: string,
    database: WinpronexDatabase = db,
  ): Promise<void> {
    await database.transaction('rw', database.routine_exercises, async () => {
      const target = await database.routine_exercises.get(routineExerciseId);
      if (!target || target.deleted_at !== null) {
        return;
      }

      await database.routine_exercises.update(routineExerciseId, createSoftDeleteMetadata());

      const remaining = (
        await database.routine_exercises
          .where('routine_day_id')
          .equals(target.routine_day_id)
          .toArray()
      )
        .filter((item) => item.deleted_at === null)
        .sort((a, b) => a.order_index - b.order_index);

      const updateMeta = createUpdateMetadata();
      for (let i = 0; i < remaining.length; i++) {
        if (remaining[i].order_index !== i) {
          await database.routine_exercises.update(remaining[i].id, {
            order_index: i,
            ...updateMeta,
          });
        }
      }
    });
  },

  async reorderExercisesInDay(
    routineDayId: string,
    orderedRoutineExerciseIds: string[],
    database: WinpronexDatabase = db,
  ): Promise<void> {
    await database.transaction('rw', database.routine_exercises, async () => {
      const updateMeta = createUpdateMetadata();
      for (let index = 0; index < orderedRoutineExerciseIds.length; index++) {
        const entry = await database.routine_exercises.get(orderedRoutineExerciseIds[index]);
        if (entry && entry.routine_day_id === routineDayId && entry.deleted_at === null) {
          await database.routine_exercises.update(entry.id, {
            order_index: index,
            ...updateMeta,
          });
        }
      }
    });
  },
};
