import type { Exercise, ExerciseType, MuscleGroup } from '../domain/types';
import { db, type WinpronexDatabase } from './database';
import { createBaseMetadata } from './repositories/base';

export interface SeedExerciseDefinition {
  i18n_key: string;
  name: string;
  muscle_group: MuscleGroup;
  type: ExerciseType;
  met: number;
  sec_per_rep: number;
}

export const PRELOADED_EXERCISES: readonly SeedExerciseDefinition[] = [
  // Chest
  {
    i18n_key: 'exercises.bench_press_barbell',
    name: 'Bench Press (Barbell)',
    muscle_group: 'chest',
    type: 'weight_reps',
    met: 5.0,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.incline_dumbbell_press',
    name: 'Incline Dumbbell Press',
    muscle_group: 'chest',
    type: 'weight_reps',
    met: 5.0,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.dumbbell_fly',
    name: 'Dumbbell Fly',
    muscle_group: 'chest',
    type: 'weight_reps',
    met: 4.0,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.push_up',
    name: 'Push-Up',
    muscle_group: 'chest',
    type: 'bodyweight',
    met: 4.5,
    sec_per_rep: 3,
  },
  {
    i18n_key: 'exercises.chest_dip',
    name: 'Chest Dip',
    muscle_group: 'chest',
    type: 'bodyweight',
    met: 5.0,
    sec_per_rep: 4,
  },

  // Back
  {
    i18n_key: 'exercises.pull_up',
    name: 'Pull-Up',
    muscle_group: 'back',
    type: 'bodyweight',
    met: 5.5,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.lat_pulldown',
    name: 'Lat Pulldown',
    muscle_group: 'back',
    type: 'weight_reps',
    met: 4.5,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.barbell_row',
    name: 'Barbell Row',
    muscle_group: 'back',
    type: 'weight_reps',
    met: 5.5,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.seated_cable_row',
    name: 'Seated Cable Row',
    muscle_group: 'back',
    type: 'weight_reps',
    met: 4.5,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.deadlift_barbell',
    name: 'Deadlift (Barbell)',
    muscle_group: 'back',
    type: 'weight_reps',
    met: 6.0,
    sec_per_rep: 5,
  },
  {
    i18n_key: 'exercises.dead_hang',
    name: 'Dead Hang',
    muscle_group: 'back',
    type: 'duration',
    met: 3.5,
    sec_per_rep: 4,
  },

  // Legs
  {
    i18n_key: 'exercises.barbell_squat',
    name: 'Squat (Barbell)',
    muscle_group: 'legs',
    type: 'weight_reps',
    met: 6.0,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.leg_press',
    name: 'Leg Press',
    muscle_group: 'legs',
    type: 'weight_reps',
    met: 5.0,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.romanian_deadlift',
    name: 'Romanian Deadlift',
    muscle_group: 'legs',
    type: 'weight_reps',
    met: 5.5,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.bulgarian_split_squat',
    name: 'Bulgarian Split Squat',
    muscle_group: 'legs',
    type: 'weight_reps',
    met: 5.5,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.leg_extension',
    name: 'Leg Extension',
    muscle_group: 'legs',
    type: 'weight_reps',
    met: 4.0,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.leg_curl',
    name: 'Leg Curl',
    muscle_group: 'legs',
    type: 'weight_reps',
    met: 4.0,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.bodyweight_squat',
    name: 'Bodyweight Squat',
    muscle_group: 'legs',
    type: 'bodyweight',
    met: 4.5,
    sec_per_rep: 3,
  },
  {
    i18n_key: 'exercises.wall_sit',
    name: 'Wall Sit',
    muscle_group: 'legs',
    type: 'duration',
    met: 4.0,
    sec_per_rep: 4,
  },

  // Glutes & Calves
  {
    i18n_key: 'exercises.hip_thrust',
    name: 'Hip Thrust',
    muscle_group: 'glutes',
    type: 'weight_reps',
    met: 5.0,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.standing_calf_raise',
    name: 'Standing Calf Raise',
    muscle_group: 'calves',
    type: 'weight_reps',
    met: 3.5,
    sec_per_rep: 3,
  },

  // Shoulders
  {
    i18n_key: 'exercises.overhead_press',
    name: 'Overhead Press',
    muscle_group: 'shoulders',
    type: 'weight_reps',
    met: 5.0,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.lateral_raise',
    name: 'Lateral Raise',
    muscle_group: 'shoulders',
    type: 'weight_reps',
    met: 3.8,
    sec_per_rep: 3,
  },
  {
    i18n_key: 'exercises.face_pull',
    name: 'Face Pull',
    muscle_group: 'shoulders',
    type: 'weight_reps',
    met: 3.5,
    sec_per_rep: 3,
  },

  // Biceps & Triceps
  {
    i18n_key: 'exercises.barbell_curl',
    name: 'Barbell Curl',
    muscle_group: 'biceps',
    type: 'weight_reps',
    met: 3.8,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.hammer_curl',
    name: 'Hammer Curl',
    muscle_group: 'biceps',
    type: 'weight_reps',
    met: 3.8,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.triceps_pushdown',
    name: 'Triceps Pushdown',
    muscle_group: 'triceps',
    type: 'weight_reps',
    met: 3.8,
    sec_per_rep: 3,
  },
  {
    i18n_key: 'exercises.skull_crusher',
    name: 'Skull Crusher',
    muscle_group: 'triceps',
    type: 'weight_reps',
    met: 4.0,
    sec_per_rep: 4,
  },

  // Core
  {
    i18n_key: 'exercises.plank',
    name: 'Plank',
    muscle_group: 'core',
    type: 'duration',
    met: 3.8,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.side_plank',
    name: 'Side Plank',
    muscle_group: 'core',
    type: 'duration',
    met: 3.8,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.hanging_leg_raise',
    name: 'Hanging Leg Raise',
    muscle_group: 'core',
    type: 'bodyweight',
    met: 4.5,
    sec_per_rep: 4,
  },
  {
    i18n_key: 'exercises.crunch',
    name: 'Crunch',
    muscle_group: 'core',
    type: 'bodyweight',
    met: 3.8,
    sec_per_rep: 3,
  },
];

export async function seedExercises(database: WinpronexDatabase = db): Promise<number> {
  return database.transaction('rw', database.exercises, async () => {
    const existing = await database.exercises.toArray();
    const existingKeys = new Set(
      existing
        .map((exercise) => exercise.i18n_key)
        .filter((key): key is string => key !== null),
    );

    const toInsert: Exercise[] = PRELOADED_EXERCISES.filter(
      (def) => !existingKeys.has(def.i18n_key),
    ).map((def) => ({
      ...createBaseMetadata(),
      name: def.name,
      i18n_key: def.i18n_key,
      muscle_group: def.muscle_group,
      type: def.type,
      met: def.met,
      sec_per_rep: def.sec_per_rep,
      is_custom: false,
    }));

    if (toInsert.length > 0) {
      await database.exercises.bulkAdd(toInsert);
    }

    return toInsert.length;
  });
}
