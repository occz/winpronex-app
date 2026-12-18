import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WinpronexDatabase } from '../db/database';
import { exercisesRepository, routinesRepository, sessionsRepository } from '../db/repositories';
import {
  CALORIE_CALCULATION_VERSION,
  HYBRID_CALORIE_CONFIG,
  calculateLegacySetCalories,
  calculateSetCalories,
  evaluateSetCalories,
  interpolateRirIntensityFactor,
  resolveExerciseCalorieFamily,
  roundToOneDecimal,
} from '../domain/formulas';
import type { ActiveWorkoutState, OneRmReference } from '../domain/types';
import { computeWorkoutMetrics } from '../domain/workoutLogic';

const BENCH_ID = 'ex-bench-1';
const SQUAT_ID = 'ex-squat-1';
const PULLUP_ID = 'ex-pullup-1';
const PLANK_ID = 'ex-plank-1';

function makeExternalOneRm(
  exerciseId: string,
  value: number,
  overrides: Partial<OneRmReference> = {},
): OneRmReference {
  return {
    exercise_id: exerciseId,
    value,
    exercise_type: 'weight_reps',
    load_basis: 'external_load',
    unit: 'kg',
    variant_key: null,
    is_valid: true,
    recorded_at: '2026-12-10T10:00:00.000Z',
    ...overrides,
  };
}

describe('Hybrid strength calorie model (Model A legacy fallback + Model B 1RM/estimated RIR)', () => {
  // 1. Usuario sin 1RM: utiliza exactamente la fórmula actual
  it('1. uses exact legacy formula (Model A) when user has no registered 1RM', () => {
    const input = {
      exercise_id: BENCH_ID,
      type: 'weight_reps' as const,
      met: 5.0,
      i18n_key: 'exercises.bench_press_barbell',
      body_weight_snapshot: 80,
      weight_kg: 80,
      reps: 8,
      duration_sec: null,
      one_rm_reference: null,
    };

    const legacyKcal = calculateLegacySetCalories(input);
    const evaluation = evaluateSetCalories(input);

    // stab = 8 * 5.0 * 0.0012 * 80 = 3.84; load = 80 * 8 * 0.018 * (5.0 / 4.5) = 12.8 -> 16.6 kcal
    expect(legacyKcal).toBe(16.6);
    expect(evaluation.calories).toBe(legacyKcal);
    expect(calculateSetCalories(input)).toBe(legacyKcal);
    expect(evaluation.calculation_model).toBe('legacy');
    expect(evaluation.one_rm_snapshot).toBeNull();
    expect(evaluation.estimated_rir_snapshot).toBeNull();
    expect(evaluation.calculation_version).toBe(CALORIE_CALCULATION_VERSION);
  });

  // 2. Usuario con 1RM válido: utiliza el nuevo modelo
  it('2. uses Model B (1RM + estimated RIR) when a valid compatible 1RM exists and scales by exercise family', () => {
    // 1RM = 100 kg, working = 80 kg -> max_reps = 30 * (100/80 - 1) = 7.5
    // reps = 5 -> RIR = 2.5 -> interpolated intensity_factor = 1.05
    // BW = 80, C = 0.015
    const oneRm = makeExternalOneRm(SQUAT_ID, 100);

    const heavy = evaluateSetCalories({
      exercise_id: SQUAT_ID,
      type: 'weight_reps',
      met: 6.0,
      i18n_key: 'exercises.barbell_squat',
      body_weight_snapshot: 80,
      weight_kg: 80,
      reps: 5,
      duration_sec: null,
      one_rm_reference: oneRm,
    });
    // 80 * 5 * 0.015 * 1.20 * 1.05 = 7.56 -> 7.6
    expect(heavy.calculation_model).toBe('one_rm_estimated');
    expect(heavy.one_rm_snapshot).toBe(100);
    expect(heavy.estimated_rir_snapshot).toBe(2.5);
    expect(heavy.intensity_percentage).toBe(80);
    expect(heavy.exercise_factor).toBe(HYBRID_CALORIE_CONFIG.exerciseFamilyFactors.heavy_compound);
    expect(heavy.intensity_factor).toBe(1.05);
    expect(heavy.calories).toBe(7.6);

    const medium = evaluateSetCalories({
      exercise_id: BENCH_ID,
      type: 'weight_reps',
      met: 5.0,
      i18n_key: 'exercises.bench_press_barbell',
      body_weight_snapshot: 80,
      weight_kg: 80,
      reps: 5,
      duration_sec: null,
      one_rm_reference: makeExternalOneRm(BENCH_ID, 100),
    });
    // 80 * 5 * 0.015 * 1.10 * 1.05 = 6.93 -> 6.9
    expect(medium.calculation_model).toBe('one_rm_estimated');
    expect(medium.exercise_factor).toBe(1.1);
    expect(medium.calories).toBe(6.9);

    const accessory = evaluateSetCalories({
      exercise_id: 'ex-lat-1',
      type: 'weight_reps',
      met: 4.5,
      i18n_key: 'exercises.lat_pulldown',
      body_weight_snapshot: 80,
      weight_kg: 80,
      reps: 5,
      duration_sec: null,
      one_rm_reference: makeExternalOneRm('ex-lat-1', 100),
    });
    // 80 * 5 * 0.015 * 1.00 * 1.05 = 6.3
    expect(accessory.exercise_factor).toBe(1.0);
    expect(accessory.calories).toBe(6.3);

    const isolation = evaluateSetCalories({
      exercise_id: 'ex-curl-1',
      type: 'weight_reps',
      met: 3.8,
      i18n_key: 'exercises.barbell_curl',
      body_weight_snapshot: 80,
      weight_kg: 80,
      reps: 5,
      duration_sec: null,
      one_rm_reference: makeExternalOneRm('ex-curl-1', 100),
    });
    // 80 * 5 * 0.015 * 0.85 * 1.05 = 5.355 -> 5.4
    expect(isolation.exercise_factor).toBe(0.85);
    expect(isolation.calories).toBe(5.4);
    expect(heavy.calories).toBeGreaterThan(medium.calories);
    expect(medium.calories).toBeGreaterThan(accessory.calories);
    expect(accessory.calories).toBeGreaterThan(isolation.calories);

    // Custom exercise family classification fallback by MET
    expect(resolveExerciseCalorieFamily({ met: 6.0 })).toBe('heavy_compound');
    expect(resolveExerciseCalorieFamily({ met: 5.0 })).toBe('medium_compound');
    expect(resolveExerciseCalorieFamily({ met: 4.5 })).toBe('accessory_compound');
    expect(resolveExerciseCalorieFamily({ met: 3.8 })).toBe('isolation');
  });

  // 3. Usuario con 1RM de otro ejercicio: utiliza fallback
  it('3. falls back to legacy Model A when the provided 1RM belongs to a different exercise', () => {
    const input = {
      exercise_id: BENCH_ID,
      type: 'weight_reps' as const,
      met: 5.0,
      i18n_key: 'exercises.bench_press_barbell',
      body_weight_snapshot: 75,
      weight_kg: 80,
      reps: 8,
      duration_sec: null,
      one_rm_reference: makeExternalOneRm(SQUAT_ID, 150),
    };

    const result = evaluateSetCalories(input);
    expect(result.calculation_model).toBe('legacy');
    expect(result.one_rm_snapshot).toBeNull();
    expect(result.calories).toBe(calculateLegacySetCalories(input));
  });

  // 4. Usuario con 1RM igual a cero (o inválido): utiliza fallback
  it('4. falls back to legacy Model A when 1RM is zero, negative, NaN, or marked invalid', () => {
    for (const invalidRef of [
      makeExternalOneRm(BENCH_ID, 0),
      makeExternalOneRm(BENCH_ID, -100),
      makeExternalOneRm(BENCH_ID, Number.NaN),
      makeExternalOneRm(BENCH_ID, 120, { is_valid: false }),
    ]) {
      const input = {
        exercise_id: BENCH_ID,
        type: 'weight_reps' as const,
        met: 5.0,
        body_weight_snapshot: 75,
        weight_kg: 80,
        reps: 8,
        duration_sec: null,
        one_rm_reference: invalidRef,
      };
      const result = evaluateSetCalories(input);
      expect(result.calculation_model).toBe('legacy');
      expect(result.calories).toBe(calculateLegacySetCalories(input));
    }
  });

  // 5. Carga de trabajo igual a cero: fallback
  it('5. falls back to legacy Model A when working weight is zero, null, or negative', () => {
    for (const badWeight of [0, null, -20, Number.NaN]) {
      const input = {
        exercise_id: BENCH_ID,
        type: 'weight_reps' as const,
        met: 5.0,
        body_weight_snapshot: 75,
        weight_kg: badWeight,
        reps: 10,
        duration_sec: null,
        one_rm_reference: makeExternalOneRm(BENCH_ID, 100),
      };
      const result = evaluateSetCalories(input);
      expect(result.calculation_model).toBe('legacy');
      expect(result.calories).toBe(calculateLegacySetCalories(input));
      expect(Number.isFinite(result.calories)).toBe(true);
      expect(result.calories).toBeGreaterThanOrEqual(0);
    }
  });

  // 6. Ejercicio corporal sin 1RM compatible: fallback
  it('6. falls back to legacy Model A for bodyweight exercises without a compatible weighted 1RM', () => {
    // a) Unweighted bodyweight with bodyweight_plus_external 1RM (standard Winpronex PR) -> fallback
    const unweightedInput = {
      exercise_id: PULLUP_ID,
      type: 'bodyweight' as const,
      met: 5.5,
      i18n_key: 'exercises.pull_up',
      body_weight_snapshot: 75,
      weight_kg: null,
      reps: 10,
      duration_sec: null,
      one_rm_reference: {
        exercise_id: PULLUP_ID,
        value: 100,
        exercise_type: 'bodyweight' as const,
        load_basis: 'bodyweight_plus_external' as const,
        unit: 'kg' as const,
      },
    };
    const unweightedEval = evaluateSetCalories(unweightedInput);
    expect(unweightedEval.calculation_model).toBe('legacy');
    expect(unweightedEval.calories).toBe(calculateLegacySetCalories(unweightedInput));

    // b) Bodyweight with mismatched external_load 1RM -> fallback (never compare BW against external 1RM)
    const mismatchedEval = evaluateSetCalories({
      ...unweightedInput,
      weight_kg: 15,
      one_rm_reference: {
        exercise_id: PULLUP_ID,
        value: 40,
        exercise_type: 'bodyweight',
        load_basis: 'external_load',
        unit: 'kg',
      },
    });
    expect(mismatchedEval.calculation_model).toBe('legacy');

    // c) Explicitly compatible weighted-bodyweight external-load 1RM with external ballast > 0 -> uses Model B
    const weightedCompatibleEval = evaluateSetCalories({
      ...unweightedInput,
      weight_kg: 20,
      reps: 8,
      one_rm_reference: {
        exercise_id: PULLUP_ID,
        value: 30,
        exercise_type: 'bodyweight',
        load_basis: 'weighted_bodyweight_external',
        unit: 'kg',
      },
    });
    // max_reps = 30 * (30/20 - 1) = 15; RIR = 15 - 8 = 7 -> factor 0.80
    // BW=75, reps=8, C=0.015, pull_up=medium_compound(1.10), factor=0.80 -> 75*8*0.015*1.1*0.8 = 7.92 -> 7.9
    expect(weightedCompatibleEval.calculation_model).toBe('one_rm_estimated');
    expect(weightedCompatibleEval.estimated_rir_snapshot).toBe(7);
    expect(weightedCompatibleEval.calories).toBe(7.9);
  });

  // 7. RIR estimado igual a cero
  it('7. handles estimated RIR = 0 (at or above theoretical max reps / 1RM) with intensity factor 1.30', () => {
    // 1RM = 100 kg, working = 80 kg -> max_reps = 7.5; completed_reps = 8 -> RIR = 0 -> factor 1.30
    const evalMax = evaluateSetCalories({
      exercise_id: BENCH_ID,
      type: 'weight_reps',
      met: 5.0,
      i18n_key: 'exercises.bench_press_barbell',
      body_weight_snapshot: 80,
      weight_kg: 80,
      reps: 8,
      duration_sec: null,
      one_rm_reference: makeExternalOneRm(BENCH_ID, 100),
    });
    // 80 * 8 * 0.015 * 1.10 * 1.30 = 13.728 -> 13.7
    expect(evalMax.calculation_model).toBe('one_rm_estimated');
    expect(evalMax.estimated_rir_snapshot).toBe(0);
    expect(evalMax.intensity_factor).toBe(1.3);
    expect(evalMax.calories).toBe(13.7);

    // 1RM = 100 kg, working = 100 kg, reps = 1 -> max_reps = 0 -> RIR = 0 -> factor 1.30
    const evalSingle = evaluateSetCalories({
      exercise_id: BENCH_ID,
      type: 'weight_reps',
      met: 5.0,
      i18n_key: 'exercises.bench_press_barbell',
      body_weight_snapshot: 80,
      weight_kg: 100,
      reps: 1,
      duration_sec: null,
      one_rm_reference: makeExternalOneRm(BENCH_ID, 100),
    });
    expect(evalSingle.calculation_model).toBe('one_rm_estimated');
    expect(evalSingle.estimated_rir_snapshot).toBe(0);
    expect(evalSingle.intensity_factor).toBe(1.3);
    expect(evalSingle.calories).toBe(roundToOneDecimal(80 * 1 * 0.015 * 1.1 * 1.3));
  });

  // 8. RIR estimado entre 1 y 5
  it('8. computes exact heuristic intensity factors for estimated RIR values between 1 and 5', () => {
    // 1RM = 120 kg, working = 100 kg -> max_reps = 30 * (120/100 - 1) = 6.0 exact
    const oneRm = makeExternalOneRm(BENCH_ID, 120);
    const cases = [
      { reps: 5, expectedRir: 1, expectedFactor: 1.2 },
      { reps: 4, expectedRir: 2, expectedFactor: 1.1 },
      { reps: 3, expectedRir: 3, expectedFactor: 1.0 },
      { reps: 2, expectedRir: 4, expectedFactor: 0.9 },
      { reps: 1, expectedRir: 5, expectedFactor: 0.8 },
    ];

    for (const c of cases) {
      const res = evaluateSetCalories({
        exercise_id: BENCH_ID,
        type: 'weight_reps',
        met: 5.0,
        i18n_key: 'exercises.bench_press_barbell',
        body_weight_snapshot: 80,
        weight_kg: 100,
        reps: c.reps,
        duration_sec: null,
        one_rm_reference: oneRm,
      });
      expect(res.calculation_model).toBe('one_rm_estimated');
      expect(res.estimated_rir_snapshot).toBe(c.expectedRir);
      expect(res.intensity_factor).toBe(c.expectedFactor);
      expect(res.calories).toBe(
        roundToOneDecimal(80 * c.reps * 0.015 * 1.1 * c.expectedFactor),
      );
    }
  });

  // 9. RIR superior a 5 (con límite operativo en 10)
  it('9. caps intensity factor at 0.80 for RIR > 5 and clamps estimated RIR to operational range [0, 10]', () => {
    // 1RM = 100 kg, working = 60 kg -> max_reps = 30 * (100/60 - 1) = 20
    // reps = 5 -> raw RIR = 15 -> clamped to 10 -> factor 0.80
    const resHighRir = evaluateSetCalories({
      exercise_id: BENCH_ID,
      type: 'weight_reps',
      met: 5.0,
      i18n_key: 'exercises.bench_press_barbell',
      body_weight_snapshot: 80,
      weight_kg: 60,
      reps: 5,
      duration_sec: null,
      one_rm_reference: makeExternalOneRm(BENCH_ID, 100),
    });
    expect(resHighRir.calculation_model).toBe('one_rm_estimated');
    expect(resHighRir.estimated_rir_snapshot).toBe(10);
    expect(resHighRir.intensity_factor).toBe(0.8);
    expect(resHighRir.calories).toBe(roundToOneDecimal(80 * 5 * 0.015 * 1.1 * 0.8));

    // RIR = 7 (between 5 and 10) -> snapshot = 7, factor = 0.80
    const resRir7 = evaluateSetCalories({
      exercise_id: BENCH_ID,
      type: 'weight_reps',
      met: 5.0,
      i18n_key: 'exercises.bench_press_barbell',
      body_weight_snapshot: 80,
      weight_kg: 60,
      reps: 13,
      duration_sec: null,
      one_rm_reference: makeExternalOneRm(BENCH_ID, 100),
    });
    expect(resRir7.estimated_rir_snapshot).toBe(7);
    expect(resRir7.intensity_factor).toBe(0.8);
  });

  // 10. Interpolación de factores
  it('10. linearly interpolates decimal estimated RIR values across the heuristic table', () => {
    expect(interpolateRirIntensityFactor(-2)).toBe(1.3);
    expect(interpolateRirIntensityFactor(0)).toBe(1.3);
    expect(interpolateRirIntensityFactor(0.5)).toBe(1.25);
    expect(interpolateRirIntensityFactor(1.5)).toBe(1.15);
    expect(interpolateRirIntensityFactor(2.5)).toBe(1.05);
    expect(interpolateRirIntensityFactor(3.25)).toBe(0.975);
    expect(interpolateRirIntensityFactor(4.5)).toBe(0.85);
    expect(interpolateRirIntensityFactor(5)).toBe(0.8);
    expect(interpolateRirIntensityFactor(8.4)).toBe(0.8);
    expect(interpolateRirIntensityFactor(99)).toBe(0.8);
  });

  // 11. Ejercicios isométricos sin modificaciones
  it('11. keeps duration/isometric exercises strictly on the MET duration formula even if 1RM metadata is passed', () => {
    const input = {
      exercise_id: PLANK_ID,
      type: 'duration' as const,
      met: 3.8,
      i18n_key: 'exercises.plank',
      body_weight_snapshot: 75,
      weight_kg: null,
      reps: null,
      duration_sec: 90,
      one_rm_reference: {
        exercise_id: PLANK_ID,
        value: 100,
        exercise_type: 'duration' as const,
        load_basis: 'external_load' as const,
      },
    };

    const res = evaluateSetCalories(input);
    expect(res.calculation_model).toBe('legacy');
    expect(res.one_rm_snapshot).toBeNull();
    expect(res.estimated_rir_snapshot).toBeNull();
    // ((3.8 * 3.5 * 75) / 200) * (90 / 60) = 7.48125 -> 7.5
    expect(res.calories).toBe(7.5);
  });

  // 12 & 13. Independencia respecto al tiempo de descanso y a la duración total de sesión
  it('12 & 13. is completely independent of rest intervals and total session duration under Model B', () => {
    const buildWorkout = (
      elapsedMin: number,
      restGapSec: number,
    ): ActiveWorkoutState => {
      const startMs = Date.parse('2026-12-18T10:00:00.000Z');
      return {
        routineDayId: 'day-1',
        routineDayName: 'Push',
        startedAt: new Date(startMs).toISOString(),
        startedAtMs: startMs,
        restStartedAtMs: startMs + elapsedMin * 60 * 1000,
        bodyWeightSnapshot: 85,
        previousDaySession: {
          session_id: 'prev-1',
          finished_at: '2026-12-15T10:30:00.000Z',
          total_calories: 100,
          duration_sec: 1800,
          completedSetsCount: 6,
          totalReps: 48,
          exerciseCount: 1,
        },
        exercises: [
          {
            routine_exercise_id: 're-bench',
            exercise: {
              id: BENCH_ID,
              name: 'Bench Press (Barbell)',
              i18n_key: 'exercises.bench_press_barbell',
              muscle_group: 'chest',
              type: 'weight_reps',
              met: 5.0,
              sec_per_rep: 4,
              is_custom: false,
              user_id: null,
              created_at: '2026-12-01T00:00:00.000Z',
              updated_at: '2026-12-01T00:00:00.000Z',
              deleted_at: null,
              sync_status: 'synced',
            },
            previousSetsByNumber: {},
            previousStats: null,
            oneRmReference: makeExternalOneRm(BENCH_ID, 120),
            sets: [
              {
                clientKey: 's1',
                set_number: 1,
                weightInput: '95',
                repsInput: '6',
                durationInput: '',
                completed: true,
                completed_at: new Date(startMs + 60 * 1000).toISOString(),
              },
              {
                clientKey: 's2',
                set_number: 2,
                weightInput: '95',
                repsInput: '6',
                durationInput: '',
                completed: true,
                completed_at: new Date(startMs + (60 + restGapSec) * 1000).toISOString(),
              },
            ],
          },
        ],
      };
    };

    const fastSession = computeWorkoutMetrics(buildWorkout(5, 30), 5 * 60);
    const slowSession = computeWorkoutMetrics(buildWorkout(45, 300), 45 * 60);

    expect(fastSession.setsPayload[0].calculation_model).toBe('one_rm_estimated');
    expect(slowSession.setsPayload[0].calculation_model).toBe('one_rm_estimated');
    expect(fastSession.setsPayload.map((s) => s.calories)).toEqual(
      slowSession.setsPayload.map((s) => s.calories),
    );
    expect(fastSession.totalCalories).toBe(slowSession.totalCalories);
    expect(fastSession.exerciseSummaries[0].totalCalories).toBe(
      slowSession.exerciseSummaries[0].totalCalories,
    );
    expect(fastSession.sessionProjection.currentCalories).toBe(
      slowSession.sessionProjection.currentCalories,
    );
    // Elapsed session time only influences remaining time projection, never calories
    expect(slowSession.sessionProjection.estimatedRemainingTimeSec).toBeGreaterThan(
      fastSession.sessionProjection.estimatedRemainingTimeSec,
    );
  });

  // 15. Compatibilidad de unidades, variantes y rango razonable
  it('15. enforces unit compatibility, exercise variant/machine compatibility, and plausible load ratios', () => {
    const baseInput = {
      exercise_id: 'ex-machine-1',
      type: 'weight_reps' as const,
      met: 5.0,
      calorie_family: 'medium_compound' as const,
      body_weight_snapshot: 80,
      weight_kg: 80,
      reps: 8,
      duration_sec: null,
    };

    // Unit mismatch (kg vs lb / stack) -> fallback
    const unitMismatch = evaluateSetCalories({
      ...baseInput,
      load_unit: 'kg',
      one_rm_reference: makeExternalOneRm('ex-machine-1', 100, { unit: 'lb' }),
    });
    expect(unitMismatch.calculation_model).toBe('legacy');
    expect(unitMismatch.calories).toBe(calculateLegacySetCalories(baseInput));

    const stackMismatch = evaluateSetCalories({
      ...baseInput,
      load_unit: 'stack',
      one_rm_reference: makeExternalOneRm('ex-machine-1', 100, { unit: 'kg' }),
    });
    expect(stackMismatch.calculation_model).toBe('legacy');

    // Variant / machine mismatch -> fallback
    const variantMismatch = evaluateSetCalories({
      ...baseInput,
      variant_key: 'machine_pulley_a',
      one_rm_reference: makeExternalOneRm('ex-machine-1', 100, {
        variant_key: 'machine_pulley_b',
      }),
    });
    expect(variantMismatch.calculation_model).toBe('legacy');

    // Matching unit + variant -> Model B activates
    const compatibleMachine = evaluateSetCalories({
      ...baseInput,
      load_unit: 'kg',
      variant_key: 'machine_pulley_a',
      one_rm_reference: makeExternalOneRm('ex-machine-1', 100, {
        unit: 'kg',
        variant_key: 'machine_pulley_a',
      }),
    });
    expect(compatibleMachine.calculation_model).toBe('one_rm_estimated');
    expect(compatibleMachine.one_rm_snapshot).toBe(100);

    // Implausible load ratio (> 1.5x 1RM or < 0.15x 1RM) -> safe fallback to legacy
    const absurdHeavy = evaluateSetCalories({
      ...baseInput,
      weight_kg: 250,
      one_rm_reference: makeExternalOneRm('ex-machine-1', 100),
    });
    expect(absurdHeavy.calculation_model).toBe('legacy');
    expect(Number.isFinite(absurdHeavy.calories)).toBe(true);

    const absurdLight = evaluateSetCalories({
      ...baseInput,
      weight_kg: 5,
      one_rm_reference: makeExternalOneRm('ex-machine-1', 100),
    });
    expect(absurdLight.calculation_model).toBe('legacy');
    expect(Number.isFinite(absurdLight.calories)).toBe(true);
  });
});

describe('Hybrid calorie integration with existing 1RM repository & immutable historical sessions', () => {
  let testDb: WinpronexDatabase;

  beforeEach(async () => {
    testDb = new WinpronexDatabase(`WinpronexHybridCalTest_${crypto.randomUUID()}`);
    await exercisesRepository.ensureSeeded(testDb);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  // 14. Actualización del 1RM sin alterar sesiones históricas + transición automática
  it('14. transitions automatically from legacy to one_rm_estimated once 1RM exists and never mutates historical sessions when 1RM increases', async () => {
    const routine = await routinesRepository.ensureDefaultRoutine('Rutina Híbrida', testDb);
    const day = await routinesRepository.createDay(routine.id, 'Día Empuje', testDb);
    const allExercises = await exercisesRepository.getAllActive(testDb);
    const bench = allExercises.find((e) => e.i18n_key === 'exercises.bench_press_barbell')!;
    const pullUp = allExercises.find((e) => e.i18n_key === 'exercises.pull_up')!;

    // Before any workout: no valid 1RM exists
    const initialOneRms = await sessionsRepository.getValidOneRmByExercise(
      [bench.id, pullUp.id],
      testDb,
    );
    expect(initialOneRms[bench.id]).toBeNull();
    expect(initialOneRms[pullUp.id]).toBeNull();

    // Session 1 (no prior 1RM): must use legacy Model A for Bench Press (80 kg x 10 -> 1RM = 106.7, BW = 75 -> 20.5 kcal)
    const session1 = await sessionsRepository.saveCompletedSession(
      {
        routine_day_id: day.id,
        started_at: '2026-12-01T10:00:00.000Z',
        finished_at: '2026-12-01T10:30:00.000Z',
        duration_sec: 1800,
        body_weight_snapshot: 75,
        sets: [
          {
            exercise_id: bench.id,
            set_number: 1,
            weight_kg: 80,
            reps: 10,
            duration_sec: null,
            completed: true,
            completed_at: '2026-12-01T10:05:00.000Z',
          },
          {
            exercise_id: pullUp.id,
            set_number: 1,
            weight_kg: null,
            reps: 8,
            duration_sec: null,
            completed: true,
            completed_at: '2026-12-01T10:10:00.000Z',
          },
        ],
      },
      testDb,
    );

    expect(session1.sets[0].calculation_model).toBe('legacy');
    expect(session1.sets[0].one_rm_snapshot).toBeNull();
    expect(session1.sets[0].calories).toBe(20.5);
    expect(session1.sets[1].calculation_model).toBe('legacy');
    const session1OriginalBenchKcal = session1.sets[0].calories;
    const session1OriginalTotalKcal = session1.session.total_calories;

    // Now existing 1RM system exposes Bench Press 1RM = 106.7 (external_load) and Pull-Up (bodyweight_plus_external)
    const afterS1OneRms = await sessionsRepository.getValidOneRmByExercise(
      [bench.id, pullUp.id],
      testDb,
    );
    expect(afterS1OneRms[bench.id]?.value).toBe(106.7);
    expect(afterS1OneRms[bench.id]?.load_basis).toBe('external_load');
    expect(afterS1OneRms[pullUp.id]?.load_basis).toBe('bodyweight_plus_external');

    // Session 2: Bench Press automatically uses Model B with 1RM = 106.7 and sets a NEW higher 1RM (100 x 6 = 120 kg);
    // Pull-Up (bodyweight) automatically stays on legacy fallback
    const session2 = await sessionsRepository.saveCompletedSession(
      {
        routine_day_id: day.id,
        started_at: '2026-12-05T10:00:00.000Z',
        finished_at: '2026-12-05T10:30:00.000Z',
        duration_sec: 1800,
        body_weight_snapshot: 75,
        sets: [
          {
            exercise_id: bench.id,
            set_number: 1,
            weight_kg: 100,
            reps: 6,
            duration_sec: null,
            completed: true,
            completed_at: '2026-12-05T10:05:00.000Z',
          },
          {
            exercise_id: pullUp.id,
            set_number: 1,
            weight_kg: null,
            reps: 8,
            duration_sec: null,
            completed: true,
            completed_at: '2026-12-05T10:10:00.000Z',
          },
        ],
      },
      testDb,
    );

    expect(session2.sets[0].calculation_model).toBe('one_rm_estimated');
    expect(session2.sets[0].one_rm_snapshot).toBe(106.7);
    expect(session2.sets[0].estimated_1rm).toBe(120);
    expect(session2.sets[0].calculation_version).toBe(CALORIE_CALCULATION_VERSION);
    expect(session2.sets[1].calculation_model).toBe('legacy');

    const session2OriginalBenchKcal = session2.sets[0].calories;

    // Verify 1RM updated to 120 kg
    const afterS2OneRms = await sessionsRepository.getValidOneRmByExercise([bench.id], testDb);
    expect(afterS2OneRms[bench.id]?.value).toBe(120);

    // Session 3 uses the new 120 kg 1RM
    const session3 = await sessionsRepository.saveCompletedSession(
      {
        routine_day_id: day.id,
        started_at: '2026-12-10T10:00:00.000Z',
        finished_at: '2026-12-10T10:30:00.000Z',
        duration_sec: 1800,
        body_weight_snapshot: 75,
        sets: [
          {
            exercise_id: bench.id,
            set_number: 1,
            weight_kg: 100,
            reps: 6,
            duration_sec: null,
            completed: true,
            completed_at: '2026-12-10T10:05:00.000Z',
          },
        ],
      },
      testDb,
    );

    expect(session3.sets[0].calculation_model).toBe('one_rm_estimated');
    expect(session3.sets[0].one_rm_snapshot).toBe(120);

    // Historical Session 1 and Session 2 calories and metadata MUST remain untouched in DB and history queries
    const reloadedS1 = await testDb.workout_sessions.get(session1.session.id);
    const reloadedS1Set = await testDb.workout_sets.get(session1.sets[0].id);
    const reloadedS2Set = await testDb.workout_sets.get(session2.sets[0].id);

    expect(reloadedS1?.total_calories).toBe(session1OriginalTotalKcal);
    expect(reloadedS1Set?.calories).toBe(session1OriginalBenchKcal);
    expect(reloadedS1Set?.calculation_model).toBe('legacy');
    expect(reloadedS1Set?.one_rm_snapshot).toBeNull();

    expect(reloadedS2Set?.calories).toBe(session2OriginalBenchKcal);
    expect(reloadedS2Set?.one_rm_snapshot).toBe(106.7);

    const history = await sessionsRepository.getSessionHistoryDetails(testDb);
    const histS1 = history.find((h) => h.session.id === session1.session.id)!;
    const histS2 = history.find((h) => h.session.id === session2.session.id)!;
    expect(histS1.session.total_calories).toBe(session1OriginalTotalKcal);
    expect(histS1.exercises[0].totalCalories).toBe(session1OriginalBenchKcal);
    expect(histS2.exercises[0].totalCalories).toBe(session2OriginalBenchKcal);
  });
});
