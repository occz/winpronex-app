import { useCallback, useEffect, useRef, useState } from 'react';
import {
  exercisesRepository,
  routinesRepository,
  type CreateCustomExerciseInput,
} from '../db/repositories';
import type { Exercise, RoutineDayWithExercises } from '../domain/types';

export function useRoutines(defaultRoutineName: string) {
  const initialRoutineNameRef = useRef(defaultRoutineName);
  const [routineId, setRoutineId] = useState<string | null>(null);
  const [days, setDays] = useState<RoutineDayWithExercises[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);

  const refreshData = useCallback(async (targetRoutineId: string) => {
    const [loadedDays, loadedExercises] = await Promise.all([
      routinesRepository.getRoutineDaysWithExercises(targetRoutineId),
      exercisesRepository.getAllActive(),
    ]);
    setDays(loadedDays);
    setExercises(loadedExercises);
  }, []);

  const bootstrap = useCallback(async () => {
    await exercisesRepository.ensureSeeded();
    const routine = await routinesRepository.ensureDefaultRoutine(
      initialRoutineNameRef.current,
    );
    setRoutineId(routine.id);
    await refreshData(routine.id);
    setLoading(false);
  }, [refreshData]);

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        await exercisesRepository.ensureSeeded();
        const routine = await routinesRepository.ensureDefaultRoutine(
          initialRoutineNameRef.current,
        );
        if (cancelled) return;
        setRoutineId(routine.id);
        await refreshData(routine.id);
        if (!cancelled) {
          setLoading(false);
        }
      } catch {
        // Ignore transient IndexedDB closure errors on unmount
      }
    }

    void init();

    return () => {
      cancelled = true;
    };
  }, [refreshData]);

  const createDay = useCallback(
    async (name: string) => {
      if (!routineId) return;
      await routinesRepository.createDay(routineId, name);
      await refreshData(routineId);
    },
    [routineId, refreshData],
  );

  const updateDayName = useCallback(
    async (dayId: string, name: string) => {
      if (!routineId) return;
      await routinesRepository.updateDayName(dayId, name);
      await refreshData(routineId);
    },
    [routineId, refreshData],
  );

  const deleteDay = useCallback(
    async (dayId: string) => {
      if (!routineId) return;
      await routinesRepository.deleteDay(dayId);
      await refreshData(routineId);
    },
    [routineId, refreshData],
  );

  const reorderDays = useCallback(
    async (orderedDayIds: string[]) => {
      if (!routineId) return;
      setDays((prev) => {
        const map = new Map(prev.map((d) => [d.id, d]));
        return orderedDayIds
          .map((id, index) => {
            const item = map.get(id);
            return item ? { ...item, order_index: index } : null;
          })
          .filter((item): item is RoutineDayWithExercises => item !== null);
      });
      await routinesRepository.reorderDays(orderedDayIds);
      await refreshData(routineId);
    },
    [routineId, refreshData],
  );

  const addExerciseToDay = useCallback(
    async (dayId: string, exerciseId: string, targetSets = 3) => {
      if (!routineId) return;
      await routinesRepository.addExerciseToDay(dayId, exerciseId, targetSets);
      await refreshData(routineId);
    },
    [routineId, refreshData],
  );

  const createCustomExerciseAndAdd = useCallback(
    async (dayId: string, input: CreateCustomExerciseInput, targetSets = 3) => {
      if (!routineId) return;
      const created = await exercisesRepository.createCustom(input);
      await routinesRepository.addExerciseToDay(dayId, created.id, targetSets);
      await refreshData(routineId);
    },
    [routineId, refreshData],
  );

  const updateTargetSets = useCallback(
    async (routineExerciseId: string, targetSets: number) => {
      if (!routineId) return;
      await routinesRepository.updateRoutineExerciseTargetSets(routineExerciseId, targetSets);
      await refreshData(routineId);
    },
    [routineId, refreshData],
  );

  const removeExerciseFromDay = useCallback(
    async (routineExerciseId: string) => {
      if (!routineId) return;
      await routinesRepository.removeExerciseFromDay(routineExerciseId);
      await refreshData(routineId);
    },
    [routineId, refreshData],
  );

  const reorderExercisesInDay = useCallback(
    async (dayId: string, orderedRoutineExerciseIds: string[]) => {
      if (!routineId) return;
      setDays((prev) =>
        prev.map((day) => {
          if (day.id !== dayId) return day;
          const map = new Map(day.exercises.map((ex) => [ex.id, ex]));
          const reordered = orderedRoutineExerciseIds
            .map((id, index) => {
              const item = map.get(id);
              return item ? { ...item, order_index: index } : null;
            })
            .filter((item): item is NonNullable<typeof item> => item !== null);
          return { ...day, exercises: reordered };
        }),
      );
      await routinesRepository.reorderExercisesInDay(dayId, orderedRoutineExerciseIds);
      await refreshData(routineId);
    },
    [routineId, refreshData],
  );

  return {
    loading,
    days,
    exercises,
    reload: bootstrap,
    createDay,
    updateDayName,
    deleteDay,
    reorderDays,
    addExerciseToDay,
    createCustomExerciseAndAdd,
    updateTargetSets,
    removeExerciseFromDay,
    reorderExercisesInDay,
  };
}
