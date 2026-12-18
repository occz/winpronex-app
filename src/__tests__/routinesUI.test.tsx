import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { db } from '../db/database';
import { exercisesRepository, routinesRepository } from '../db/repositories';
import { setAppLanguage } from '../i18n';
import enTranslations from '../i18n/en.json';
import esTranslations from '../i18n/es.json';
import { RoutinesPage } from '../pages/RoutinesPage';

function collectKeysAndPlaceholders(
  obj: Record<string, unknown>,
  prefix = '',
): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      const matches = [...value.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
      result[fullKey] = matches;
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      Object.assign(result, collectKeysAndPlaceholders(value as Record<string, unknown>, fullKey));
    }
  }
  return result;
}

describe('Routines compact list + drill-down detail view UI', () => {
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

  it('maintains 100% key and placeholder parity between es.json and en.json', () => {
    const esMap = collectKeysAndPlaceholders(esTranslations as Record<string, unknown>);
    const enMap = collectKeysAndPlaceholders(enTranslations as Record<string, unknown>);
    expect(Object.keys(esMap).sort()).toEqual(Object.keys(enMap).sort());
    for (const key of Object.keys(esMap)) {
      expect(esMap[key]).toEqual(enMap[key]);
    }
  });

  it('renders compact single-line routine rows hiding exercises until opened, with drag handle, counter, Play button, and chevron', async () => {
    await exercisesRepository.ensureSeeded();
    const routine = await routinesRepository.ensureDefaultRoutine('Mi Rutina');
    const dayPush = await routinesRepository.createDay(routine.id, 'Día Empuje');
    const dayEmpty = await routinesRepository.createDay(routine.id, 'Día Vacío');
    const exercises = await exercisesRepository.getAllActive();

    const bench = exercises.find((e) => e.i18n_key === 'exercises.bench_press_barbell')!;
    const pushUp = exercises.find((e) => e.i18n_key === 'exercises.push_up')!;
    await routinesRepository.addExerciseToDay(dayPush.id, bench.id, 3);
    await routinesRepository.addExerciseToDay(dayPush.id, pushUp.id, 4);

    render(<App />);

    const pushRow = await screen.findByTestId(`routine-row-${dayPush.id}`);
    const emptyRow = screen.getByTestId(`routine-row-${dayEmpty.id}`);

    // Initial list MUST NOT render exercises of any routine
    expect(screen.queryByText('Press de banca con barra')).not.toBeInTheDocument();
    expect(screen.queryByText('Flexiones de brazos')).not.toBeInTheDocument();
    expect(screen.queryByTestId('routine-detail-view')).not.toBeInTheDocument();

    // Compact row shows name, discrete exercise count, drag handle with touch-none, and Play button
    expect(within(pushRow).getByText('Día Empuje')).toBeInTheDocument();
    expect(within(pushRow).getByText('2 ej.')).toBeInTheDocument();
    const dragHandle = within(pushRow).getByRole('button', {
      name: 'Arrastrar para reordenar día',
    });
    expect(dragHandle.className).toContain('touch-none');
    const pushPlayBtn = within(pushRow).getByRole('button', { name: 'Iniciar entrenamiento' });
    expect(pushPlayBtn).not.toBeDisabled();

    // Empty routine shows 0 ej. and disabled Play button
    expect(within(emptyRow).getByText('Día Vacío')).toBeInTheDocument();
    expect(within(emptyRow).getByText('0 ej.')).toBeInTheDocument();
    const emptyPlayBtn = within(emptyRow).getByRole('button', { name: 'Iniciar entrenamiento' });
    expect(emptyPlayBtn).toBeDisabled();

    // Clicking disabled Play button does NOT open routine detail
    fireEvent.click(emptyPlayBtn);
    expect(screen.queryByTestId('routine-detail-view')).not.toBeInTheDocument();

    // Switching ES -> EN updates discrete counter to "2 ex." and "0 ex."
    fireEvent.click(screen.getByRole('button', { name: 'EN' }));
    await waitFor(() => {
      expect(within(pushRow).getByText('2 ex.')).toBeInTheDocument();
    });
    expect(within(emptyRow).getByText('0 ex.')).toBeInTheDocument();

    // Clicking Play starts workout directly without opening detail
    fireEvent.click(within(pushRow).getByRole('button', { name: 'Start Workout' }));
    await screen.findByTestId('global-timer');
    expect(screen.queryByTestId('routine-detail-view')).not.toBeInTheDocument();
  });

  it('drills into routine detail, supports inline rename, set editing, adding/removing exercises, drag handles, and returns to compact list on Back', async () => {
    await exercisesRepository.ensureSeeded();
    const routine = await routinesRepository.ensureDefaultRoutine('Mi Rutina');
    const dayA = await routinesRepository.createDay(routine.id, 'Día A');
    const dayB = await routinesRepository.createDay(routine.id, 'Día B');
    const exercises = await exercisesRepository.getAllActive();

    const bench = exercises.find((e) => e.i18n_key === 'exercises.bench_press_barbell')!;
    const plank = exercises.find((e) => e.i18n_key === 'exercises.plank')!;
    await routinesRepository.addExerciseToDay(dayA.id, bench.id, 3);
    await routinesRepository.addExerciseToDay(dayA.id, plank.id, 2);

    render(<App />);

    // Enter Día A detail by clicking the row
    const dayARow = await screen.findByTestId(`routine-row-${dayA.id}`);
    fireEvent.click(within(dayARow).getByRole('button', { name: 'Abrir Día A' }));

    // Detail view is shown; general list and create-day form are hidden
    const detail = await screen.findByTestId('routine-detail-view');
    expect(screen.queryByTestId(`routine-row-${dayB.id}`)).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Ej. Día A — Empuje')).not.toBeInTheDocument();

    // Exercises and their drag handles are visible inside detail
    expect(within(detail).getByText('Press de banca con barra')).toBeInTheDocument();
    expect(within(detail).getByText('Plancha abdominal')).toBeInTheDocument();
    const exerciseDragHandles = within(detail).getAllByRole('button', {
      name: 'Arrastrar para reordenar ejercicio',
    });
    expect(exerciseDragHandles).toHaveLength(2);
    expect(exerciseDragHandles[0].className).toContain('touch-none');

    // Inline rename: test Escape cancel first, then save new name
    fireEvent.click(within(detail).getByRole('button', { name: 'Editar nombre' }));
    const renameInput = within(detail).getByLabelText('Nombre de la rutina');
    fireEvent.change(renameInput, { target: { value: 'Cancelado' } });
    fireEvent.keyDown(renameInput, { key: 'Escape' });
    expect(within(detail).getByRole('heading', { name: 'Día A' })).toBeInTheDocument();

    fireEvent.click(within(detail).getByRole('button', { name: 'Editar nombre' }));
    const renameInput2 = within(detail).getByLabelText('Nombre de la rutina');
    fireEvent.change(renameInput2, { target: { value: 'Día A — Torso' } });
    fireEvent.click(within(detail).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => {
      expect(within(detail).getByRole('heading', { name: 'Día A — Torso' })).toBeInTheDocument();
    });

    // Increase target sets for first exercise (3 -> 4)
    const increaseBtns = within(detail).getAllByRole('button', {
      name: 'Sumar una serie objetivo',
    });
    fireEvent.click(increaseBtns[0]);
    await waitFor(() => {
      expect(within(detail).getByText('4 series')).toBeInTheDocument();
    });

    // Add exercise via ExercisePickerModal
    fireEvent.click(within(detail).getByRole('button', { name: 'Agregar ejercicio' }));
    const pickerDialog = await screen.findByRole('dialog', { name: 'Agregar ejercicio' });
    fireEvent.change(within(pickerDialog).getByPlaceholderText('Buscar ejercicio...'), {
      target: { value: 'Dominadas' },
    });
    fireEvent.click(within(pickerDialog).getByRole('button', { name: /Dominadas/i }));

    await waitFor(() => {
      expect(within(detail).getByText('Dominadas')).toBeInTheDocument();
    });

    // Remove the second exercise (Plancha abdominal)
    const removeBtns = within(detail).getAllByRole('button', { name: 'Quitar ejercicio' });
    fireEvent.click(removeBtns[1]);
    await waitFor(() => {
      expect(within(detail).queryByText('Plancha abdominal')).not.toBeInTheDocument();
    });

    // Press Back -> returns to compact list and hides exercises again
    fireEvent.click(within(detail).getByRole('button', { name: 'Volver a rutinas' }));
    expect(screen.queryByTestId('routine-detail-view')).not.toBeInTheDocument();
    expect(screen.queryByText('Press de banca con barra')).not.toBeInTheDocument();

    const updatedDayARow = await screen.findByTestId(`routine-row-${dayA.id}`);
    expect(within(updatedDayARow).getByText('Día A — Torso')).toBeInTheDocument();
    expect(within(updatedDayARow).getByText('2 ej.')).toBeInTheDocument();
    expect(screen.getByTestId(`routine-row-${dayB.id}`)).toBeInTheDocument();
  });

  it('handles edge cases: creating routine, deleting open routine, tab navigation reset, and live ES/EN switch inside detail', async () => {
    await exercisesRepository.ensureSeeded();
    const routine = await routinesRepository.ensureDefaultRoutine('Mi Rutina');
    const dayA = await routinesRepository.createDay(routine.id, 'Día Fuerza');
    const exercises = await exercisesRepository.getAllActive();
    const squat = exercises.find((e) => e.i18n_key === 'exercises.barbell_squat')!;
    await routinesRepository.addExerciseToDay(dayA.id, squat.id, 3);

    render(<App />);

    // 1. Create a new routine from the compact main list
    const createInput = await screen.findByPlaceholderText('Ej. Día A — Empuje');
    fireEvent.change(createInput, { target: { value: 'Día Cardio' } });
    fireEvent.click(screen.getByRole('button', { name: 'Agregar día' }));

    await waitFor(() => {
      expect(screen.getByText('Día Cardio')).toBeInTheDocument();
    });
    expect(screen.getByText('0 ej.')).toBeInTheDocument();

    // 2. Open Día Fuerza detail and switch ES -> EN live while keeping detail open
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Día Fuerza' }));
    await screen.findByTestId('routine-detail-view');
    expect(screen.getByText('Sentadilla con barra')).toBeInTheDocument();
    expect(screen.getByText('3 series')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'EN' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Back to routines' })).toBeInTheDocument();
    });
    expect(screen.getByTestId('routine-detail-view')).toBeInTheDocument();
    expect(screen.getByText('Barbell Squat')).toBeInTheDocument();
    expect(screen.getByText('3 sets')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start Workout' })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add Exercise' })).toBeInTheDocument();

    // 3. Switch BottomNav tab away to Records and back to Routines -> returns cleanly to compact list
    fireEvent.click(screen.getByRole('button', { name: 'Records & PRs' }));
    await screen.findByRole('tab', { name: 'History' });
    fireEvent.click(screen.getByRole('button', { name: 'Routines' }));

    expect(screen.queryByTestId('routine-detail-view')).not.toBeInTheDocument();
    expect(await screen.findByTestId(`routine-row-${dayA.id}`)).toBeInTheDocument();

    // Also tapping Routines tab while already in detail returns cleanly to compact list
    fireEvent.click(screen.getByRole('button', { name: 'Open Día Fuerza' }));
    await screen.findByTestId('routine-detail-view');
    fireEvent.click(screen.getByRole('button', { name: 'Routines' }));
    expect(screen.queryByTestId('routine-detail-view')).not.toBeInTheDocument();
    expect(screen.getByTestId(`routine-row-${dayA.id}`)).toBeInTheDocument();

    // 4. Delete the currently open routine (inline confirmation, no window.confirm) -> returns cleanly to list
    const confirmSpy = vi.spyOn(window, 'confirm');
    fireEvent.click(screen.getByRole('button', { name: 'Open Día Fuerza' }));
    const detail = await screen.findByTestId('routine-detail-view');

    fireEvent.click(within(detail).getByRole('button', { name: 'Delete day' }));
    expect(
      within(detail).getByText('Delete this day and its configured exercises?'),
    ).toBeInTheDocument();
    const deleteButtons = within(detail).getAllByRole('button', { name: 'Delete day' });
    fireEvent.click(deleteButtons[deleteButtons.length - 1]);

    await waitFor(() => {
      expect(screen.queryByTestId('routine-detail-view')).not.toBeInTheDocument();
    });
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(screen.queryByText('Día Fuerza')).not.toBeInTheDocument();
    expect(screen.getByText('Día Cardio')).toBeInTheDocument();
  });

  it('falls back cleanly to main list if the currently selected routine disappears externally', async () => {
    await setAppLanguage('es');
    const mockDay = {
      id: 'day-ext-1',
      routine_id: 'r-1',
      name: 'Día Externo',
      order_index: 0,
      user_id: null,
      created_at: '2026-12-18T10:00:00.000Z',
      updated_at: '2026-12-18T10:00:00.000Z',
      deleted_at: null,
      sync_status: 'pending' as const,
      exercises: [],
    };

    const baseProps = {
      loading: false,
      exercises: [],
      hasActiveWorkout: false,
      onCreateDay: vi.fn().mockResolvedValue(undefined),
      onRenameDay: vi.fn().mockResolvedValue(undefined),
      onDeleteDay: vi.fn().mockResolvedValue(undefined),
      onReorderDays: vi.fn().mockResolvedValue(undefined),
      onAddExerciseToDay: vi.fn().mockResolvedValue(undefined),
      onCreateCustomExerciseAndAdd: vi.fn().mockResolvedValue(undefined),
      onChangeTargetSets: vi.fn().mockResolvedValue(undefined),
      onRemoveExercise: vi.fn().mockResolvedValue(undefined),
      onReorderExercises: vi.fn().mockResolvedValue(undefined),
      onStartWorkout: vi.fn(),
    };

    const { rerender } = render(<RoutinesPage {...baseProps} days={[mockDay]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Abrir Día Externo' }));
    expect(screen.getByTestId('routine-detail-view')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Iniciar entrenamiento' })).toBeDisabled();

    // External deletion / reset removes the day from props
    rerender(<RoutinesPage {...baseProps} days={[]} />);

    expect(screen.queryByTestId('routine-detail-view')).not.toBeInTheDocument();
    expect(screen.getByText('Todavía no tenés días configurados')).toBeInTheDocument();
  });

  it('disables Start Workout in both compact list and detail view when another workout is active', async () => {
    await setAppLanguage('es');
    const mockDayWithExercise = {
      id: 'day-active-1',
      routine_id: 'r-1',
      name: 'Día Activo',
      order_index: 0,
      user_id: null,
      created_at: '2026-12-18T10:00:00.000Z',
      updated_at: '2026-12-18T10:00:00.000Z',
      deleted_at: null,
      sync_status: 'pending' as const,
      exercises: [
        {
          id: 're-1',
          routine_day_id: 'day-active-1',
          exercise_id: 'ex-1',
          order_index: 0,
          target_sets: 3,
          user_id: null,
          created_at: '2026-12-18T10:00:00.000Z',
          updated_at: '2026-12-18T10:00:00.000Z',
          deleted_at: null,
          sync_status: 'pending' as const,
          exercise: {
            id: 'ex-1',
            name: 'Press de banca con barra',
            i18n_key: 'exercises.bench_press_barbell',
            muscle_group: 'chest' as const,
            type: 'weight_reps' as const,
            met: 5,
            sec_per_rep: 4,
            is_custom: false,
            user_id: null,
            created_at: '2026-12-18T10:00:00.000Z',
            updated_at: '2026-12-18T10:00:00.000Z',
            deleted_at: null,
            sync_status: 'pending' as const,
          },
        },
      ],
    };

    const onStartWorkout = vi.fn();

    render(
      <RoutinesPage
        loading={false}
        days={[mockDayWithExercise]}
        exercises={[]}
        hasActiveWorkout={true}
        onCreateDay={vi.fn().mockResolvedValue(undefined)}
        onRenameDay={vi.fn().mockResolvedValue(undefined)}
        onDeleteDay={vi.fn().mockResolvedValue(undefined)}
        onReorderDays={vi.fn().mockResolvedValue(undefined)}
        onAddExerciseToDay={vi.fn().mockResolvedValue(undefined)}
        onCreateCustomExerciseAndAdd={vi.fn().mockResolvedValue(undefined)}
        onChangeTargetSets={vi.fn().mockResolvedValue(undefined)}
        onRemoveExercise={vi.fn().mockResolvedValue(undefined)}
        onReorderExercises={vi.fn().mockResolvedValue(undefined)}
        onStartWorkout={onStartWorkout}
      />,
    );

    const rowPlayBtn = screen.getByRole('button', { name: 'Iniciar entrenamiento' });
    expect(rowPlayBtn).toBeDisabled();
    fireEvent.click(rowPlayBtn);
    expect(onStartWorkout).not.toHaveBeenCalled();

    // Enter detail view -> Start Workout is still disabled and notice is displayed
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Día Activo' }));
    const detail = screen.getByTestId('routine-detail-view');
    expect(within(detail).getByRole('button', { name: 'Iniciar entrenamiento' })).toBeDisabled();
    expect(
      within(detail).getByText(
        'Ya hay un entrenamiento en curso. Finalizalo o descartalo antes de iniciar otro.',
      ),
    ).toBeInTheDocument();
  });
});
