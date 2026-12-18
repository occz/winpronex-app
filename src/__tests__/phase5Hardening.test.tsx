import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { WinpronexDatabase, db } from '../db/database';
import {
  backupRepository,
  bodyMetricsRepository,
  exercisesRepository,
  routinesRepository,
  sessionsRepository,
} from '../db/repositories';
import {
  ACTIVE_WORKOUT_DRAFT_STORAGE_KEY,
  computeElapsedSeconds,
} from '../domain/workoutLogic';
import { setAppLanguage } from '../i18n';

describe('Phase 5 Hardening: active workout recovery, timestamp timers, Wake Lock, history edit/delete, and JSON backup', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    window.localStorage.clear();
    await setAppLanguage('es');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('recovers active workout after reload with exact timestamp-based timers and manages Wake Lock', async () => {
    const releaseMock = vi.fn().mockResolvedValue(undefined);
    const requestMock = vi.fn().mockResolvedValue({
      released: false,
      release: releaseMock,
    });
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: { request: requestMock },
    });

    const baseTimeMs = Date.parse('2026-12-18T12:00:00.000Z');
    const dateNowSpy = vi.spyOn(Date, 'now').mockReturnValue(baseTimeMs);

    await exercisesRepository.ensureSeeded();
    const routine = await routinesRepository.ensureDefaultRoutine('Mi Rutina');
    const day = await routinesRepository.createDay(routine.id, 'Día A');
    const exercises = await exercisesRepository.getAllActive();
    const bench = exercises.find((e) => e.i18n_key === 'exercises.bench_press_barbell')!;
    await routinesRepository.addExerciseToDay(day.id, bench.id, 1);

    const { unmount } = render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Iniciar entrenamiento' }));
    await screen.findByTestId('global-timer');

    await waitFor(() => {
      expect(requestMock).toHaveBeenCalledWith('screen');
    });

    // Enter set 1 and mark complete at t=0
    fireEvent.change(screen.getByLabelText('kg 1'), { target: { value: '80' } });
    fireEvent.change(screen.getByLabelText('reps 1'), { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: /Marcar serie como completada/i }));
    expect(screen.getByTestId('rest-timer')).toHaveTextContent('00:00');
    expect(window.localStorage.getItem(ACTIVE_WORKOUT_DRAFT_STORAGE_KEY)).not.toBeNull();

    // Simulate closing/reloading tab + 15 minutes (900 seconds) passing while locked/backgrounded
    unmount();
    expect(releaseMock).toHaveBeenCalled();

    const laterMs = baseTimeMs + 900 * 1000;
    dateNowSpy.mockReturnValue(laterMs);
    expect(computeElapsedSeconds(baseTimeMs, laterMs)).toBe(900);

    // Remount app -> recovers workout automatically with accurate 15:00 timers
    render(<App />);
    await screen.findByText('Entrenamiento recuperado tras recarga');
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));

    await screen.findByTestId('global-timer');
    expect(screen.getByTestId('global-timer')).toHaveTextContent('15:00');
    expect(screen.getByTestId('rest-timer')).toHaveTextContent('15:00');
    expect(screen.getByLabelText('kg 1')).toHaveValue(80);

    // Discard clears persisted draft
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    const confirmDiscardBtns = screen.getAllByRole('button', { name: 'Descartar' });
    fireEvent.click(confirmDiscardBtns[confirmDiscardBtns.length - 1]);

    await waitFor(() => {
      expect(window.localStorage.getItem(ACTIVE_WORKOUT_DRAFT_STORAGE_KEY)).toBeNull();
    });
  });

  it('edits historical sets recalculating 1RM/calories and soft-deletes sessions updating PRs', async () => {
    await exercisesRepository.ensureSeeded();
    const routine = await routinesRepository.ensureDefaultRoutine('Mi Rutina');
    const day = await routinesRepository.createDay(routine.id, 'Día A');
    const exercises = await exercisesRepository.getAllActive();
    const bench = exercises.find((e) => e.i18n_key === 'exercises.bench_press_barbell')!;

    const saved = await sessionsRepository.saveCompletedSession({
      routine_day_id: day.id,
      started_at: '2026-12-18T10:00:00.000Z',
      finished_at: '2026-12-18T10:30:00.000Z',
      duration_sec: 1800,
      sets: [
        {
          exercise_id: bench.id,
          set_number: 1,
          weight_kg: 80,
          reps: 10,
          duration_sec: null,
          completed: true,
          completed_at: '2026-12-18T10:05:00.000Z',
        },
      ],
    });

    // Verify initial 1RM: 80 * (1 + 10/30) = 106.7 and load-based calories:
    // stab = 10 * 5.0 * 0.0012 * 75 = 4.5, load = 80 * 10 * 0.018 * (5.0 / 4.5) = 16.0 -> 20.5 kcal
    expect(saved.sets[0].estimated_1rm).toBe(106.7);
    expect(saved.sets[0].calories).toBe(20.5);

    // Edit via UI in RecordsPage -> 100 kg x 6 -> 1RM = 120 kg
    // stab = 6 * 5.0 * 0.0012 * 75 = 2.7, load = 100 * 6 * 0.018 * (5.0 / 4.5) = 12.0 -> 14.7 kcal
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Registros y Récords' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ver detalle de la sesión' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Editar serie 1' }));
    fireEvent.change(screen.getByLabelText('Editar peso (kg)'), { target: { value: '100' } });
    fireEvent.change(screen.getByLabelText('Editar repeticiones'), { target: { value: '6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambio de serie' }));

    await screen.findByText(/1RM máx\.: 120 kg/);

    const updatedSet = await db.workout_sets.get(saved.sets[0].id);
    expect(updatedSet?.estimated_1rm).toBe(120);
    expect(updatedSet?.calories).toBe(14.7);
    expect(updatedSet?.sync_status).toBe('pending');
    const updatedSession = await db.workout_sessions.get(saved.session.id);
    expect(updatedSession?.total_calories).toBe(14.7);
    expect(updatedSession?.sync_status).toBe('pending');

    // PR tab reflects updated 120 kg 1RM
    fireEvent.click(screen.getByRole('tab', { name: 'Récords (PRs)' }));
    await screen.findByText('120 kg');

    // Return to History tab (session remains expanded) and soft-delete the session
    fireEvent.click(screen.getByRole('tab', { name: 'Registros' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar sesión' }));
    const confirmDeleteBtns = screen.getAllByRole('button', { name: 'Eliminar sesión' });
    fireEvent.click(confirmDeleteBtns[confirmDeleteBtns.length - 1]);

    await screen.findByText('Todavía no tenés sesiones registradas');

    // Confirm soft delete metadata in Dexie and PRs cleared
    const deletedSession = await db.workout_sessions.get(saved.session.id);
    const deletedSet = await db.workout_sets.get(saved.sets[0].id);
    expect(deletedSession?.deleted_at).not.toBeNull();
    expect(deletedSession?.sync_status).toBe('pending');
    expect(deletedSet?.deleted_at).not.toBeNull();
    expect(deletedSet?.sync_status).toBe('pending');
    expect(await sessionsRepository.getPersonalRecords()).toHaveLength(0);
  });

  it('exports valid JSON backup excluding seed exercises, rejects corrupt files safely, and restores into Dexie', async () => {
    const sourceDb = new WinpronexDatabase(`WinpronexBackupSrc_${crypto.randomUUID()}`);
    const targetDb = new WinpronexDatabase(`WinpronexBackupDst_${crypto.randomUUID()}`);

    try {
      await exercisesRepository.ensureSeeded(sourceDb);
      await exercisesRepository.ensureSeeded(targetDb);

      const customEx = await exercisesRepository.createCustom(
        { name: 'Remo T-Bar', muscle_group: 'back', type: 'weight_reps' },
        sourceDb,
      );
      const routine = await routinesRepository.ensureDefaultRoutine('Rutina Pro', sourceDb);
      const day = await routinesRepository.createDay(routine.id, 'Día Espalda', sourceDb);
      await routinesRepository.addExerciseToDay(day.id, customEx.id, 4, sourceDb);
      const metric = await bodyMetricsRepository.addBodyMetric(
        {
          recorded_at: '2026-12-18',
          weight_kg: 82,
          height_cm: 180,
          waist_high_cm: 80,
          waist_mid_cm: 84,
          hip_cm: 98,
        },
        sourceDb,
      );

      const exported = await backupRepository.exportBackup(sourceDb);
      expect(exported.app).toBe('winpronex');
      expect(exported.schemaVersion).toBe(1);
      // Must exclude 32 preloaded seed exercises and include only custom exercise
      expect(exported.tables.exercises).toHaveLength(1);
      expect(exported.tables.exercises[0].id).toBe(customEx.id);
      expect(exported.tables.body_metrics).toHaveLength(1);

      // Existing data in targetDb must NOT be altered when rejecting malformed JSON
      const existingTargetMetric = await bodyMetricsRepository.addBodyMetric(
        {
          recorded_at: '2026-12-01',
          weight_kg: 79,
          height_cm: 180,
          waist_high_cm: 82,
          waist_mid_cm: 86,
          hip_cm: 99,
        },
        targetDb,
      );

      await expect(backupRepository.importBackup('{invalid json', targetDb)).rejects.toThrow(
        'backup.errorInvalidJson',
      );
      await expect(
        backupRepository.importBackup(JSON.stringify({ app: 'other', schemaVersion: 1 }), targetDb),
      ).rejects.toThrow('backup.errorUnsupportedVersion');

      expect(await bodyMetricsRepository.getBodyMetricsHistory(targetDb)).toHaveLength(1);
      expect((await targetDb.body_metrics.get(existingTargetMetric.id))?.weight_kg).toBe(79);

      // Valid import restores records and marks sync_status pending
      const importRes = await backupRepository.importBackup(JSON.stringify(exported), targetDb);
      expect(importRes.importedCount).toBe(5); // 1 custom ex + 1 routine + 1 day + 1 routine_ex + 1 metric

      const restoredMetric = await targetDb.body_metrics.get(metric.id);
      expect(restoredMetric?.weight_kg).toBe(82);
      expect(restoredMetric?.sync_status).toBe('pending');
      expect(await bodyMetricsRepository.getBodyMetricsHistory(targetDb)).toHaveLength(2);
    } finally {
      await sourceDb.delete();
      await targetDb.delete();
    }
  });
});
