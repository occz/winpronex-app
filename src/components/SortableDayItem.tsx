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
      className={`rounded-2xl border bg-slate-900/90 p-4 transition-shadow ${
        isDragging ? 'z-20 border-sky-500 shadow-2xl' : 'border-slate-800'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={t('routines.dragDayHandle')}
            className="touch-none cursor-grab rounded-lg p-1.5 text-slate-500 hover:bg-slate-800 hover:text-slate-200 active:cursor-grabbing"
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
                className="min-w-0 flex-1 rounded-lg border border-sky-500 bg-slate-950 px-2.5 py-1.5 text-sm font-semibold text-slate-100 focus:outline-none"
              />
              <button
                type="submit"
                aria-label={t('routines.save')}
                className="rounded-lg bg-sky-500 p-1.5 text-slate-950 hover:bg-sky-400"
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
                className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-slate-50">{day.name}</h2>
              <p className="text-xs text-slate-400">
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
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              <PencilIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setConfirmingDelete((prev) => !prev)}
              aria-label={t('routines.deleteDay')}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-400"
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {confirmingDelete && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5">
          <p className="text-xs text-rose-200">{t('routines.confirmDeleteDay')}</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmingDelete(false)}
              className="rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              {t('routines.cancel')}
            </button>
            <button
              type="button"
              onClick={() => void onDeleteDay(day.id)}
              className="rounded-lg bg-rose-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-400"
            >
              {t('routines.deleteDay')}
            </button>
          </div>
        </div>
      )}

      <div className="mt-3 space-y-2">
        {day.exercises.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-800 px-3 py-4 text-center text-xs text-slate-400">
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

      {startError && <p className="mt-2.5 text-xs text-amber-300">{t(startError)}</p>}

      <div className="mt-3.5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setStartError(null);
            onOpenExercisePicker(day.id);
          }}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800"
        >
          <PlusIcon className="h-4 w-4" />
          <span>{t('routines.addExercise')}</span>
        </button>

        <button
          type="button"
          onClick={handleStartClick}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-sky-500 px-3 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-400"
        >
          <PlayIcon className="h-3.5 w-3.5" />
          <span>{t('routines.startWorkout')}</span>
        </button>
      </div>
    </section>
  );
}
