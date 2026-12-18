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
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ExercisePickerModal } from '../components/ExercisePickerModal';
import { PlusIcon } from '../components/Icons';
import { RoutineDetailView } from '../components/RoutineDetailView';
import { SortableDayItem } from '../components/SortableDayItem';
import type { CreateCustomExerciseInput } from '../db/repositories';
import type { Exercise, RoutineDayWithExercises } from '../domain/types';
import { suggestNextDayName } from '../domain/workoutLogic';

interface RoutinesPageProps {
  loading: boolean;
  days: RoutineDayWithExercises[];
  exercises: Exercise[];
  hasActiveWorkout: boolean;
  resetSelectionToken?: number;
  onCreateDay: (name: string) => Promise<void>;
  onRenameDay: (dayId: string, name: string) => Promise<void>;
  onDeleteDay: (dayId: string) => Promise<void>;
  onReorderDays: (orderedDayIds: string[]) => Promise<void>;
  onAddExerciseToDay: (dayId: string, exerciseId: string) => Promise<void>;
  onCreateCustomExerciseAndAdd: (
    dayId: string,
    input: CreateCustomExerciseInput,
  ) => Promise<void>;
  onChangeTargetSets: (routineExerciseId: string, targetSets: number) => Promise<void>;
  onRemoveExercise: (routineExerciseId: string) => Promise<void>;
  onReorderExercises: (dayId: string, orderedRoutineExerciseIds: string[]) => Promise<void>;
  onStartWorkout: (day: RoutineDayWithExercises) => void;
}

export function RoutinesPage({
  loading,
  days,
  exercises,
  hasActiveWorkout,
  resetSelectionToken = 0,
  onCreateDay,
  onRenameDay,
  onDeleteDay,
  onReorderDays,
  onAddExerciseToDay,
  onCreateCustomExerciseAndAdd,
  onChangeTargetSets,
  onRemoveExercise,
  onReorderExercises,
  onStartWorkout,
}: RoutinesPageProps) {
  const { t } = useTranslation();
  const [newDayName, setNewDayName] = useState('');
  const [selectedDayId, setSelectedDayId] = useState<string | null>(null);
  const [pickerDayId, setPickerDayId] = useState<string | null>(null);

  const daySensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const selectedDay = selectedDayId
    ? (days.find((day) => day.id === selectedDayId) ?? null)
    : null;

  useEffect(() => {
    if (selectedDayId !== null && !days.some((day) => day.id === selectedDayId)) {
      setSelectedDayId(null);
      setPickerDayId(null);
    }
  }, [days, selectedDayId]);

  useEffect(() => {
    if (resetSelectionToken > 0) {
      setSelectedDayId(null);
      setPickerDayId(null);
    }
  }, [resetSelectionToken]);

  const handleAddDay = async (event: FormEvent) => {
    event.preventDefault();
    const resolvedName =
      newDayName.trim() || suggestNextDayName(days.length, t('routines.defaultDayPrefix'));
    setNewDayName('');
    await onCreateDay(resolvedName);
  };

  const handleDeleteDay = async (dayId: string) => {
    await onDeleteDay(dayId);
    setSelectedDayId((current) => (current === dayId ? null : current));
    setPickerDayId((current) => (current === dayId ? null : current));
  };

  const handleDayDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = days.findIndex((day) => day.id === active.id);
    const newIndex = days.findIndex((day) => day.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(days, oldIndex, newIndex);
    void onReorderDays(reordered.map((day) => day.id));
  };

  if (loading) {
    return (
      <div className="py-12 text-center text-sm text-muted">{t('app.loading')}</div>
    );
  }

  return (
    <div className="space-y-5">
      {selectedDay ? (
        <RoutineDetailView
          key={selectedDay.id}
          day={selectedDay}
          hasActiveWorkout={hasActiveWorkout}
          onBack={() => {
            setSelectedDayId(null);
            setPickerDayId(null);
          }}
          onRenameDay={onRenameDay}
          onDeleteDay={handleDeleteDay}
          onOpenExercisePicker={setPickerDayId}
          onChangeTargetSets={(id, sets) => void onChangeTargetSets(id, sets)}
          onRemoveExercise={(id) => void onRemoveExercise(id)}
          onReorderExercises={(dayId, ids) => void onReorderExercises(dayId, ids)}
          onStartWorkout={onStartWorkout}
        />
      ) : (
        <>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-primary">
              {t('routines.title')}
            </h1>
            <p className="mt-1 text-sm text-secondary">{t('routines.subtitle')}</p>
          </div>

          <form onSubmit={(event) => void handleAddDay(event)} className="flex gap-2">
            <input
              type="text"
              value={newDayName}
              onChange={(event) => setNewDayName(event.target.value)}
              placeholder={t('routines.newDayPlaceholder')}
              className="min-w-0 flex-1 rounded-xl border border-subtle bg-input px-3.5 py-2.5 text-sm text-primary placeholder:text-muted focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex min-h-[2.75rem] shrink-0 items-center gap-1.5 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast transition-colors hover:bg-accent-hover"
            >
              <PlusIcon className="h-4 w-4" />
              <span>{t('routines.addDay')}</span>
            </button>
          </form>

          {days.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-subtle bg-surface px-6 py-10 text-center">
              <h2 className="text-base font-semibold text-primary">
                {t('routines.emptyTitle')}
              </h2>
              <p className="mt-1.5 text-sm text-secondary">{t('routines.emptyDescription')}</p>
            </div>
          ) : (
            <DndContext
              sensors={daySensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDayDragEnd}
            >
              <SortableContext
                items={days.map((day) => day.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="space-y-2.5">
                  {days.map((day) => (
                    <SortableDayItem
                      key={day.id}
                      day={day}
                      hasActiveWorkout={hasActiveWorkout}
                      onSelectDay={setSelectedDayId}
                      onStartWorkout={onStartWorkout}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
        </>
      )}

      {pickerDayId && (
        <ExercisePickerModal
          exercises={exercises}
          onSelectExercise={(exerciseId) => onAddExerciseToDay(pickerDayId, exerciseId)}
          onCreateCustomExercise={(input) => onCreateCustomExerciseAndAdd(pickerDayId, input)}
          onClose={() => setPickerDayId(null)}
        />
      )}
    </div>
  );
}
