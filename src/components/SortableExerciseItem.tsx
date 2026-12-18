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
          ? 'z-10 border-sky-500 bg-slate-800 shadow-lg'
          : 'border-slate-800/80 bg-slate-950/70'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label={t('routines.dragExerciseHandle')}
          className="touch-none cursor-grab rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-slate-200 active:cursor-grabbing"
        >
          <GripVerticalIcon className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-medium text-slate-100">
              {getExerciseDisplayName(item.exercise, t)}
            </p>
            {item.exercise.is_custom && (
              <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                {t('routines.customBadge')}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400">
            {t(`muscleGroups.${item.exercise.muscle_group}`)} · {getShortTypeLabel(item.exercise.type)}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <div className="inline-flex items-center rounded-lg border border-slate-800 bg-slate-900">
          <button
            type="button"
            onClick={() => onChangeTargetSets(item.id, clampTargetSets(item.target_sets - 1))}
            aria-label={t('routines.decreaseSets')}
            className="px-2 py-1 text-xs font-bold text-slate-300 hover:text-sky-400"
          >
            −
          </button>
          <span className="min-w-[3.75rem] text-center text-xs font-medium text-slate-200">
            {item.target_sets} {t('routines.setsLabel')}
          </span>
          <button
            type="button"
            onClick={() => onChangeTargetSets(item.id, clampTargetSets(item.target_sets + 1))}
            aria-label={t('routines.increaseSets')}
            className="px-2 py-1 text-xs font-bold text-slate-300 hover:text-sky-400"
          >
            +
          </button>
        </div>

        <button
          type="button"
          onClick={() => onRemove(item.id)}
          aria-label={t('routines.removeExercise')}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-500/10 hover:text-rose-400"
        >
          <TrashIcon className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
