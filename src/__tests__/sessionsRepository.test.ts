import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WinpronexDatabase } from '../db/database';
import { exercisesRepository, routinesRepository, sessionsRepository } from '../db/repositories';
import { formatPreviousSetReference } from '../domain/workoutLogic';
import i18n, { setAppLanguage } from '../i18n';

describe('sessionsRepository persistence and Previous column lookup', () => {
  let testDb: WinpronexDatabase;

  beforeEach(async () => {
    testDb = new WinpronexDatabase(`WinpronexSessionsTest_${crypto.randomUUID()}`);
    await exercisesRepository.ensureSeeded(testDb);
    await setAppLanguage('es');
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('returns empty previous history on first session and formats "-"', async () => {
    const allExercises = await exercisesRepository.getAllActive(testDb);
    const bench = allExercises.find((e) => e.i18n_key === 'exercises.bench_press_barbell')!;

    const previous = await sessionsRepository.getPreviousSetsForExercises([bench.id], testDb);
    expect(previous[bench.id]).toEqual({});
    expect(formatPreviousSetReference(previous[bench.id][1], bench.type, i18n.t)).toBe('-');
  });

  it('persists workout_sessions and workout_sets and retrieves latest completed sets per exercise', async () => {
    const routine = await routinesRepository.ensureDefaultRoutine('Mi Rutina', testDb);
    const dayA = await routinesRepository.createDay(routine.id, 'Día A', testDb);
    const dayB = await routinesRepository.createDay(routine.id, 'Día B', testDb);

    const allExercises = await exercisesRepository.getAllActive(testDb);
    const bench = allExercises.find((e) => e.i18n_key === 'exercises.bench_press_barbell')!;
    const pullUp = allExercises.find((e) => e.i18n_key === 'exercises.pull_up')!;
    const plank = allExercises.find((e) => e.i18n_key === 'exercises.plank')!;

    // Session 1: Bench + Pull-Up + Plank
    const session1 = await sessionsRepository.saveCompletedSession(
      {
        routine_day_id: dayA.id,
        started_at: '2026-12-10T10:00:00.000Z',
        finished_at: '2026-12-10T10:45:00.000Z',
        duration_sec: 2700,
        sets: [
          {
            exercise_id: bench.id,
            set_number: 1,
            weight_kg: 60,
            reps: 10,
            duration_sec: null,
            completed: true,
            completed_at: '2026-12-10T10:05:00.000Z',
          },
          {
            exercise_id: bench.id,
            set_number: 2,
            weight_kg: 65,
            reps: 8,
            duration_sec: null,
            completed: true,
            completed_at: '2026-12-10T10:08:00.000Z',
          },
          {
            exercise_id: pullUp.id,
            set_number: 1,
            weight_kg: null,
            reps: 12,
            duration_sec: null,
            completed: true,
            completed_at: '2026-12-10T10:15:00.000Z',
          },
          {
            exercise_id: pullUp.id,
            set_number: 2,
            weight_kg: 10,
            reps: 8,
            duration_sec: null,
            completed: true,
            completed_at: '2026-12-10T10:18:00.000Z',
          },
          {
            exercise_id: plank.id,
            set_number: 1,
            weight_kg: null,
            reps: null,
            duration_sec: 60,
            completed: true,
            completed_at: '2026-12-10T10:25:00.000Z',
          },
        ],
      },
      testDb,
    );

    expect(session1.session.user_id).toBeNull();
    expect(session1.session.sync_status).toBe('pending');
    expect(session1.sets).toHaveLength(5);

    // Session 2 (more recent): only updates Bench set 1 (set 2 uncompleted should be ignored)
    await sessionsRepository.saveCompletedSession(
      {
        routine_day_id: dayB.id,
        started_at: '2026-12-15T10:00:00.000Z',
        finished_at: '2026-12-15T10:30:00.000Z',
        duration_sec: 1800,
        sets: [
          {
            exercise_id: bench.id,
            set_number: 1,
            weight_kg: 70,
            reps: 8,
            duration_sec: null,
            completed: true,
            completed_at: '2026-12-15T10:05:00.000Z',
          },
          {
            exercise_id: bench.id,
            set_number: 2,
            weight_kg: 75,
            reps: 5,
            duration_sec: null,
            completed: false,
            completed_at: null,
          },
        ],
      },
      testDb,
    );

    const previous = await sessionsRepository.getPreviousSetsForExercises(
      [bench.id, pullUp.id, plank.id],
      testDb,
    );

    // Bench comes from Session 2 (most recent), only completed set 1
    expect(formatPreviousSetReference(previous[bench.id][1], bench.type, i18n.t)).toBe(
      '70 kg × 8',
    );
    expect(formatPreviousSetReference(previous[bench.id][2], bench.type, i18n.t)).toBe('-');

    // Pull-Up and Plank were not in Session 2, so they fall back to Session 1
    expect(formatPreviousSetReference(previous[pullUp.id][1], pullUp.type, i18n.t)).toBe(
      '12 reps',
    );
    expect(formatPreviousSetReference(previous[pullUp.id][2], pullUp.type, i18n.t)).toBe(
      '+10 kg × 8',
    );
    expect(formatPreviousSetReference(previous[plank.id][1], plank.type, i18n.t)).toBe('60 s');
  });
});
