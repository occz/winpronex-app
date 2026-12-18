import { useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { CreateCustomExerciseInput } from '../db/repositories';
import {
  ALL_MUSCLE_GROUPS,
  filterExercisesByLanguage,
  getExerciseDisplayName,
} from '../domain/exerciseDisplay';
import type { Exercise, ExerciseType, MuscleGroup } from '../domain/types';
import { CloseIcon, PlusIcon, SearchIcon } from './Icons';

interface ExercisePickerModalProps {
  exercises: Exercise[];
  onSelectExercise: (exerciseId: string) => Promise<void>;
  onCreateCustomExercise: (input: CreateCustomExerciseInput) => Promise<void>;
  onClose: () => void;
}

const EXERCISE_TYPES: readonly ExerciseType[] = ['weight_reps', 'bodyweight', 'duration'];

export function ExercisePickerModal({
  exercises,
  onSelectExercise,
  onCreateCustomExercise,
  onClose,
}: ExercisePickerModalProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'catalog' | 'custom'>('catalog');
  const [query, setQuery] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<MuscleGroup | 'all'>('all');

  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState<MuscleGroup>('chest');
  const [customType, setCustomType] = useState<ExerciseType>('weight_reps');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const filteredExercises = useMemo(
    () => filterExercisesByLanguage(exercises, query, muscleFilter, t),
    [exercises, query, muscleFilter, t],
  );

  const handleSelect = async (exerciseId: string) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onSelectExercise(exerciseId);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateCustom = async (event: FormEvent) => {
    event.preventDefault();
    if (!customName.trim()) {
      setFormError('exercisePicker.nameRequired');
      return;
    }
    if (submitting) return;

    setFormError(null);
    setSubmitting(true);
    try {
      await onCreateCustomExercise({
        name: customName.trim(),
        muscle_group: customMuscle,
        type: customType,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const getShortTypeLabel = (type: ExerciseType) => {
    if (type === 'bodyweight') return t('exerciseTypes.shortBodyweight');
    if (type === 'duration') return t('exerciseTypes.shortDuration');
    return t('exerciseTypes.shortWeightReps');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('exercisePicker.title')}
      className="fixed inset-0 z-50 flex items-end justify-center bg-app/80 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="flex max-h-[88vh] w-full max-w-lg flex-col rounded-t-2xl border border-subtle bg-surface shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-subtle px-4 py-3.5">
          <h2 className="text-base font-bold text-primary">{t('exercisePicker.title')}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('exercisePicker.close')}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-muted hover:bg-elevated hover:text-primary"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 border-b border-subtle p-3">
          <button
            type="button"
            onClick={() => setMode('catalog')}
            className={`rounded-xl py-2.5 text-xs font-semibold transition-colors ${
              mode === 'catalog'
                ? 'bg-accent text-accent-contrast'
                : 'bg-elevated text-secondary hover:text-primary'
            }`}
          >
            {t('exercisePicker.catalogTab')}
          </button>
          <button
            type="button"
            onClick={() => setMode('custom')}
            className={`rounded-xl py-2.5 text-xs font-semibold transition-colors ${
              mode === 'custom'
                ? 'bg-accent text-accent-contrast'
                : 'bg-elevated text-secondary hover:text-primary'
            }`}
          >
            {t('exercisePicker.createCustomTab')}
          </button>
        </div>

        {mode === 'catalog' ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="space-y-2.5 border-b border-subtle p-3">
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('exercisePicker.searchPlaceholder')}
                  className="w-full rounded-xl border border-subtle bg-input py-2.5 pl-9 pr-3 text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
                />
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setMuscleFilter('all')}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                    muscleFilter === 'all'
                      ? 'bg-accent-soft text-accent ring-1 ring-accent-border'
                      : 'bg-elevated text-secondary hover:text-primary'
                  }`}
                >
                  {t('muscleGroups.all')}
                </button>
                {ALL_MUSCLE_GROUPS.map((group) => (
                  <button
                    key={group}
                    type="button"
                    onClick={() => setMuscleFilter(group)}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                      muscleFilter === group
                        ? 'bg-accent-soft text-accent ring-1 ring-accent-border'
                        : 'bg-elevated text-secondary hover:text-primary'
                    }`}
                  >
                    {t(`muscleGroups.${group}`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {filteredExercises.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted">
                  {t('exercisePicker.noResults')}
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {filteredExercises.map((exercise) => (
                    <li key={exercise.id}>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleSelect(exercise.id)}
                        className="flex w-full items-center justify-between gap-3 rounded-xl border border-subtle/80 bg-input px-3.5 py-2.5 text-left transition-colors hover:border-accent/60 hover:bg-elevated"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-sm font-semibold text-primary">
                              {getExerciseDisplayName(exercise, t)}
                            </span>
                            {exercise.is_custom && (
                              <span className="shrink-0 rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                                {t('routines.customBadge')}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-xs text-muted">
                            <span>{t(`muscleGroups.${exercise.muscle_group}`)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{getShortTypeLabel(exercise.type)}</span>
                          </div>
                        </div>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                          <PlusIcon className="h-4 w-4" />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleCreateCustom(e)} className="space-y-4 p-4">
            <div>
              <label
                htmlFor="custom-exercise-name"
                className="mb-1.5 block text-xs font-semibold text-secondary"
              >
                {t('exercisePicker.customNameLabel')}
              </label>
              <input
                id="custom-exercise-name"
                type="text"
                value={customName}
                onChange={(e) => {
                  setCustomName(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder={t('exercisePicker.customNamePlaceholder')}
                className="w-full rounded-xl border border-subtle bg-input px-3.5 py-2.5 text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
              />
              {formError && (
                <p className="mt-1.5 text-xs font-medium text-danger">{t(formError)}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="custom-exercise-muscle"
                className="mb-1.5 block text-xs font-semibold text-secondary"
              >
                {t('exercisePicker.muscleGroupLabel')}
              </label>
              <select
                id="custom-exercise-muscle"
                value={customMuscle}
                onChange={(e) => setCustomMuscle(e.target.value as MuscleGroup)}
                className="w-full rounded-xl border border-subtle bg-input px-3.5 py-2.5 text-sm text-primary focus:border-accent focus:outline-none"
              >
                {ALL_MUSCLE_GROUPS.map((group) => (
                  <option key={group} value={group}>
                    {t(`muscleGroups.${group}`)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="custom-exercise-type"
                className="mb-1.5 block text-xs font-semibold text-secondary"
              >
                {t('exercisePicker.typeLabel')}
              </label>
              <select
                id="custom-exercise-type"
                value={customType}
                onChange={(e) => setCustomType(e.target.value as ExerciseType)}
                className="w-full rounded-xl border border-subtle bg-input px-3.5 py-2.5 text-sm text-primary focus:border-accent focus:outline-none"
              >
                {EXERCISE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`exerciseTypes.${type}`)}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[2.875rem] w-full items-center justify-center gap-2 rounded-xl bg-accent py-3 text-sm font-bold text-accent-contrast transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              <PlusIcon className="h-4 w-4" />
              <span>{t('exercisePicker.createAndAdd')}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
