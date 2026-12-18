import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BODY_WEIGHT_KG,
  calculateEpley1RM,
  calculateExerciseLiveProjection,
  calculateKcalPerMin,
  calculateSessionLiveProjection,
  calculateSetCalories,
  computeExercisePersonalRecords,
  getBestExercise1RM,
  getBestExerciseDurationSec,
  resolveBodyWeightSnapshot,
} from '../domain/formulas';
import type { Exercise, WorkoutSession, WorkoutSet } from '../domain/types';

function makeExercise(overrides: Partial<Exercise>): Exercise {
  return {
    id: crypto.randomUUID(),
    user_id: null,
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
    deleted_at: null,
    sync_status: 'pending',
    name: 'Bench Press',
    i18n_key: 'exercises.bench_press_barbell',
    muscle_group: 'chest',
    type: 'weight_reps',
    met: 5.0,
    sec_per_rep: 4,
    is_custom: false,
    ...overrides,
  };
}

describe('Phase 2 pure formulas engine (src/domain/formulas.ts)', () => {
  it('resolves default body weight snapshot (75 kg) when empty or invalid', () => {
    expect(DEFAULT_BODY_WEIGHT_KG).toBe(75);
    expect(resolveBodyWeightSnapshot(undefined)).toBe(75);
    expect(resolveBodyWeightSnapshot(null)).toBe(75);
    expect(resolveBodyWeightSnapshot(0)).toBe(75);
    expect(resolveBodyWeightSnapshot(-10)).toBe(75);
    expect(resolveBodyWeightSnapshot(Number.NaN)).toBe(75);
    expect(resolveBodyWeightSnapshot(82.5)).toBe(82.5);
  });

  it('computes Epley 1RM accurately: no inflation at 1 rep, and 90x6 beats 100x1', () => {
    const oneRep = calculateEpley1RM({
      type: 'weight_reps',
      weight_kg: 100,
      reps: 1,
      body_weight_snapshot: 75,
    });
    expect(oneRep).toBe(100);

    const sixReps = calculateEpley1RM({
      type: 'weight_reps',
      weight_kg: 90,
      reps: 6,
      body_weight_snapshot: 75,
    });
    expect(sixReps).toBe(108);

    const best = getBestExercise1RM(
      [
        { completed: true, weight_kg: 100, reps: 1 },
        { completed: true, weight_kg: 90, reps: 6 },
        { completed: false, weight_kg: 150, reps: 10 },
      ],
      'weight_reps',
      75,
    );
    expect(best).toBe(108);
  });

  it('computes bodyweight 1RM with and without extra weight', () => {
    // 75 kg bodyweight, no extra load, 10 reps -> 75 * (1 + 10/30) = 100
    expect(
      calculateEpley1RM({
        type: 'bodyweight',
        weight_kg: null,
        reps: 10,
        body_weight_snapshot: 75,
      }),
    ).toBe(100);

    // 75 kg bodyweight + 15 kg extra load = 90 kg effective, 6 reps -> 108
    expect(
      calculateEpley1RM({
        type: 'bodyweight',
        weight_kg: 15,
        reps: 6,
        body_weight_snapshot: 75,
      }),
    ).toBe(108);

    // 1 rep bodyweight -> no inflation
    expect(
      calculateEpley1RM({
        type: 'bodyweight',
        weight_kg: 10,
        reps: 1,
        body_weight_snapshot: 80,
      }),
    ).toBe(90);
  });

  it('returns null 1RM for duration exercises and calculates best duration + calories', () => {
    expect(
      calculateEpley1RM({
        type: 'duration',
        weight_kg: null,
        reps: null,
        body_weight_snapshot: 75,
      }),
    ).toBeNull();

    expect(
      getBestExercise1RM(
        [{ completed: true, weight_kg: null, reps: null, estimated_1rm: 99 }],
        'duration',
        75,
      ),
    ).toBeNull();

    expect(
      getBestExerciseDurationSec([
        { completed: true, duration_sec: 45 },
        { completed: true, duration_sec: 75 },
        { completed: false, duration_sec: 120 },
      ]),
    ).toBe(75);

    // kcal_per_min = (3.8 * 3.5 * 75) / 200 = 4.9875 -> 60s = 5.0 kcal
    expect(calculateKcalPerMin(3.8, 75)).toBeCloseTo(4.9875, 4);
    expect(
      calculateSetCalories({
        type: 'duration',
        met: 3.8,
        sec_per_rep: 4,
        body_weight_snapshot: 75,
        reps: null,
        duration_sec: 60,
      }),
    ).toBe(5);
  });

  it('computes active + rest calories for strength exercises scaled by body weight', () => {
    const kcal75 = calculateSetCalories({
      type: 'weight_reps',
      met: 5.0,
      sec_per_rep: 4,
      body_weight_snapshot: 75,
      reps: 10,
      duration_sec: null,
      rest_sec: 60,
    });
    const kcal90 = calculateSetCalories({
      type: 'weight_reps',
      met: 5.0,
      sec_per_rep: 4,
      body_weight_snapshot: 90,
      reps: 10,
      duration_sec: null,
      rest_sec: 60,
    });

    // Active: (5 * 3.5 * 75 / 200) * (40/60) = 6.5625 * 0.6667 = 4.375
    // Rest:   (1.5 * 3.5 * 75 / 200) * (60/60) = 1.96875
    // Total:  ~6.3 kcal
    expect(kcal75).toBeCloseTo(6.3, 1);
    expect(kcal90).toBeGreaterThan(kcal75);
  });

  it('produces zero negatives or NaN in live projections without history or after surpassing target', () => {
    const bench = makeExercise({});

    // No previous history
    const noHistoryEx = calculateExerciseLiveProjection({
      exercise: bench,
      bodyWeightSnapshot: 75,
      currentSets: [],
      previousStats: null,
    });
    expect(noHistoryEx.hasHistory).toBe(false);
    expect(noHistoryEx.remainingCalories).toBe(0);
    expect(noHistoryEx.estimatedSetsRemaining).toBe(0);
    expect(noHistoryEx.estimatedRepsRemaining).toBe(0);
    expect(Number.isNaN(noHistoryEx.currentCalories)).toBe(false);

    // Partial progress against previous 30 kcal (3 sets, 30 reps)
    const partialEx = calculateExerciseLiveProjection({
      exercise: bench,
      bodyWeightSnapshot: 75,
      currentSets: [
        {
          completed: true,
          weight_kg: 80,
          reps: 10,
          duration_sec: null,
          estimated_1rm: 106.7,
          calories: 10,
        },
      ],
      previousStats: {
        exercise_id: bench.id,
        last1RM: 100,
        lastBestDurationSec: null,
        lastCalories: 30,
        completedSetsCount: 3,
        totalReps: 30,
        totalDurationSec: 0,
      },
    });
    expect(partialEx.hasHistory).toBe(true);
    expect(partialEx.targetReached).toBe(false);
    expect(partialEx.remainingCalories).toBe(20);
    expect(partialEx.estimatedSetsRemaining).toBe(2);
    expect(partialEx.estimatedRepsRemaining).toBe(20);

    // Surpassed target (45 kcal vs 30 kcal)
    const surpassedEx = calculateExerciseLiveProjection({
      exercise: bench,
      bodyWeightSnapshot: 75,
      currentSets: [
        {
          completed: true,
          weight_kg: 80,
          reps: 10,
          duration_sec: null,
          estimated_1rm: 106.7,
          calories: 45,
        },
      ],
      previousStats: {
        exercise_id: bench.id,
        last1RM: 100,
        lastBestDurationSec: null,
        lastCalories: 30,
        completedSetsCount: 3,
        totalReps: 30,
        totalDurationSec: 0,
      },
    });
    expect(surpassedEx.targetReached).toBe(true);
    expect(surpassedEx.remainingCalories).toBe(0);
    expect(surpassedEx.estimatedSetsRemaining).toBe(0);
    expect(surpassedEx.estimatedRepsRemaining).toBe(0);

    // Global session projection: no history
    const noHistorySession = calculateSessionLiveProjection({
      currentCalories: 25,
      currentCompletedSetsCount: 3,
      currentCompletedReps: 30,
      elapsedSec: 300,
      previousDaySession: null,
    });
    expect(noHistorySession.hasHistory).toBe(false);
    expect(noHistorySession.estimatedRemainingTimeSec).toBe(0);
    expect(noHistorySession.progressPercent).toBe(0);

    // Global session projection: partial & surpassed
    const partialSession = calculateSessionLiveProjection({
      currentCalories: 100,
      currentCompletedSetsCount: 5,
      currentCompletedReps: 50,
      elapsedSec: 600,
      previousDaySession: {
        session_id: 's1',
        finished_at: '2026-12-15T10:00:00.000Z',
        total_calories: 200,
        duration_sec: 1200,
        completedSetsCount: 10,
        totalReps: 100,
        exerciseCount: 4,
      },
    });
    expect(partialSession.progressPercent).toBe(50);
    expect(partialSession.remainingCalories).toBe(100);
    expect(partialSession.estimatedSetsRemaining).toBe(5);
    expect(partialSession.estimatedRepsRemaining).toBe(50);
    expect(partialSession.estimatedExercisesRemaining).toBe(2);
    expect(partialSession.estimatedRemainingTimeSec).toBe(600);

    const surpassedSession = calculateSessionLiveProjection({
      currentCalories: 260,
      currentCompletedSetsCount: 12,
      currentCompletedReps: 120,
      elapsedSec: 1500,
      previousDaySession: {
        session_id: 's1',
        finished_at: '2026-12-15T10:00:00.000Z',
        total_calories: 200,
        duration_sec: 1200,
        completedSetsCount: 10,
        totalReps: 100,
        exerciseCount: 4,
      },
    });
    expect(surpassedSession.targetReached).toBe(true);
    expect(surpassedSession.progressPercent).toBe(100);
    expect(surpassedSession.remainingCalories).toBe(0);
    expect(surpassedSession.estimatedRemainingTimeSec).toBe(0);
  });

  it('aggregates personal records across weight_reps, bodyweight, and duration', () => {
    const bench = makeExercise({ id: 'ex-bench', type: 'weight_reps' });
    const plank = makeExercise({
      id: 'ex-plank',
      name: 'Plank',
      i18n_key: 'exercises.plank',
      muscle_group: 'core',
      type: 'duration',
      met: 3.8,
    });

    const session: WorkoutSession = {
      id: 'sess-1',
      user_id: null,
      created_at: '2026-12-10T10:00:00.000Z',
      updated_at: '2026-12-10T10:45:00.000Z',
      deleted_at: null,
      sync_status: 'pending',
      routine_day_id: 'day-1',
      started_at: '2026-12-10T10:00:00.000Z',
      finished_at: '2026-12-10T10:45:00.000Z',
      duration_sec: 2700,
      total_calories: 120,
      body_weight_snapshot: 75,
    };

    const sets: WorkoutSet[] = [
      {
        id: 'set-1',
        user_id: null,
        created_at: '2026-12-10T10:05:00.000Z',
        updated_at: '2026-12-10T10:05:00.000Z',
        deleted_at: null,
        sync_status: 'pending',
        session_id: 'sess-1',
        exercise_id: 'ex-bench',
        set_number: 1,
        weight_kg: 100,
        reps: 1,
        duration_sec: null,
        estimated_1rm: 100,
        calories: 5,
        completed: true,
        completed_at: '2026-12-10T10:05:00.000Z',
      },
      {
        id: 'set-2',
        user_id: null,
        created_at: '2026-12-10T10:08:00.000Z',
        updated_at: '2026-12-10T10:08:00.000Z',
        deleted_at: null,
        sync_status: 'pending',
        session_id: 'sess-1',
        exercise_id: 'ex-bench',
        set_number: 2,
        weight_kg: 90,
        reps: 6,
        duration_sec: null,
        estimated_1rm: 108,
        calories: 6,
        completed: true,
        completed_at: '2026-12-10T10:08:00.000Z',
      },
      {
        id: 'set-3',
        user_id: null,
        created_at: '2026-12-10T10:15:00.000Z',
        updated_at: '2026-12-10T10:15:00.000Z',
        deleted_at: null,
        sync_status: 'pending',
        session_id: 'sess-1',
        exercise_id: 'ex-plank',
        set_number: 1,
        weight_kg: null,
        reps: null,
        duration_sec: 75,
        estimated_1rm: null,
        calories: 6.2,
        completed: true,
        completed_at: '2026-12-10T10:15:00.000Z',
      },
    ];

    const prs = computeExercisePersonalRecords([bench, plank], [session], sets);
    const benchPR = prs.find((r) => r.exercise.id === 'ex-bench')!;
    const plankPR = prs.find((r) => r.exercise.id === 'ex-plank')!;

    expect(benchPR.best1RM?.value).toBe(108);
    expect(benchPR.maxWeightKg?.value).toBe(100);
    expect(benchPR.bestSetVolume?.value).toBe(540);
    expect(benchPR.bestDurationSec).toBeNull();

    expect(plankPR.best1RM).toBeNull();
    expect(plankPR.bestDurationSec?.value).toBe(75);
  });
});
