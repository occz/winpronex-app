import type { TFunction } from 'i18next';
import type { Exercise, MuscleGroup } from './types';

export const ALL_MUSCLE_GROUPS: readonly MuscleGroup[] = [
  'chest',
  'back',
  'legs',
  'glutes',
  'calves',
  'shoulders',
  'biceps',
  'triceps',
  'core',
  'full_body',
];

export function getExerciseDisplayName(exercise: Exercise, t: TFunction): string {
  if (exercise.i18n_key) {
    return t(exercise.i18n_key, { defaultValue: exercise.name });
  }
  return exercise.name;
}

export function filterExercisesByLanguage(
  exercises: Exercise[],
  query: string,
  muscleFilter: MuscleGroup | 'all',
  t: TFunction,
): Exercise[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();

  return exercises
    .filter((exercise) => {
      if (muscleFilter !== 'all' && exercise.muscle_group !== muscleFilter) {
        return false;
      }
      if (!normalizedQuery) {
        return true;
      }
      const localizedName = getExerciseDisplayName(exercise, t).toLocaleLowerCase();
      const localizedMuscle = t(`muscleGroups.${exercise.muscle_group}`).toLocaleLowerCase();
      return (
        localizedName.includes(normalizedQuery) || localizedMuscle.includes(normalizedQuery)
      );
    })
    .sort((a, b) =>
      getExerciseDisplayName(a, t).localeCompare(getExerciseDisplayName(b, t)),
    );
}
