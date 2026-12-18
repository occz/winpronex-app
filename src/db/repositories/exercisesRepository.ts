import type { Exercise, ExerciseType, MuscleGroup } from '../../domain/types';
import { db, type WinpronexDatabase } from '../database';
import { seedExercises } from '../seedExercises';
import { createBaseMetadata, createSoftDeleteMetadata, createUpdateMetadata } from './base';

export interface CreateCustomExerciseInput {
  name: string;
  muscle_group: MuscleGroup;
  type: ExerciseType;
  met?: number;
  sec_per_rep?: number;
}

const DEFAULT_MET_BY_TYPE: Record<ExerciseType, number> = {
  weight_reps: 5.0,
  bodyweight: 4.5,
  duration: 3.8,
};

export const exercisesRepository = {
  async ensureSeeded(database: WinpronexDatabase = db): Promise<number> {
    return seedExercises(database);
  },

  async getAllActive(database: WinpronexDatabase = db): Promise<Exercise[]> {
    const all = await database.exercises.toArray();
    return all.filter((item) => item.deleted_at === null);
  },

  async getById(id: string, database: WinpronexDatabase = db): Promise<Exercise | undefined> {
    const item = await database.exercises.get(id);
    if (!item || item.deleted_at !== null) {
      return undefined;
    }
    return item;
  },

  async createCustom(
    input: CreateCustomExerciseInput,
    database: WinpronexDatabase = db,
  ): Promise<Exercise> {
    const trimmedName = input.name.trim();
    if (!trimmedName) {
      throw new Error('Exercise name cannot be empty');
    }

    const exercise: Exercise = {
      ...createBaseMetadata(),
      name: trimmedName,
      i18n_key: null,
      muscle_group: input.muscle_group,
      type: input.type,
      met: input.met ?? DEFAULT_MET_BY_TYPE[input.type],
      sec_per_rep: input.sec_per_rep ?? 4,
      is_custom: true,
    };

    await database.exercises.add(exercise);
    return exercise;
  },

  async updateName(id: string, name: string, database: WinpronexDatabase = db): Promise<void> {
    const trimmedName = name.trim();
    if (!trimmedName) {
      throw new Error('Exercise name cannot be empty');
    }
    await database.exercises.update(id, {
      name: trimmedName,
      ...createUpdateMetadata(),
    });
  },

  async softDelete(id: string, database: WinpronexDatabase = db): Promise<void> {
    await database.exercises.update(id, createSoftDeleteMetadata());
  },
};
