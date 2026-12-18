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
import type {
  ActiveWorkoutState,
  Exercise,
  PreviousDaySessionSummary,
  WorkoutSession,
  WorkoutSet,
} from '../domain/types';
import { computeWorkoutMetrics } from '../domain/workoutLogic';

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

    // kcal_per_min = (3.8 * 3.5 * 75) / 200 = 4.9875 -> 60s = 5.0 kcal, 90s = 7.5 kcal
    expect(calculateKcalPerMin(3.8, 75)).toBeCloseTo(4.9875, 4);
    expect(
      calculateSetCalories({
        type: 'duration',
        met: 3.8,
        body_weight_snapshot: 75,
        reps: null,
        duration_sec: 60,
      }),
    ).toBe(5);
    expect(
      calculateSetCalories({
        type: 'duration',
        met: 3.8,
        body_weight_snapshot: 75,
        reps: null,
        duration_sec: 90,
      }),
    ).toBe(7.5);
  });

  it('computes weight_reps calories monotonically with lifted load (100x8 > 40x8 > 20x8)', () => {
    // Bench Press MET 5.0, body_weight = 75 kg, 8 reps:
    // stab = 8 * 5.0 * 0.0012 * 75 = 3.6
    // load(20)  = 20 * 8 * 0.018 * (5.0 / 4.5)  = 3.2  -> 6.8
    // load(40)  = 40 * 8 * 0.018 * (5.0 / 4.5)  = 6.4  -> 10.0
    // load(100) = 100 * 8 * 0.018 * (5.0 / 4.5) = 16.0 -> 19.6
    const kcal20 = calculateSetCalories({
      type: 'weight_reps',
      met: 5.0,
      body_weight_snapshot: 75,
      weight_kg: 20,
      reps: 8,
      duration_sec: null,
    });
    const kcal40 = calculateSetCalories({
      type: 'weight_reps',
      met: 5.0,
      body_weight_snapshot: 75,
      weight_kg: 40,
      reps: 8,
      duration_sec: null,
    });
    const kcal100 = calculateSetCalories({
      type: 'weight_reps',
      met: 5.0,
      body_weight_snapshot: 75,
      weight_kg: 100,
      reps: 8,
      duration_sec: null,
    });

    expect(kcal20).toBe(6.8);
    expect(kcal40).toBe(10);
    expect(kcal100).toBe(19.6);
    expect(kcal40).toBeGreaterThan(kcal20);
    expect(kcal100).toBeGreaterThan(kcal40);
  });

  it('scales strength calories by MET (compound > isolation) and body weight snapshot', () => {
    const isolation = calculateSetCalories({
      type: 'weight_reps',
      met: 3.5,
      body_weight_snapshot: 75,
      weight_kg: 40,
      reps: 10,
      duration_sec: null,
    });
    const compound = calculateSetCalories({
      type: 'weight_reps',
      met: 5.5,
      body_weight_snapshot: 75,
      weight_kg: 40,
      reps: 10,
      duration_sec: null,
    });

    // Isolation: stab = 10*3.5*0.0012*75 = 3.15, load = 40*10*0.018*(3.5/4.5) = 5.6 -> 8.75 -> 8.8
    // Compound:  stab = 10*5.5*0.0012*75 = 4.95, load = 40*10*0.018*(5.5/4.5) = 8.8 -> 13.75 -> 13.8
    expect(isolation).toBe(8.8);
    expect(compound).toBe(13.8);
    expect(compound).toBeGreaterThan(isolation);

    const lighterUser = calculateSetCalories({
      type: 'weight_reps',
      met: 5.0,
      body_weight_snapshot: 60,
      weight_kg: 50,
      reps: 10,
      duration_sec: null,
    });
    const heavierUser = calculateSetCalories({
      type: 'weight_reps',
      met: 5.0,
      body_weight_snapshot: 95,
      weight_kg: 50,
      reps: 10,
      duration_sec: null,
    });
    expect(heavierUser).toBeGreaterThan(lighterUser);
  });

  it('computes bodyweight calories with and without extra load (lastre)', () => {
    // Pull-up MET 5.5, body_weight = 75 kg, 10 reps:
    // Unweighted: stab = 4.95, load = 75 * 10 * 0.018 * (5.5 / 4.5) = 16.5 -> 21.45 -> 21.5
    // Weighted (+10 kg): stab = 4.95, load = 85 * 10 * 0.018 * (5.5 / 4.5) = 18.7 -> 23.65 -> 23.7
    const unweightedNull = calculateSetCalories({
      type: 'bodyweight',
      met: 5.5,
      body_weight_snapshot: 75,
      weight_kg: null,
      reps: 10,
      duration_sec: null,
    });
    const unweightedZero = calculateSetCalories({
      type: 'bodyweight',
      met: 5.5,
      body_weight_snapshot: 75,
      weight_kg: 0,
      reps: 10,
      duration_sec: null,
    });
    const weighted = calculateSetCalories({
      type: 'bodyweight',
      met: 5.5,
      body_weight_snapshot: 75,
      weight_kg: 10,
      reps: 10,
      duration_sec: null,
    });
    const negativeExtra = calculateSetCalories({
      type: 'bodyweight',
      met: 5.5,
      body_weight_snapshot: 75,
      weight_kg: -20,
      reps: 10,
      duration_sec: null,
    });

    expect(unweightedNull).toBe(21.5);
    expect(unweightedZero).toBe(21.5);
    expect(negativeExtra).toBe(21.5);
    expect(weighted).toBe(23.7);
    expect(weighted).toBeGreaterThan(unweightedNull);
  });

  it('is 100% independent of session duration and rest intervals between sets for strength exercises', () => {
    const bench = makeExercise({ id: 'ex-bench', type: 'weight_reps', met: 5.0 });
    const pullUp = makeExercise({ id: 'ex-pullup', type: 'bodyweight', met: 5.5 });
    const prevDay: PreviousDaySessionSummary = {
      session_id: 'prev-1',
      finished_at: '2026-12-10T10:30:00.000Z',
      total_calories: 120,
      duration_sec: 1800,
      completedSetsCount: 6,
      totalReps: 60,
      exerciseCount: 2,
    };

    const makeWorkoutWithTimestamps = (
      setTimestamps: [string, string, string],
    ): ActiveWorkoutState => ({
      routineDayId: 'day-1',
      routineDayName: 'Día A',
      startedAt: '2026-12-18T10:00:00.000Z',
      startedAtMs: Date.parse('2026-12-18T10:00:00.000Z'),
      restStartedAtMs: Date.parse(setTimestamps[2]),
      bodyWeightSnapshot: 75,
      previousDaySession: prevDay,
      exercises: [
        {
          routine_exercise_id: 're-bench',
          exercise: bench,
          previousSetsByNumber: {},
          previousStats: {
            exercise_id: bench.id,
            last1RM: 100,
            lastBestDurationSec: null,
            lastCalories: 40,
            completedSetsCount: 3,
            totalReps: 24,
            totalDurationSec: 0,
          },
          sets: [
            {
              clientKey: 'b1',
              set_number: 1,
              weightInput: '60',
              repsInput: '8',
              durationInput: '',
              completed: true,
              completed_at: setTimestamps[0],
            },
            {
              clientKey: 'b2',
              set_number: 2,
              weightInput: '60',
              repsInput: '8',
              durationInput: '',
              completed: true,
              completed_at: setTimestamps[1],
            },
          ],
        },
        {
          routine_exercise_id: 're-pullup',
          exercise: pullUp,
          previousSetsByNumber: {},
          previousStats: {
            exercise_id: pullUp.id,
            last1RM: 100,
            lastBestDurationSec: null,
            lastCalories: 60,
            completedSetsCount: 3,
            totalReps: 30,
            totalDurationSec: 0,
          },
          sets: [
            {
              clientKey: 'p1',
              set_number: 1,
              weightInput: '',
              repsInput: '10',
              durationInput: '',
              completed: true,
              completed_at: setTimestamps[2],
            },
          ],
        },
      ],
    });

    // Fast session: 5 minutes total, 30s rest between sets
    const fastWorkout = makeWorkoutWithTimestamps([
      '2026-12-18T10:01:00.000Z',
      '2026-12-18T10:01:30.000Z',
      '2026-12-18T10:02:00.000Z',
    ]);
    // Slow session: 40 minutes total, 5 minutes (300s) rest between sets
    const slowWorkout = makeWorkoutWithTimestamps([
      '2026-12-18T10:05:00.000Z',
      '2026-12-18T10:10:00.000Z',
      '2026-12-18T10:15:00.000Z',
    ]);

    const fastMetrics = computeWorkoutMetrics(fastWorkout, 300);
    const slowMetrics = computeWorkoutMetrics(slowWorkout, 2400);

    // Identical calories per set, per exercise, and total session
    expect(fastMetrics.totalCalories).toBe(slowMetrics.totalCalories);
    expect(fastMetrics.setsPayload.map((s) => s.calories)).toEqual(
      slowMetrics.setsPayload.map((s) => s.calories),
    );
    expect(fastMetrics.exerciseProjections['re-bench']).toEqual(
      slowMetrics.exerciseProjections['re-bench'],
    );
    expect(fastMetrics.exerciseProjections['re-pullup']).toEqual(
      slowMetrics.exerciseProjections['re-pullup'],
    );

    // Global session calories & set/rep estimates remain identical; only estimatedRemainingTimeSec varies with pace
    expect(fastMetrics.sessionProjection.currentCalories).toBe(
      slowMetrics.sessionProjection.currentCalories,
    );
    expect(fastMetrics.sessionProjection.remainingCalories).toBe(
      slowMetrics.sessionProjection.remainingCalories,
    );
    expect(fastMetrics.sessionProjection.estimatedSetsRemaining).toBe(
      slowMetrics.sessionProjection.estimatedSetsRemaining,
    );
    expect(fastMetrics.sessionProjection.estimatedRepsRemaining).toBe(
      slowMetrics.sessionProjection.estimatedRepsRemaining,
    );
    expect(slowMetrics.sessionProjection.estimatedRemainingTimeSec).toBeGreaterThan(
      fastMetrics.sessionProjection.estimatedRemainingTimeSec,
    );
  });

  it('guards against zero, negative, NaN, and non-finite inputs across all calorie parameters', () => {
    // Invalid reps
    for (const badReps of [0, -5, Number.NaN, Number.POSITIVE_INFINITY, null]) {
      expect(
        calculateSetCalories({
          type: 'weight_reps',
          met: 5.0,
          body_weight_snapshot: 75,
          weight_kg: 60,
          reps: badReps,
          duration_sec: null,
        }),
      ).toBe(0);
      expect(
        calculateSetCalories({
          type: 'bodyweight',
          met: 5.0,
          body_weight_snapshot: 75,
          weight_kg: 10,
          reps: badReps,
          duration_sec: null,
        }),
      ).toBe(0);
    }

    // Invalid MET
    for (const badMet of [0, -4, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(
        calculateSetCalories({
          type: 'weight_reps',
          met: badMet,
          body_weight_snapshot: 75,
          weight_kg: 60,
          reps: 10,
          duration_sec: null,
        }),
      ).toBe(0);
      expect(
        calculateSetCalories({
          type: 'duration',
          met: badMet,
          body_weight_snapshot: 75,
          reps: null,
          duration_sec: 60,
        }),
      ).toBe(0);
      expect(calculateKcalPerMin(badMet, 75)).toBe(0);
    }

    // Invalid body_weight_snapshot
    for (const badBw of [0, -75, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(
        calculateSetCalories({
          type: 'weight_reps',
          met: 5.0,
          body_weight_snapshot: badBw,
          weight_kg: 60,
          reps: 10,
          duration_sec: null,
        }),
      ).toBe(0);
      expect(
        calculateSetCalories({
          type: 'bodyweight',
          met: 5.0,
          body_weight_snapshot: badBw,
          weight_kg: 10,
          reps: 10,
          duration_sec: null,
        }),
      ).toBe(0);
      expect(
        calculateSetCalories({
          type: 'duration',
          met: 3.8,
          body_weight_snapshot: badBw,
          reps: null,
          duration_sec: 60,
        }),
      ).toBe(0);
      expect(calculateKcalPerMin(3.8, badBw)).toBe(0);
    }

    // Invalid weight_kg in weight_reps -> sanitized to 0 (stabilization only, finite & >= 0)
    const zeroWeightKcal = calculateSetCalories({
      type: 'weight_reps',
      met: 5.0,
      body_weight_snapshot: 75,
      weight_kg: 0,
      reps: 10,
      duration_sec: null,
    });
    expect(zeroWeightKcal).toBe(4.5);
    for (const badWeight of [-25, Number.NaN, Number.POSITIVE_INFINITY, null, undefined]) {
      const kcal = calculateSetCalories({
        type: 'weight_reps',
        met: 5.0,
        body_weight_snapshot: 75,
        weight_kg: badWeight,
        reps: 10,
        duration_sec: null,
      });
      expect(Number.isFinite(kcal)).toBe(true);
      expect(kcal).toBe(zeroWeightKcal);
    }

    // Invalid duration_sec in duration -> 0
    for (const badDur of [0, -30, Number.NaN, Number.POSITIVE_INFINITY, null]) {
      expect(
        calculateSetCalories({
          type: 'duration',
          met: 3.8,
          body_weight_snapshot: 75,
          reps: null,
          duration_sec: badDur,
        }),
      ).toBe(0);
    }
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

  it('keeps exercise and session live projections coherent with load-based calories and immune to elapsed time on calories', () => {
    const bench = makeExercise({ type: 'weight_reps', met: 5.0 });
    const lightSetKcal = calculateSetCalories({
      type: 'weight_reps',
      met: bench.met,
      body_weight_snapshot: 75,
      weight_kg: 40,
      reps: 8,
      duration_sec: null,
    }); // 10.0 kcal
    const heavySetKcal = calculateSetCalories({
      type: 'weight_reps',
      met: bench.met,
      body_weight_snapshot: 75,
      weight_kg: 100,
      reps: 8,
      duration_sec: null,
    }); // 19.6 kcal

    const previousStats = {
      exercise_id: bench.id,
      last1RM: 120,
      lastBestDurationSec: null,
      lastCalories: 40,
      completedSetsCount: 4,
      totalReps: 32,
      totalDurationSec: 0,
    };

    const lightProjection = calculateExerciseLiveProjection({
      exercise: bench,
      bodyWeightSnapshot: 75,
      currentSets: [
        {
          completed: true,
          weight_kg: 40,
          reps: 8,
          duration_sec: null,
          estimated_1rm: 50.7,
          calories: lightSetKcal,
        },
      ],
      previousStats,
    });

    const heavyProjection = calculateExerciseLiveProjection({
      exercise: bench,
      bodyWeightSnapshot: 75,
      currentSets: [
        {
          completed: true,
          weight_kg: 100,
          reps: 8,
          duration_sec: null,
          estimated_1rm: 126.7,
          calories: heavySetKcal,
        },
      ],
      previousStats,
    });

    expect(lightProjection.remainingCalories).toBe(30);
    expect(lightProjection.estimatedSetsRemaining).toBe(3);
    expect(heavyProjection.remainingCalories).toBe(20.4);
    expect(heavyProjection.estimatedSetsRemaining).toBe(2);
    expect(heavyProjection.estimatedRepsRemaining).toBeLessThan(
      lightProjection.estimatedRepsRemaining,
    );

    // Fallback projection when no sets completed yet and previous counts are 0
    const fallbackProjection = calculateExerciseLiveProjection({
      exercise: bench,
      bodyWeightSnapshot: 75,
      currentSets: [],
      previousStats: {
        exercise_id: bench.id,
        last1RM: 100,
        lastBestDurationSec: null,
        lastCalories: 18,
        completedSetsCount: 0,
        totalReps: 0,
        totalDurationSec: 0,
      },
    });
    expect(fallbackProjection.remainingCalories).toBe(18);
    expect(fallbackProjection.estimatedSetsRemaining).toBeGreaterThan(0);
    expect(fallbackProjection.estimatedRepsRemaining).toBeGreaterThan(0);

    // Session projection: changing elapsedSec changes remaining time estimate only, never calories/sets/reps
    const prevSession: PreviousDaySessionSummary = {
      session_id: 's-prev',
      finished_at: '2026-12-15T10:00:00.000Z',
      total_calories: 160,
      duration_sec: 1600,
      completedSetsCount: 8,
      totalReps: 80,
      exerciseCount: 4,
    };

    const fastSession = calculateSessionLiveProjection({
      currentCalories: 80,
      currentCompletedSetsCount: 4,
      currentCompletedReps: 40,
      elapsedSec: 300,
      previousDaySession: prevSession,
    });
    const slowSession = calculateSessionLiveProjection({
      currentCalories: 80,
      currentCompletedSetsCount: 4,
      currentCompletedReps: 40,
      elapsedSec: 2400,
      previousDaySession: prevSession,
    });

    expect(fastSession.currentCalories).toBe(80);
    expect(slowSession.currentCalories).toBe(80);
    expect(fastSession.remainingCalories).toBe(slowSession.remainingCalories);
    expect(fastSession.progressPercent).toBe(slowSession.progressPercent);
    expect(fastSession.estimatedSetsRemaining).toBe(slowSession.estimatedSetsRemaining);
    expect(fastSession.estimatedRepsRemaining).toBe(slowSession.estimatedRepsRemaining);
    expect(fastSession.estimatedExercisesRemaining).toBe(slowSession.estimatedExercisesRemaining);
    expect(fastSession.estimatedRemainingTimeSec).toBe(300);
    expect(slowSession.estimatedRemainingTimeSec).toBe(2400);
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
