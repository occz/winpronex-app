import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { db } from '../db/database';
import { exercisesRepository, routinesRepository } from '../db/repositories';
import { validateDraftSetForCompletion } from '../domain/workoutLogic';
import { setAppLanguage } from '../i18n';

describe('Workout validation and live UI edge cases', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await setAppLanguage('es');
  });

  afterEach(() => {
    cleanup();
  });

  it('blocks completing sets with 0 reps or empty required fields across all exercise types', () => {
    const emptySet = {
      clientKey: 'k1',
      set_number: 1,
      weightInput: '',
      repsInput: '',
      durationInput: '',
      completed: false,
      completed_at: null,
    };

    expect(validateDraftSetForCompletion(emptySet, 'weight_reps').valid).toBe(false);
    expect(
      validateDraftSetForCompletion({ ...emptySet, weightInput: '50', repsInput: '0' }, 'weight_reps')
        .valid,
    ).toBe(false);
    expect(
      validateDraftSetForCompletion(
        { ...emptySet, weightInput: '50', repsInput: '10' },
        'weight_reps',
      ).valid,
    ).toBe(true);

    // Bodyweight: weight optional, reps > 0 required
    expect(validateDraftSetForCompletion(emptySet, 'bodyweight').valid).toBe(false);
    expect(
      validateDraftSetForCompletion({ ...emptySet, repsInput: '0' }, 'bodyweight').valid,
    ).toBe(false);
    const bwNoWeight = validateDraftSetForCompletion(
      { ...emptySet, repsInput: '12' },
      'bodyweight',
    );
    expect(bwNoWeight.valid).toBe(true);
    expect(bwNoWeight.parsedWeightKg).toBeNull();
    expect(bwNoWeight.parsedReps).toBe(12);

    const bwWithExtra = validateDraftSetForCompletion(
      { ...emptySet, weightInput: '15', repsInput: '8' },
      'bodyweight',
    );
    expect(bwWithExtra.valid).toBe(true);
    expect(bwWithExtra.parsedWeightKg).toBe(15);

    // Duration: seconds > 0 required
    expect(validateDraftSetForCompletion(emptySet, 'duration').valid).toBe(false);
    expect(
      validateDraftSetForCompletion({ ...emptySet, durationInput: '0' }, 'duration').valid,
    ).toBe(false);
    const validDuration = validateDraftSetForCompletion(
      { ...emptySet, durationInput: '45' },
      'duration',
    );
    expect(validDuration.valid).toBe(true);
    expect(validDuration.parsedDurationSec).toBe(45);
  });

  it('preserves active workout state across EN/ES switch, validates sets, and populates Previous next session', async () => {
    await exercisesRepository.ensureSeeded();
    const routine = await routinesRepository.ensureDefaultRoutine('Mi Rutina');
    const day = await routinesRepository.createDay(routine.id, 'Día A');
    const exercises = await exercisesRepository.getAllActive();

    const bench = exercises.find((e) => e.i18n_key === 'exercises.bench_press_barbell')!;
    const pushUp = exercises.find((e) => e.i18n_key === 'exercises.push_up')!;
    const plank = exercises.find((e) => e.i18n_key === 'exercises.plank')!;

    await routinesRepository.addExerciseToDay(day.id, bench.id, 1);
    await routinesRepository.addExerciseToDay(day.id, pushUp.id, 1);
    await routinesRepository.addExerciseToDay(day.id, plank.id, 1);

    render(<App />);

    // Start Día A workout
    const startButton = await screen.findByRole('button', { name: 'Iniciar entrenamiento' });
    fireEvent.click(startButton);

    // Wait for active workout view to mount
    await screen.findByTestId('global-timer');
    expect(screen.getByText('Press de banca con barra')).toBeInTheDocument();
    expect(screen.getByText('Flexiones de brazos')).toBeInTheDocument();
    expect(screen.getByText('Plancha abdominal')).toBeInTheDocument();

    // First session has no previous history ("-")
    expect(screen.getAllByText('-').length).toBeGreaterThanOrEqual(3);
    expect(screen.getByTestId('rest-timer')).toHaveTextContent('Listo');

    // Attempt to complete Bench set 1 with empty fields -> blocked & rest timer stays idle
    const checkButtons = screen.getAllByRole('button', { name: /Marcar serie como completada/i });
    fireEvent.click(checkButtons[0]);
    expect(
      screen.getByText(/Completá peso .* y repeticiones .* para tildar la serie\./i),
    ).toBeInTheDocument();
    expect(screen.getByTestId('rest-timer')).toHaveTextContent('Listo');

    // Fill Bench (weight_reps), Push-Up (bodyweight without extra weight), and Plank (duration)
    fireEvent.change(screen.getByLabelText('kg 1'), { target: { value: '80' } });
    const allRepsInputs = screen.getAllByLabelText('reps 1');
    fireEvent.change(allRepsInputs[0], { target: { value: '10' } });
    fireEvent.change(allRepsInputs[1], { target: { value: '15' } });
    fireEvent.change(screen.getByLabelText('Tiempo (seg) 1'), { target: { value: '60' } });

    // Check Bench set 1 -> rest timer starts at 00:00
    fireEvent.click(checkButtons[0]);
    expect(screen.getByTestId('rest-timer')).toHaveTextContent('00:00');

    // Switch language ES -> EN mid-workout without losing values or checked status
    fireEvent.click(screen.getByRole('button', { name: 'EN' }));

    await waitFor(() => {
      expect(screen.getByText('Barbell Bench Press')).toBeInTheDocument();
    });
    expect(screen.getByText('Push-Up')).toBeInTheDocument();
    expect(screen.getByText('Plank')).toBeInTheDocument();
    expect(screen.getByLabelText('kg 1')).toHaveValue(80);
    expect(screen.getByLabelText('Time (sec) 1')).toHaveValue(60);
    expect(screen.getByTestId('rest-timer')).toHaveTextContent('00:00');

    // Check Push-Up and Plank sets in English mode
    const enCheckButtons = screen.getAllByRole('button', { name: /Mark set as completed/i });
    fireEvent.click(enCheckButtons[0]);
    fireEvent.click(enCheckButtons[1]);

    // Finish workout and close summary modal
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    await screen.findByRole('dialog', { name: 'Workout Summary' });
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByText('Workout saved successfully.');

    // Switch back to ES and start Día A again to verify Previous column
    fireEvent.click(screen.getByRole('button', { name: 'ES' }));
    const restartButton = await screen.findByRole('button', { name: 'Iniciar entrenamiento' });
    fireEvent.click(restartButton);

    await screen.findByTestId('global-timer');
    await screen.findByText('80 kg × 10');
    expect(screen.getByText('15 reps')).toBeInTheDocument();
    expect(screen.getByText('60 s')).toBeInTheDocument();
  });
});
