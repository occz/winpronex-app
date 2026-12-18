import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WinpronexDatabase } from '../db/database';
import { exercisesRepository, routinesRepository } from '../db/repositories';
import { filterExercisesByLanguage } from '../domain/exerciseDisplay';
import i18n, { setAppLanguage } from '../i18n';

describe('routinesRepository & exercise catalog search', () => {
  let testDb: WinpronexDatabase;

  beforeEach(async () => {
    testDb = new WinpronexDatabase(`WinpronexRoutinesTest_${crypto.randomUUID()}`);
    await exercisesRepository.ensureSeeded(testDb);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('creates, renames, reorders, and soft-deletes routine days with compacted order_index', async () => {
    const routine = await routinesRepository.ensureDefaultRoutine('Mi Rutina', testDb);
    const dayA = await routinesRepository.createDay(routine.id, 'Día A', testDb);
    const dayB = await routinesRepository.createDay(routine.id, 'Día B', testDb);
    const dayC = await routinesRepository.createDay(routine.id, 'Día C', testDb);

    // Reorder: C, A, B
    await routinesRepository.reorderDays([dayC.id, dayA.id, dayB.id], testDb);

    let days = await routinesRepository.getRoutineDaysWithExercises(routine.id, testDb);
    expect(days.map((d) => d.name)).toEqual(['Día C', 'Día A', 'Día B']);
    expect(days.map((d) => d.order_index)).toEqual([0, 1, 2]);

    // Rename Día A
    await routinesRepository.updateDayName(dayA.id, 'Día A — Empuje', testDb);

    // Soft-delete Día C
    await routinesRepository.deleteDay(dayC.id, testDb);
    const deletedRaw = await testDb.routine_days.get(dayC.id);
    expect(deletedRaw?.deleted_at).not.toBeNull();
    expect(deletedRaw?.sync_status).toBe('pending');

    days = await routinesRepository.getRoutineDaysWithExercises(routine.id, testDb);
    expect(days.map((d) => d.name)).toEqual(['Día A — Empuje', 'Día B']);
    expect(days.map((d) => d.order_index)).toEqual([0, 1]);
  });

  it('adds preloaded + custom exercises and persists exercise reordering within a day', async () => {
    const routine = await routinesRepository.ensureDefaultRoutine('Mi Rutina', testDb);
    const day = await routinesRepository.createDay(routine.id, 'Día A', testDb);
    const allExercises = await exercisesRepository.getAllActive(testDb);

    const bench = allExercises.find((e) => e.i18n_key === 'exercises.bench_press_barbell')!;
    const plank = allExercises.find((e) => e.i18n_key === 'exercises.plank')!;
    const custom = await exercisesRepository.createCustom(
      {
        name: 'Remo Hammer',
        muscle_group: 'back',
        type: 'weight_reps',
      },
      testDb,
    );

    expect(custom.is_custom).toBe(true);
    expect(custom.i18n_key).toBeNull();
    expect(custom.user_id).toBeNull();

    const re1 = await routinesRepository.addExerciseToDay(day.id, bench.id, 4, testDb);
    const re2 = await routinesRepository.addExerciseToDay(day.id, plank.id, 3, testDb);
    const re3 = await routinesRepository.addExerciseToDay(day.id, custom.id, 3, testDb);

    // Reorder: custom, bench, plank
    await routinesRepository.reorderExercisesInDay(day.id, [re3.id, re1.id, re2.id], testDb);

    const days = await routinesRepository.getRoutineDaysWithExercises(routine.id, testDb);
    expect(days[0].exercises.map((e) => e.id)).toEqual([re3.id, re1.id, re2.id]);
    expect(days[0].exercises.map((e) => e.order_index)).toEqual([0, 1, 2]);
    expect(days[0].exercises[1].target_sets).toBe(4);
  });

  it('filters catalog exercises by active language (ES vs EN)', async () => {
    const allExercises = await exercisesRepository.getAllActive(testDb);

    await setAppLanguage('es');
    const esPlankMatches = filterExercisesByLanguage(allExercises, 'Plancha', 'all', i18n.t);
    expect(esPlankMatches.some((e) => e.i18n_key === 'exercises.plank')).toBe(true);

    await setAppLanguage('en');
    const enPlankMatches = filterExercisesByLanguage(allExercises, 'Plank', 'all', i18n.t);
    expect(enPlankMatches.some((e) => e.i18n_key === 'exercises.plank')).toBe(true);

    const esQueryInEn = filterExercisesByLanguage(allExercises, 'Plancha', 'all', i18n.t);
    expect(esQueryInEn).toHaveLength(0);
  });
});
