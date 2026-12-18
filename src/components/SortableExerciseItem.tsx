import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useTranslation } from 'react-i18next';
import { getExerciseDisplayName } from '../domain/exerciseDisplay';
import type { ExerciseType, RoutineExerciseWithDetails } from '../domain/types';
import { clampTargetSets } from '../domain/workoutLogic';
import { GripVerticalIcon, TrashIcon } from './Icons';

interface SortableExerciseItemProps {
  item: RoutineExerciseWithDetails;
  onChangeTargetSets: (routineExerciseId: string, nextSets: number) => void;
  onRemove: (routineExerciseId: string) => void;
}

export function SortableExerciseItem({
  item,
  onChangeTargetSets,
  onRemove,
}: SortableExerciseItemProps) {
  const { t } = useTranslation();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const getShortTypeLabel = (type: ExerciseType) => {
    if (type === 'bodyweight') return t('exerciseTypes.shortBodyweight');
    if (type === 'duration') return t('exerciseTypes.shortDuration');
    return t('exerciseTypes.shortWeightReps');
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2.5 transition-colors ${
        isDragging
          ? 'z-10 border-accent bg-elevated shadow-lg'
          : 'border-subtle/80 bg-input'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={t('routines.dragExerciseHandle')}
          className="flex h-9 w-8 touch-none cursor-grab items-center justify-center rounded-lg text-muted hover:bg-elevated hover:text-primary active:cursor-grabbing"
        >
          <GripVerticalIcon className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-semibold text-primary">
              {getExerciseDisplayName(item.exercise, t)}
            </p>
            {item.exercise.is_custom && (
              <span className="shrink-0 rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                {t('routines.customBadge')}
              </span>
            )}
          </div>
          <p className="text-xs text-muted">
            {t(`muscleGroups.${item.exercise.muscle_group}`)} · {getShortTypeLabel(item.exercise.type)}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <div className="inline-flex items-center rounded-xl border border-subtle bg-surface">
          <button
            type="button"
            onClick={() => onChangeTargetSets(item.id, clampTargetSets(item.target_sets - 1))}
            aria-label={t('routines.decreaseSets')}
            className="flex h-8 w-8 items-center justify-center text-sm font-bold text-secondary hover:text-accent"
          >
            −
          </button>
          <span className="min-w-[3.75rem] text-center text-xs font-semibold tabular-nums text-primary">
            {item.target_sets} {t('routines.setsLabel')}
          </span>
          <button
            type="button"
            onClick={() => onChangeTargetSets(item.id, clampTargetSets(item.target_sets + 1))}
            aria-label={t('routines.increaseSets')}
            className="flex h-8 w-8 items-center justify-center text-sm font-bold text-secondary hover:text-accent"
          >
            +
          </button>
        </div>

        <button
          type="button"
          onClick={() => onRemove(item.id)}
          aria-label={t('routines.removeExercise')}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-danger-soft hover:text-danger"
        >
          <TrashIcon className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
