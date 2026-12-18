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
      sec_per_rep: pullUp.sec_per_rep,
      body_weight_snapshot: 75,
      reps: 10,
      duration_sec: null,
      rest_sec: 60,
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
});
