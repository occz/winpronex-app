import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useTranslation } from 'react-i18next';
import type { RoutineDayWithExercises } from '../domain/types';
import { ChevronRightIcon, GripVerticalIcon, PlayIcon } from './Icons';

interface SortableDayItemProps {
  day: RoutineDayWithExercises;
  hasActiveWorkout: boolean;
  onSelectDay: (dayId: string) => void;
  onStartWorkout: (day: RoutineDayWithExercises) => void;
}

export function SortableDayItem({
  day,
  hasActiveWorkout,
  onSelectDay,
  onStartWorkout,
}: SortableDayItemProps) {
  const { t } = useTranslation();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: day.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const canStart = day.exercises.length > 0 && !hasActiveWorkout;
  const startDisabledReason =
    day.exercises.length === 0
      ? t('routines.cannotStartEmpty')
      : hasActiveWorkout
        ? t('routines.workoutAlreadyActive')
        : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-testid={`routine-row-${day.id}`}
      onClick={() => onSelectDay(day.id)}
      className={`flex cursor-pointer items-center gap-2 rounded-2xl border bg-surface px-2.5 py-2 shadow-xs transition-colors ${
        isDragging
          ? 'z-20 border-accent shadow-xl'
          : 'border-subtle hover:border-accent/40'
      }`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        onClick={(event) => event.stopPropagation()}
        aria-label={t('routines.dragDayHandle')}
        className="flex h-9 w-9 shrink-0 touch-none cursor-grab items-center justify-center rounded-xl text-muted transition-colors hover:bg-elevated hover:text-primary active:cursor-grabbing"
      >
        <GripVerticalIcon className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onSelectDay(day.id);
        }}
        aria-label={t('routines.openDayAria', { name: day.name })}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-1.5 py-1.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-primary">
          {day.name}
        </span>
        <span className="shrink-0 rounded-lg bg-elevated px-2 py-0.5 text-xs font-medium text-muted tabular-nums">
          {t('routines.exerciseCountShort', { count: day.exercises.length })}
        </span>
      </button>

      <div
        className="flex shrink-0 items-center"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          disabled={!canStart}
          onClick={(event) => {
            event.stopPropagation();
            if (!canStart) return;
            onStartWorkout(day);
          }}
          aria-label={t('routines.startWorkout')}
          title={startDisabledReason}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-accent-contrast transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-elevated disabled:text-muted disabled:opacity-60"
        >
          <PlayIcon className="h-3.5 w-3.5" />
        </button>
      </div>

      <span
        aria-hidden="true"
        className="flex h-9 w-6 shrink-0 items-center justify-center text-muted"
      >
        <ChevronRightIcon className="h-4 w-4" />
      </span>
    </div>
  );
}
