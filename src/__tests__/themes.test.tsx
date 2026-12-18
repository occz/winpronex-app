import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { db } from '../db/database';
import { exercisesRepository, routinesRepository } from '../db/repositories';
import { setAppLanguage } from '../i18n';
import {
  DEFAULT_THEME_ID,
  THEMES,
  THEME_STORAGE_KEY,
  resolveStoredTheme,
} from '../theme/themes';

describe('Phase 6 Theme system, ThemesPage, persistence, and mid-workout switching', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    await setAppLanguage('es');
  });

  afterEach(() => {
    cleanup();
  });

  it('loads obsidian-volt by default, switches themes live (including matte-github and neon-pink), persists to localStorage, and updates meta theme-color', async () => {
    expect(resolveStoredTheme()).toBe(DEFAULT_THEME_ID);
    expect(THEMES).toHaveLength(7);

    const { unmount } = render(<App />);

    expect(document.documentElement.dataset.theme).toBe('obsidian-volt');
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ).toBe('#090a0d');

    // Open Themes tab
    fireEvent.click(screen.getByRole('button', { name: 'Temas' }));
    await screen.findByText('Obsidian Volt');
    expect(screen.getByText('Matte GitHub')).toBeInTheDocument();
    expect(screen.getByText('Neon Pink')).toBeInTheDocument();

    // Switch to matte-github (dark matte)
    fireEvent.click(screen.getByTestId('theme-option-matte-github'));
    expect(document.documentElement.dataset.theme).toBe('matte-github');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('matte-github');
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ).toBe('#0d1117');

    // Switch to neon-pink (dark matte + neon pink)
    fireEvent.click(screen.getByTestId('theme-option-neon-pink'));
    expect(document.documentElement.dataset.theme).toBe('neon-pink');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('neon-pink');
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ).toBe('#0b0a0f');

    // Switch to nordic-frost (light mode)
    fireEvent.click(screen.getByTestId('theme-option-nordic-frost'));
    expect(document.documentElement.dataset.theme).toBe('nordic-frost');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('nordic-frost');
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ).toBe('#f1f5f9');

    // Switch to sand-terracotta
    fireEvent.click(screen.getByTestId('theme-option-sand-terracotta'));
    expect(document.documentElement.dataset.theme).toBe('sand-terracotta');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('sand-terracotta');
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ).toBe('#f5efe6');

    // Remount app -> restores persisted sand-terracotta theme
    unmount();
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe('sand-terracotta');

    // Remount with neon-pink stored -> restores neon-pink cleanly
    cleanup();
    window.localStorage.setItem(THEME_STORAGE_KEY, 'neon-pink');
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe('neon-pink');
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ).toBe('#0b0a0f');

    // Invalid stored value falls back safely to obsidian-volt
    window.localStorage.setItem(THEME_STORAGE_KEY, 'unknown-theme');
    expect(resolveStoredTheme()).toBe('obsidian-volt');
  });

  it('switches both theme and ES/EN language mid-workout without losing active session state', async () => {
    await exercisesRepository.ensureSeeded();
    const routine = await routinesRepository.ensureDefaultRoutine('Mi Rutina');
    const day = await routinesRepository.createDay(routine.id, 'Día A');
    const exercises = await exercisesRepository.getAllActive();
    const bench = exercises.find((e) => e.i18n_key === 'exercises.bench_press_barbell')!;
    await routinesRepository.addExerciseToDay(day.id, bench.id, 1);

    render(<App />);

    // Start workout and enter set values
    fireEvent.click(await screen.findByRole('button', { name: 'Iniciar entrenamiento' }));
    await screen.findByTestId('global-timer');
    fireEvent.change(screen.getByLabelText('kg 1'), { target: { value: '85' } });
    fireEvent.change(screen.getByLabelText('reps 1'), { target: { value: '8' } });

    // Navigate to Themes tab mid-workout
    fireEvent.click(screen.getByRole('button', { name: 'Temas' }));
    await screen.findByTestId('active-workout-banner');

    // Change theme to carbon-ember AND switch language ES -> EN
    fireEvent.click(screen.getByTestId('theme-option-carbon-ember'));
    fireEvent.click(screen.getByRole('button', { name: 'EN' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Themes' })).toBeInTheDocument();
    });
    expect(document.documentElement.dataset.theme).toBe('carbon-ember');
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ).toBe('#100d0b');

    // Resume workout and verify entered values & theme remained intact
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    await screen.findByTestId('global-timer');
    expect(screen.getByText('Barbell Bench Press')).toBeInTheDocument();
    expect(screen.getByLabelText('kg 1')).toHaveValue(85);
    expect(screen.getByLabelText('reps 1')).toHaveValue(8);
    expect(document.documentElement.dataset.theme).toBe('carbon-ember');
  });
});
