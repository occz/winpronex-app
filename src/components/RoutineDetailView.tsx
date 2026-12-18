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
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { RoutineDayWithExercises } from '../domain/types';
import {
  ArrowLeftIcon,
  CheckIcon,
  CloseIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  TrashIcon,
} from './Icons';
import { SortableExerciseItem } from './SortableExerciseItem';

interface RoutineDetailViewProps {
  day: RoutineDayWithExercises;
  hasActiveWorkout: boolean;
  onBack: () => void;
  onRenameDay: (dayId: string, name: string) => Promise<void>;
  onDeleteDay: (dayId: string) => Promise<void>;
  onOpenExercisePicker: (dayId: string) => void;
  onChangeTargetSets: (routineExerciseId: string, targetSets: number) => void;
  onRemoveExercise: (routineExerciseId: string) => void;
  onReorderExercises: (dayId: string, orderedRoutineExerciseIds: string[]) => void;
  onStartWorkout: (day: RoutineDayWithExercises) => void;
}

export function RoutineDetailView({
  day,
  hasActiveWorkout,
  onBack,
  onRenameDay,
  onDeleteDay,
  onOpenExercisePicker,
  onChangeTargetSets,
  onRemoveExercise,
  onReorderExercises,
  onStartWorkout,
}: RoutineDetailViewProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(day.name);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const exerciseSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const canStart = day.exercises.length > 0 && !hasActiveWorkout;
  const startDisabledReason =
    day.exercises.length === 0
      ? t('routines.cannotStartEmpty')
      : hasActiveWorkout
        ? t('routines.workoutAlreadyActive')
        : undefined;

  const handleRenameSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) return;
    await onRenameDay(day.id, trimmed);
    setEditing(false);
  };

  const handleCancelRename = () => {
    setDraftName(day.name);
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

  return (
    <section className="space-y-4" data-testid="routine-detail-view">
      <div className="rounded-2xl border border-subtle bg-surface p-4 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[2.25rem] items-center gap-1.5 rounded-xl bg-elevated px-3 py-1.5 text-xs font-semibold text-secondary transition-colors hover:text-primary"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            <span>{t('routines.backToRoutines')}</span>
          </button>

          {!editing && (
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setDraftName(day.name);
                  setConfirmingDelete(false);
                  setEditing(true);
                }}
                aria-label={t('routines.editDayName')}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-muted transition-colors hover:bg-elevated hover:text-primary"
              >
                <PencilIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmingDelete((prev) => !prev)}
                aria-label={t('routines.deleteDay')}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-muted transition-colors hover:bg-danger-soft hover:text-danger"
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        <div className="mt-3">
          {editing ? (
            <form
              onSubmit={(event) => void handleRenameSubmit(event)}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={draftName}
                onChange={(event) => setDraftName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.preventDefault();
                    handleCancelRename();
                  }
                }}
                aria-label={t('routines.dayNameInputAria')}
                autoFocus
                className="min-w-0 flex-1 rounded-xl border border-accent bg-input px-3 py-2 text-base font-semibold text-primary focus:outline-none"
              />
              <button
                type="submit"
                aria-label={t('routines.save')}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-contrast transition-colors hover:bg-accent-hover"
              >
                <CheckIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={t('routines.cancel')}
                onClick={handleCancelRename}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-elevated text-secondary transition-colors hover:text-primary"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <div className="min-w-0">
              <h1 className="truncate text-xl font-bold tracking-tight text-primary">
                {day.name}
              </h1>
              <p className="mt-0.5 text-xs font-medium text-muted tabular-nums">
                {t('routines.exerciseCount', { count: day.exercises.length })}
              </p>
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
                className="rounded-lg bg-surface px-3 py-1.5 text-xs font-semibold text-secondary transition-colors hover:text-primary"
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

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!canStart}
            title={startDisabledReason}
            onClick={() => {
              if (!canStart) return;
              onStartWorkout(day);
            }}
            className="inline-flex min-h-[2.75rem] flex-1 items-center justify-center gap-1.5 rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-accent-contrast transition-colors hover:bg-accent-hover disabled:cursor-not-allowed disabled:bg-elevated disabled:text-muted disabled:opacity-60"
          >
            <PlayIcon className="h-3.5 w-3.5" />
            <span>{t('routines.startWorkout')}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenExercisePicker(day.id)}
            className="inline-flex min-h-[2.75rem] flex-1 items-center justify-center gap-1.5 rounded-xl border border-subtle bg-elevated px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:border-accent/50"
          >
            <PlusIcon className="h-4 w-4" />
            <span>{t('routines.addExercise')}</span>
          </button>
        </div>

        {hasActiveWorkout && (
          <p className="mt-2.5 text-xs font-medium text-warning">
            {t('routines.workoutAlreadyActive')}
          </p>
        )}
      </div>

      <div className="space-y-2">
        {day.exercises.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-subtle bg-surface px-5 py-8 text-center text-sm text-muted">
            {t('routines.noExercisesInDay')}
          </div>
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
              <div className="space-y-2">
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
    </section>
  );
}
