import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { WinpronexDatabase, db } from '../db/database';
import {
  exercisesRepository,
  metricsRepository,
  routinesRepository,
  sessionsRepository,
} from '../db/repositories';
import { DEFAULT_BODY_WEIGHT_KG } from '../domain/formulas';
import { setAppLanguage } from '../i18n';

describe('Phase 2 repositories (history, calories, PRs, body weight snapshot)', () => {
  let testDb: WinpronexDatabase;

  beforeEach(async () => {
    testDb = new WinpronexDatabase(`WinpronexPhase2RepoTest_${crypto.randomUUID()}`);
    await exercisesRepository.ensureSeeded(testDb);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('uses DEFAULT_BODY_WEIGHT_KG when body_metrics is empty and latest recorded weight otherwise', async () => {
    expect(await sessionsRepository.getLatestBodyWeightSnapshot(testDb)).toBe(
      DEFAULT_BODY_WEIGHT_KG,
    );

    await metricsRepository.create(
      {
        recorded_at: '2026-12-15T09:00:00.000Z',
        weight_kg: 84,
        height_cm: 180,
        waist_high_cm: 80,
        waist_mid_cm: 84,
        hip_cm: 98,
      },
      testDb,
    );

    expect(await sessionsRepository.getLatestBodyWeightSnapshot(testDb)).toBe(84);
  });

  it('persists estimated_1rm and calories, builds history details, and computes PRs', async () => {
    const routine = await routinesRepository.ensureDefaultRoutine('Mi Rutina', testDb);
    const day = await routinesRepository.createDay(routine.id, 'Día A', testDb);
    const allExercises = await exercisesRepository.getAllActive(testDb);
    const bench = allExercises.find((e) => e.i18n_key === 'exercises.bench_press_barbell')!;
    const plank = allExercises.find((e) => e.i18n_key === 'exercises.plank')!;

    const saved = await sessionsRepository.saveCompletedSession(
      {
        routine_day_id: day.id,
        started_at: '2026-12-16T10:00:00.000Z',
        finished_at: '2026-12-16T10:30:00.000Z',
        duration_sec: 1800,
        sets: [
          {
            exercise_id: bench.id,
            set_number: 1,
            weight_kg: 100,
            reps: 1,
            duration_sec: null,
            completed: true,
            completed_at: '2026-12-16T10:05:00.000Z',
          },
          {
            exercise_id: bench.id,
            set_number: 2,
            weight_kg: 90,
            reps: 6,
            duration_sec: null,
            completed: true,
            completed_at: '2026-12-16T10:07:00.000Z',
          },
          {
            exercise_id: plank.id,
            set_number: 1,
            weight_kg: null,
            reps: null,
            duration_sec: 60,
            completed: true,
            completed_at: '2026-12-16T10:15:00.000Z',
          },
        ],
      },
      testDb,
    );

    expect(saved.session.body_weight_snapshot).toBe(75);
    expect(saved.session.total_calories).toBeGreaterThan(0);
    expect(saved.sets[0].estimated_1rm).toBe(100);
    expect(saved.sets[1].estimated_1rm).toBe(108);
    expect(saved.sets[2].estimated_1rm).toBeNull();
    expect(saved.sets[2].calories).toBe(5);

    const prevStats = await sessionsRepository.getPreviousExerciseStats(
      [bench.id, plank.id],
      testDb,
    );
    expect(prevStats[bench.id]?.last1RM).toBe(108);
    expect(prevStats[bench.id]?.lastCalories).toBeGreaterThan(0);
    expect(prevStats[plank.id]?.last1RM).toBeNull();
    expect(prevStats[plank.id]?.lastBestDurationSec).toBe(60);

    const history = await sessionsRepository.getSessionHistoryDetails(testDb);
    expect(history).toHaveLength(1);
    expect(history[0].routineDayName).toBe('Día A');
    expect(history[0].exercises[0].best1RM).toBe(108);

    const prs = await sessionsRepository.getPersonalRecords(testDb);
    const benchPR = prs.find((p) => p.exercise.id === bench.id)!;
    const plankPR = prs.find((p) => p.exercise.id === plank.id)!;
    expect(benchPR.best1RM?.value).toBe(108);
    expect(benchPR.maxWeightKg?.value).toBe(100);
    expect(benchPR.bestSetVolume?.value).toBe(540);
    expect(plankPR.bestDurationSec?.value).toBe(60);
  });
});

describe('Phase 2 live WorkoutPage progress, Summary Modal, and RecordsPage UI', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await setAppLanguage('es');
  });

  afterEach(() => {
    cleanup();
  });

  it('completes a workout with summary modal, shows History & PRs, and displays live projections on next session across ES/EN', async () => {
    await exercisesRepository.ensureSeeded();
    const routine = await routinesRepository.ensureDefaultRoutine('Mi Rutina');
    const day = await routinesRepository.createDay(routine.id, 'Día A');
    const exercises = await exercisesRepository.getAllActive();

    const bench = exercises.find((e) => e.i18n_key === 'exercises.bench_press_barbell')!;
    const plank = exercises.find((e) => e.i18n_key === 'exercises.plank')!;

    await routinesRepository.addExerciseToDay(day.id, bench.id, 2);
    await routinesRepository.addExerciseToDay(day.id, plank.id, 1);

    render(<App />);

    // Session 1
    fireEvent.click(await screen.findByRole('button', { name: 'Iniciar entrenamiento' }));
    await screen.findByTestId('global-timer');
    expect(screen.getByText('Press de banca con barra')).toBeInTheDocument();

    // First session shows clean no-history state
    expect(screen.getByText('Primera sesión de este día')).toBeInTheDocument();

    // Fill Bench set 1 (100x1 -> 100 1RM), set 2 (90x6 -> 108 1RM), Plank set 1 (60s)
    fireEvent.change(screen.getByLabelText('kg 1'), { target: { value: '100' } });
    fireEvent.change(screen.getByLabelText('reps 1'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('kg 2'), { target: { value: '90' } });
    fireEvent.change(screen.getByLabelText('reps 2'), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText('Tiempo (seg) 1'), { target: { value: '60' } });

    const checkButtons = screen.getAllByRole('button', { name: /Marcar serie como completada/i });
    fireEvent.click(checkButtons[0]);
    fireEvent.click(checkButtons[1]);
    fireEvent.click(checkButtons[2]);

    // Finish -> Summary Modal shows max 1RM 108 kg and Plank 60 s
    fireEvent.click(screen.getByRole('button', { name: 'Finalizar' }));
    await screen.findByRole('dialog', { name: 'Resumen del entrenamiento' });
    expect(screen.getByText('1RM máx.: 108 kg')).toBeInTheDocument();
    expect(screen.getByText('Mejor tiempo: 60 s')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    // Open Records & PRs page
    fireEvent.click(screen.getByRole('button', { name: 'Registros y Récords' }));
    await screen.findByRole('tab', { name: 'Registros' });

    // Expand session in History
    const expandBtn = await screen.findByRole('button', { name: 'Ver detalle de la sesión' });
    fireEvent.click(expandBtn);
    await screen.findByText('Press de banca con barra');
    expect(screen.getByText(/1RM máx\.: 108 kg/)).toBeInTheDocument();

    // Switch to PRs tab & test search + EN translation
    fireEvent.click(screen.getByRole('tab', { name: 'Récords (PRs)' }));
    await screen.findByText('Mejor 1RM (Epley)');
    expect(screen.getByText('108 kg')).toBeInTheDocument();
    expect(screen.getByText('540 kg')).toBeInTheDocument();
    expect(screen.getByText('60 s')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'EN' }));
    await waitFor(() => {
      expect(screen.getByText('Best 1RM (Epley)')).toBeInTheDocument();
    });
    expect(screen.getByText('Barbell Bench Press')).toBeInTheDocument();
    expect(screen.getByText('Plank')).toBeInTheDocument();

    // Filter PRs in EN
    fireEvent.change(screen.getByPlaceholderText('Search exercise...'), {
      target: { value: 'Plank' },
    });
    expect(screen.getByText('Plank')).toBeInTheDocument();
    expect(screen.queryByText('Barbell Bench Press')).not.toBeInTheDocument();

    // Start Session 2 of Día A in EN -> verify live comparison & projections + ES switch mid-workout
    fireEvent.click(screen.getByRole('button', { name: 'Routines' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Start Workout' }));

    await screen.findByText('Last 1RM: 108 kg');
    expect(screen.getByText('Last best: 60 s')).toBeInTheDocument();
    expect(screen.getByTestId('session-calorie-bar')).toHaveTextContent(/0 \/ .* kcal/);

    // Enter a set value and switch EN -> ES mid-workout without losing state
    fireEvent.change(screen.getByLabelText('kg 1'), { target: { value: '95' } });
    fireEvent.click(screen.getByRole('button', { name: 'ES' }));

    await waitFor(() => {
      expect(screen.getByText('Últ. 1RM: 108 kg')).toBeInTheDocument();
    });
    expect(screen.getByLabelText('kg 1')).toHaveValue(95);
    expect(screen.getByText('Últ. marca: 60 s')).toBeInTheDocument();
  });
});
