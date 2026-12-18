import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { RoutineDayWithExercises } from '../domain/types';
import {
  CheckIcon,
  CloseIcon,
  GripVerticalIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  TrashIcon,
} from './Icons';
import { SortableExerciseItem } from './SortableExerciseItem';

interface SortableDayItemProps {
  day: RoutineDayWithExercises;
  hasActiveWorkout: boolean;
  onRenameDay: (dayId: string, name: string) => Promise<void>;
  onDeleteDay: (dayId: string) => Promise<void>;
  onOpenExercisePicker: (dayId: string) => void;
  onChangeTargetSets: (routineExerciseId: string, targetSets: number) => void;
  onRemoveExercise: (routineExerciseId: string) => void;
  onReorderExercises: (dayId: string, orderedRoutineExerciseIds: string[]) => void;
  onStartWorkout: (day: RoutineDayWithExercises) => void;
}

export function SortableDayItem({
  day,
  hasActiveWorkout,
  onRenameDay,
  onDeleteDay,
  onOpenExercisePicker,
  onChangeTargetSets,
  onRemoveExercise,
  onReorderExercises,
  onStartWorkout,
}: SortableDayItemProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(day.name);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: day.id,
  });

  const exerciseSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const handleRenameSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) return;
    await onRenameDay(day.id, trimmed);
    setEditing(false);
  };

  const handleExerciseDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = day.exercises.findIndex((item) => item.id === active.id);
    const newIndex = day.exercises.findIndex((item) => item.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(day.exercises, oldIndex, newIndex);
    onReorderExercises(
      day.id,
      reordered.map((item) => item.id),
    );
  };

  const handleStartClick = () => {
    if (day.exercises.length === 0) {
      setStartError('routines.cannotStartEmpty');
      return;
    }
    if (hasActiveWorkout) {
      setStartError('routines.workoutAlreadyActive');
      return;
    }
    setStartError(null);
    onStartWorkout(day);
  };

  return (
    <section
      ref={setNodeRef}
      style={style}
      className={`rounded-2xl border bg-surface p-4 shadow-xs transition-shadow ${
        isDragging ? 'z-20 border-accent shadow-xl' : 'border-subtle'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={t('routines.dragDayHandle')}
            className="flex h-9 w-9 touch-none cursor-grab items-center justify-center rounded-xl text-muted hover:bg-elevated hover:text-primary active:cursor-grabbing"
          >
            <GripVerticalIcon className="h-4 w-4" />
          </button>

          {editing ? (
            <form
              onSubmit={(e) => void handleRenameSubmit(e)}
              className="flex flex-1 items-center gap-1.5"
            >
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                autoFocus
                className="min-w-0 flex-1 rounded-xl border border-accent bg-input px-3 py-1.5 text-sm font-semibold text-primary focus:outline-none"
              />
              <button
                type="submit"
                aria-label={t('routines.save')}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-accent-contrast hover:bg-accent-hover"
              >
                <CheckIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={t('routines.cancel')}
                onClick={() => {
                  setDraftName(day.name);
                  setEditing(false);
                }}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-elevated text-secondary hover:text-primary"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-primary">{day.name}</h2>
              <p className="text-xs text-muted tabular-nums">
                {t('routines.exerciseCount', { count: day.exercises.length })}
              </p>
            </div>
          )}
        </div>

        {!editing && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setDraftName(day.name);
                setEditing(true);
              }}
              aria-label={t('routines.editDayName')}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-muted hover:bg-elevated hover:text-primary"
            >
              <PencilIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setConfirmingDelete((prev) => !prev)}
              aria-label={t('routines.deleteDay')}
              className="flex h-9 w-9 items-center justify-center rounded-xl text-muted hover:bg-danger-soft hover:text-danger"
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {confirmingDelete && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5">
          <p className="text-xs font-medium text-danger">{t('routines.confirmDeleteDay')}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmingDelete(false)}
              className="rounded-lg bg-surface px-3 py-1.5 text-xs font-semibold text-secondary hover:text-primary"
            >
              {t('routines.cancel')}
            </button>
            <button
              type="button"
              onClick={() => void onDeleteDay(day.id)}
              className="rounded-lg bg-danger px-3 py-1.5 text-xs font-semibold text-danger-contrast"
            >
              {t('routines.deleteDay')}
            </button>
          </div>
        </div>
      )}

      <div className="mt-3 space-y-2">
        {day.exercises.length === 0 ? (
          <p className="rounded-xl border border-dashed border-subtle px-3 py-4 text-center text-xs text-muted">
            {t('routines.noExercisesInDay')}
          </p>
        ) : (
          <DndContext
            sensors={exerciseSensors}
            collisionDetection={closestCenter}
            onDragEnd={handleExerciseDragEnd}
          >
            <SortableContext
              items={day.exercises.map((item) => item.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-1.5">
                {day.exercises.map((item) => (
                  <SortableExerciseItem
                    key={item.id}
                    item={item}
                    onChangeTargetSets={onChangeTargetSets}
                    onRemove={onRemoveExercise}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>
        )}
      </div>

      {startError && <p className="mt-2.5 text-xs font-medium text-warning">{t(startError)}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setStartError(null);
            onOpenExercisePicker(day.id);
          }}
          className="inline-flex min-h-[2.75rem] flex-1 items-center justify-center gap-1.5 rounded-xl border border-subtle bg-elevated px-3.5 py-2.5 text-xs font-semibold text-primary transition-colors hover:border-accent/50"
        >
          <PlusIcon className="h-4 w-4" />
          <span>{t('routines.addExercise')}</span>
        </button>

        <button
          type="button"
          onClick={handleStartClick}
          className="inline-flex min-h-[2.75rem] flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-3.5 py-2.5 text-xs font-bold text-accent-contrast transition-colors hover:bg-accent-hover"
        >
          <PlayIcon className="h-3.5 w-3.5" />
          <span>{t('routines.startWorkout')}</span>
        </button>
      </div>
    </section>
  );
}
