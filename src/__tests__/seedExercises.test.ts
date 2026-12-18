import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WinpronexDatabase } from '../db/database';
import { PRELOADED_EXERCISES, seedExercises } from '../db/seedExercises';
import en from '../i18n/en.json';
import es from '../i18n/es.json';

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function flattenKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([key, value]) => {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return flattenKeys(value as Record<string, unknown>, fullKey);
    }
    return [fullKey];
  });
}

describe('seedExercises & i18n catalog integrity', () => {
  let testDb: WinpronexDatabase;

  beforeEach(() => {
    testDb = new WinpronexDatabase(`WinpronexSeedTest_${crypto.randomUUID()}`);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('seeds ~30 exercises covering weight_reps, bodyweight, and duration without duplicates', async () => {
    const insertedFirst = await seedExercises(testDb);
    expect(insertedFirst).toBe(PRELOADED_EXERCISES.length);
    expect(insertedFirst).toBeGreaterThanOrEqual(30);

    // Sequential idempotency
    const insertedSecond = await seedExercises(testDb);
    expect(insertedSecond).toBe(0);

    // Concurrent idempotency
    const concurrentResults = await Promise.all([
      seedExercises(testDb),
      seedExercises(testDb),
      seedExercises(testDb),
    ]);
    expect(concurrentResults).toEqual([0, 0, 0]);

    const all = await testDb.exercises.toArray();
    expect(all).toHaveLength(PRELOADED_EXERCISES.length);

    const types = new Set(all.map((e) => e.type));
    expect(types.has('weight_reps')).toBe(true);
    expect(types.has('bodyweight')).toBe(true);
    expect(types.has('duration')).toBe(true);
    expect(all.some((e) => e.i18n_key === 'exercises.plank')).toBe(true);

    for (const exercise of all) {
      expect(exercise.id).toMatch(UUID_V4_REGEX);
      expect(exercise.user_id).toBeNull();
      expect(exercise.deleted_at).toBeNull();
      expect(exercise.sync_status).toBe('pending');
      expect(exercise.is_custom).toBe(false);
      expect(exercise.met).toBeGreaterThan(0);
      expect(exercise.sec_per_rep).toBeGreaterThan(0);
    }
  });

  it('maintains 100% key parity between es.json and en.json including all seeded exercises', () => {
    const esKeys = flattenKeys(es).sort();
    const enKeys = flattenKeys(en).sort();
    expect(esKeys).toEqual(enKeys);

    const esKeySet = new Set(esKeys);
    for (const def of PRELOADED_EXERCISES) {
      expect(esKeySet.has(def.i18n_key)).toBe(true);
      expect(esKeySet.has(`muscleGroups.${def.muscle_group}`)).toBe(true);
    }
  });
});
