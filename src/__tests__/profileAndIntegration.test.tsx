import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { WinpronexDatabase, db } from '../db/database';
import {
  bodyMetricsRepository,
  exercisesRepository,
  routinesRepository,
  sessionsRepository,
} from '../db/repositories';
import { calculateEpley1RM, calculateSetCalories } from '../domain/formulas';
import { setAppLanguage } from '../i18n';

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('Phase 3 bodyMetricsRepository & Phase 2 + Phase 3 workout integration', () => {
  let testDb: WinpronexDatabase;

  beforeEach(async () => {
    testDb = new WinpronexDatabase(`WinpronexPhase3RepoTest_${crypto.randomUUID()}`);
    await exercisesRepository.ensureSeeded(testDb);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('performs CRUD with UUID v4, deterministic ordering, and soft delete', async () => {
    const m2 = await bodyMetricsRepository.addBodyMetric(
      {
        recorded_at: '2026-12-10',
        weight_kg: 81,
        height_cm: 180,
        waist_high_cm: 81,
        waist_mid_cm: 85,
        hip_cm: 98,
      },
      testDb,
    );
    const m1 = await bodyMetricsRepository.addBodyMetric(
      {
        recorded_at: '2026-12-01',
        weight_kg: 80,
        height_cm: 180,
        waist_high_cm: 82,
        waist_mid_cm: 86,
        hip_cm: 99,
      },
      testDb,
    );

    expect(m1.id).toMatch(UUID_V4_REGEX);
    expect(m1.user_id).toBeNull();
    expect(m1.deleted_at).toBeNull();
    expect(m1.sync_status).toBe('pending');

    const history = await bodyMetricsRepository.getBodyMetricsHistory(testDb);
    expect(history.map((m) => m.id)).toEqual([m1.id, m2.id]);
    expect((await bodyMetricsRepository.getLatestBodyMetric(testDb))?.id).toBe(m2.id);

    await bodyMetricsRepository.softDeleteBodyMetric(m2.id, testDb);
    const rawDeleted = await testDb.body_metrics.get(m2.id);
    expect(rawDeleted?.deleted_at).not.toBeNull();
    expect(rawDeleted?.sync_status).toBe('pending');

    const remaining = await bodyMetricsRepository.getBodyMetricsHistory(testDb);
    expect(remaining.map((m) => m.id)).toEqual([m1.id]);
    expect((await bodyMetricsRepository.getLatestBodyMetric(testDb))?.id).toBe(m1.id);
  });

  it('uses recorded 82 kg body weight snapshot in workouts for bodyweight 1RM and calories instead of default 75 kg', async () => {
    await bodyMetricsRepository.addBodyMetric(
      {
        recorded_at: '2026-12-18',
        weight_kg: 82,
        height_cm: 180,
        waist_high_cm: 80,
        waist_mid_cm: 84,
        hip_cm: 98,
      },
      testDb,
    );

    const snapshot = await sessionsRepository.getLatestBodyWeightSnapshot(testDb);
    expect(snapshot).toBe(82);

    const routine = await routinesRepository.ensureDefaultRoutine('Mi Rutina', testDb);
    const day = await routinesRepository.createDay(routine.id, 'Día A', testDb);
    const allExercises = await exercisesRepository.getAllActive(testDb);
    const pullUp = allExercises.find((e) => e.i18n_key === 'exercises.pull_up')!;

    const saved = await sessionsRepository.saveCompletedSession(
      {
        routine_day_id: day.id,
        started_at: '2026-12-18T10:00:00.000Z',
        finished_at: '2026-12-18T10:20:00.000Z',
        duration_sec: 1200,
        sets: [
          {
            exercise_id: pullUp.id,
            set_number: 1,
            weight_kg: null,
            reps: 10,
            duration_sec: null,
            completed: true,
            completed_at: '2026-12-18T10:05:00.000Z',
          },
          {
            exercise_id: pullUp.id,
            set_number: 2,
            weight_kg: 10,
            reps: 6,
            duration_sec: null,
            completed: true,
            completed_at: '2026-12-18T10:07:00.000Z',
          },
        ],
      },
      testDb,
    );

    expect(saved.session.body_weight_snapshot).toBe(82);

    // 82 * (1 + 10/30) = 109.3 (instead of 75 -> 100)
    const expected1RMSet1 = calculateEpley1RM({
      type: 'bodyweight',
      weight_kg: null,
      reps: 10,
      body_weight_snapshot: 82,
    });
    expect(saved.sets[0].estimated_1rm).toBe(expected1RMSet1);
    expect(saved.sets[0].estimated_1rm).toBe(109.3);

    // (82 + 10) * (1 + 6/30) = 110.4
    expect(saved.sets[1].estimated_1rm).toBe(110.4);

    // Calories calculated with 82 kg must exceed 75 kg baseline
    const defaultWeightKcal = calculateSetCalories({
      type: 'bodyweight',
      met: pullUp.met,
      body_weight_snapshot: 75,
      weight_kg: null,
      reps: 10,
      duration_sec: null,
    });
    expect(saved.sets[0].calories).toBeGreaterThan(defaultWeightKcal);
    expect(saved.session.total_calories).toBeCloseTo(
      saved.sets[0].calories + saved.sets[1].calories,
      1,
    );
  });
});

describe('Phase 3 ProfilePage UI, monitors, soft delete, and ES/EN switch', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await setAppLanguage('es');
  });

  afterEach(() => {
    cleanup();
  });

  it('logs measurements, renders global/individual monitors, preserves form state across ES/EN switch, and supports soft delete', async () => {
    render(<App />);

    // Open Profile tab
    fireEvent.click(screen.getByRole('button', { name: 'Mi Perfil' }));
    await screen.findByText('Todavía no registraste medidas corporales');

    // Validation blocks empty/0 submit
    fireEvent.click(screen.getByRole('button', { name: 'Guardar medidas' }));
    expect(
      await screen.findByText('Todos los valores deben ser números mayores a 0.'),
    ).toBeInTheDocument();

    // Submit initial measurement (2026-12-01)
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('Peso (kg)'), { target: { value: '80' } });
    fireEvent.change(screen.getByLabelText('Altura (cm)'), { target: { value: '178' } });
    fireEvent.change(screen.getByLabelText('Cintura alta (cm)'), { target: { value: '82' } });
    fireEvent.change(screen.getByLabelText('Cintura media (cm)'), { target: { value: '86' } });
    fireEvent.change(screen.getByLabelText('Cadera (cm)'), { target: { value: '98' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar medidas' }));

    await screen.findByText('Monitor Global');
    expect(screen.getByTestId('metric-summary-weight_kg')).toHaveTextContent('80 kg');
    expect(screen.getByTestId('metric-summary-weight_kg')).toHaveTextContent('Referencia inicial');

    // Submit second measurement (2026-12-15) — form pre-filled, only update changed fields
    fireEvent.change(screen.getByLabelText('Fecha'), { target: { value: '2026-12-15' } });
    fireEvent.change(screen.getByLabelText('Peso (kg)'), { target: { value: '82' } });
    fireEvent.change(screen.getByLabelText('Cintura media (cm)'), { target: { value: '84.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar medidas' }));

    await waitFor(() => {
      expect(screen.getByTestId('metric-summary-weight_kg')).toHaveTextContent('+2 kg');
    });
    expect(screen.getByTestId('metric-summary-weight_kg')).toHaveTextContent('+2.5%');
    expect(screen.getByTestId('metric-summary-waist_mid_cm')).toHaveTextContent('-1.5 cm');

    // Type draft edit in weight input and switch ES -> EN without losing input or saved monitors
    fireEvent.change(screen.getByLabelText('Peso (kg)'), { target: { value: '83.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'EN' }));

    await waitFor(() => {
      expect(screen.getByText('Global Monitor')).toBeInTheDocument();
    });
    expect(screen.getByText('Individual Monitors')).toBeInTheDocument();
    expect(screen.getByLabelText('Weight (kg)')).toHaveValue(83.5);
    expect(screen.getByTestId('metric-summary-weight_kg')).toHaveTextContent('82 kg');

    // Soft-delete the 2026-12-15 record from Individual Monitor table
    fireEvent.click(screen.getByRole('button', { name: 'Delete record 2026-12-15' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete record' }));

    await waitFor(() => {
      expect(screen.getByTestId('metric-summary-weight_kg')).toHaveTextContent('80 kg');
    });
    expect(screen.getByTestId('metric-summary-weight_kg')).toHaveTextContent('Initial baseline');
  });

  it('recalculates active workout calories immediately when body weight is updated in Profile (115 kg -> 200 kg)', async () => {
    window.localStorage.clear();
    await exercisesRepository.ensureSeeded();
    const routine = await routinesRepository.ensureDefaultRoutine('Mi Rutina');
    const day = await routinesRepository.createDay(routine.id, 'Día Pierna');
    const exercises = await exercisesRepository.getAllActive();
    const squat = exercises.find((e) => e.i18n_key === 'exercises.barbell_squat')!;
    await routinesRepository.addExerciseToDay(day.id, squat.id, 1);

    await bodyMetricsRepository.addBodyMetric({
      recorded_at: '2026-12-18',
      weight_kg: 115,
      height_cm: 180,
      waist_high_cm: 95,
      waist_mid_cm: 100,
      hip_cm: 110,
    });

    render(<App />);

    // Start workout with 115 kg body weight
    fireEvent.click(await screen.findByRole('button', { name: 'Iniciar entrenamiento' }));
    await screen.findByTestId('session-calorie-bar');

    // Complete 100 kg x 10 reps of Barbell Squat (MET 6.0):
    // stab = 10 * 6.0 * 0.0012 * 115 = 8.28; load = 100 * 10 * 0.018 * (6.0 / 4.5) = 24.0 -> 32.3 kcal
    fireEvent.change(screen.getByLabelText('kg 1'), { target: { value: '100' } });
    fireEvent.change(screen.getByLabelText('reps 1'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: /Marcar serie como completada/i }));

    await waitFor(() => {
      expect(screen.getByTestId('session-calorie-bar')).toHaveTextContent('32.3 kcal');
    });

    // Switch to Profile mid-workout and update body weight from 115 kg to 200 kg
    fireEvent.click(screen.getByRole('button', { name: 'Mi Perfil' }));
    await screen.findByText('Monitor Global');
    fireEvent.change(screen.getByLabelText('Peso (kg)'), { target: { value: '200' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar medidas' }));

    await waitFor(() => {
      expect(screen.getByTestId('metric-summary-weight_kg')).toHaveTextContent('200 kg');
    });

    // Return to active workout -> calories must update immediately to 38.4 kcal
    // stab = 10 * 6.0 * 0.0012 * 200 = 14.4; load = 24.0 -> 38.4 kcal
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    await screen.findByTestId('session-calorie-bar');
    await waitFor(() => {
      expect(screen.getByTestId('session-calorie-bar')).toHaveTextContent('38.4 kcal');
    });

    // Finish workout -> persisted session uses 200 kg snapshot and 38.4 kcal
    fireEvent.click(screen.getByRole('button', { name: 'Finalizar' }));
    await screen.findByText('Entrenamiento guardado correctamente.');

    const sessions = await db.workout_sessions.toArray();
    expect(sessions).toHaveLength(1);
    expect(sessions[0].body_weight_snapshot).toBe(200);
    expect(sessions[0].total_calories).toBe(38.4);

    const sets = await db.workout_sets.toArray();
    expect(sets).toHaveLength(1);
    expect(sets[0].calories).toBe(38.4);
  });
});
