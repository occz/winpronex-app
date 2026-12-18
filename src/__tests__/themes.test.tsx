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

  it('loads graphite-matte by default as the first theme, preserves prior themes, switches live (including neon-pink), persists to localStorage, and updates meta theme-color', async () => {
    expect(DEFAULT_THEME_ID).toBe('graphite-matte');
    expect(resolveStoredTheme()).toBe('graphite-matte');
    expect(THEMES).toHaveLength(7);
    expect(THEMES[0].id).toBe('graphite-matte');
    expect(THEMES.map((t) => t.id)).toEqual([
      'graphite-matte',
      'neon-pink',
      'obsidian-volt',
      'midnight-cobalt',
      'carbon-ember',
      'nordic-frost',
      'sand-terracotta',
    ]);

    const { unmount } = render(<App />);

    expect(document.documentElement.dataset.theme).toBe('graphite-matte');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ).toBe('#0d1117');

    // Open Themes tab (ES)
    fireEvent.click(screen.getByRole('button', { name: 'Temas' }));
    await screen.findByText('Grafito Mate');
    expect(screen.getByText('Rosa Neón')).toBeInTheDocument();
    expect(screen.getByText('Obsidian Volt')).toBeInTheDocument();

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

    // Switch back to graphite-matte explicitly
    fireEvent.click(screen.getByTestId('theme-option-graphite-matte'));
    expect(document.documentElement.dataset.theme).toBe('graphite-matte');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('graphite-matte');
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ).toBe('#0d1117');

    // Switch to sand-terracotta
    fireEvent.click(screen.getByTestId('theme-option-sand-terracotta'));
    expect(document.documentElement.dataset.theme).toBe('sand-terracotta');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('sand-terracotta');
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ).toBe('#f5efe6');

    // Switch language to EN and verify localized names for the new matte themes
    fireEvent.click(screen.getByRole('button', { name: 'EN' }));
    await screen.findByText('Graphite Matte');
    expect(screen.getByText('Neon Pink')).toBeInTheDocument();

    // Remount app -> restores persisted sand-terracotta theme
    unmount();
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe('sand-terracotta');

    // Remount with neon-pink stored -> restores neon-pink cleanly
    cleanup();
    window.localStorage.setItem(THEME_STORAGE_KEY, 'neon-pink');
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe('neon-pink');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ).toBe('#0b0a0f');

    // Remount with graphite-matte stored -> restores graphite-matte cleanly
    cleanup();
    window.localStorage.setItem(THEME_STORAGE_KEY, 'graphite-matte');
    render(<App />);
    expect(document.documentElement.dataset.theme).toBe('graphite-matte');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute('content'),
    ).toBe('#0d1117');

    // Invalid stored value falls back safely to graphite-matte
    window.localStorage.setItem(THEME_STORAGE_KEY, 'unknown-theme');
    expect(resolveStoredTheme()).toBe('graphite-matte');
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
