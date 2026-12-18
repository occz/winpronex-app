import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WinpronexDatabase } from '../db/database';
import {
  bodyMetricsRepository,
  exercisesRepository,
  routinesRepository,
  sessionsRepository,
  syncRepository,
} from '../db/repositories';
import {
  SYNC_TABLES,
  type CloudSyncAdapter,
  type SyncBatchPayload,
  type SyncPullResult,
  type SyncPushResult,
  type SyncRecord,
  type SyncTableName,
  type SyncUser,
} from '../sync/CloudSyncAdapter';
import { createFirebaseAdapter } from '../sync/firebaseAdapter';
import { SyncService, type KeyValueStorage } from '../sync/syncService';

function createMemoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

class MockCloudAdapter implements CloudSyncAdapter {
  configured = true;
  currentUser: SyncUser | null = null;
  remoteStore: Record<SyncTableName, Map<string, SyncRecord>> = {
    exercises: new Map(),
    routines: new Map(),
    routine_days: new Map(),
    routine_exercises: new Map(),
    workout_sessions: new Map(),
    workout_sets: new Map(),
    body_metrics: new Map(),
  };
  failNextPush = false;
  lastPullSinceIso: string | null | undefined = undefined;
  private listeners = new Set<(user: SyncUser | null) => void>();

  isConfigured(): boolean {
    return this.configured;
  }

  getCurrentUser(): SyncUser | null {
    return this.currentUser;
  }

  onAuthStateChanged(callback: (user: SyncUser | null) => void): () => void {
    this.listeners.add(callback);
    callback(this.currentUser);
    return () => {
      this.listeners.delete(callback);
    };
  }

  async signInWithGoogle(): Promise<SyncUser> {
    this.currentUser = {
      uid: 'uid-test-123',
      email: 'athlete@winpronex.test',
      displayName: 'Test Athlete',
    };
    this.listeners.forEach((cb) => cb(this.currentUser));
    return this.currentUser;
  }

  async signOut(): Promise<void> {
    this.currentUser = null;
    this.listeners.forEach((cb) => cb(null));
  }

  async pushChanges(userId: string, batch: SyncBatchPayload): Promise<SyncPushResult> {
    if (this.failNextPush) {
      throw new Error('Simulated network error');
    }

    const pushedIdsByTable: Partial<Record<SyncTableName, string[]>> = {};
    let pushedCount = 0;

    for (const table of SYNC_TABLES) {
      const records = batch[table];
      if (!records) continue;
      pushedIdsByTable[table] = [];
      for (const record of records) {
        this.remoteStore[table].set(record.id, {
          ...record,
          user_id: userId,
          sync_status: 'synced',
        });
        pushedIdsByTable[table]!.push(record.id);
        pushedCount += 1;
      }
    }

    return {
      pushedCount,
      pushedIdsByTable,
      syncedAt: new Date().toISOString(),
    };
  }

  async pullChanges(userId: string, sinceIso: string | null): Promise<SyncPullResult> {
    this.lastPullSinceIso = sinceIso;
    const recordsByTable: SyncBatchPayload = {};
    let pulledCount = 0;

    for (const table of SYNC_TABLES) {
      const list: SyncRecord[] = [];
      for (const record of this.remoteStore[table].values()) {
        if (record.user_id !== userId) continue;
        if (sinceIso && record.updated_at <= sinceIso) continue;
        list.push({ ...record });
      }
      if (list.length > 0) {
        recordsByTable[table] = list;
        pulledCount += list.length;
      }
    }

    return {
      pulledCount,
      recordsByTable,
      syncedAt: new Date().toISOString(),
    };
  }
}

describe('Phase 4 CloudSyncAdapter, SyncRepository, and SyncService', () => {
  let testDb: WinpronexDatabase;
  let mockAdapter: MockCloudAdapter;
  let storage: KeyValueStorage;
  let service: SyncService;

  beforeEach(async () => {
    testDb = new WinpronexDatabase(`WinpronexSyncTest_${crypto.randomUUID()}`);
    await exercisesRepository.ensureSeeded(testDb);
    mockAdapter = new MockCloudAdapter();
    storage = createMemoryStorage();
    service = new SyncService(mockAdapter, testDb, storage);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('operates 100% offline when Firebase environment variables are not configured', async () => {
    const realAdapter = createFirebaseAdapter();
    expect(realAdapter.isConfigured()).toBe(false);
    expect(realAdapter.getCurrentUser()).toBeNull();

    const unconfiguredService = new SyncService(realAdapter, testDb, storage);
    expect(unconfiguredService.isConfigured()).toBe(false);

    // Local Dexie operations remain fully functional
    const metric = await bodyMetricsRepository.addBodyMetric(
      {
        recorded_at: '2026-12-18',
        weight_kg: 80,
        height_cm: 178,
        waist_high_cm: 81,
        waist_mid_cm: 85,
        hip_cm: 98,
      },
      testDb,
    );
    expect(metric.user_id).toBeNull();
    expect(metric.sync_status).toBe('pending');
  });

  it('adopts offline user records on sign-in without altering or pushing preloaded seed exercises', async () => {
    const customEx = await exercisesRepository.createCustom(
      { name: 'Remo Pendlay', muscle_group: 'back', type: 'weight_reps' },
      testDb,
    );
    const routine = await routinesRepository.ensureDefaultRoutine('Mi Rutina', testDb);
    const day = await routinesRepository.createDay(routine.id, 'Día A', testDb);
    await routinesRepository.addExerciseToDay(day.id, customEx.id, 3, testDb);
    await sessionsRepository.saveCompletedSession(
      {
        routine_day_id: day.id,
        started_at: '2026-12-18T10:00:00.000Z',
        finished_at: '2026-12-18T10:30:00.000Z',
        duration_sec: 1800,
        sets: [
          {
            exercise_id: customEx.id,
            set_number: 1,
            weight_kg: 70,
            reps: 8,
            duration_sec: null,
            completed: true,
            completed_at: '2026-12-18T10:05:00.000Z',
          },
        ],
      },
      testDb,
    );
    const metric = await bodyMetricsRepository.addBodyMetric(
      {
        recorded_at: '2026-12-18',
        weight_kg: 80,
        height_cm: 178,
        waist_high_cm: 81,
        waist_mid_cm: 85,
        hip_cm: 98,
      },
      testDb,
    );

    const { user, summary } = await service.signInWithGoogle();
    expect(user.uid).toBe('uid-test-123');
    expect(summary?.pushedCount).toBe(7); // 1 custom ex + 1 routine + 1 day + 1 routine_ex + 1 session + 1 set + 1 metric

    // Custom exercise adopted & pushed; seed exercises untouched
    const storedCustom = await testDb.exercises.get(customEx.id);
    expect(storedCustom?.user_id).toBe('uid-test-123');
    expect(storedCustom?.sync_status).toBe('synced');

    const seedExercises = (await testDb.exercises.toArray()).filter((e) => !e.is_custom);
    expect(seedExercises.length).toBeGreaterThanOrEqual(30);
    for (const seed of seedExercises) {
      expect(seed.user_id).toBeNull();
    }
    expect(mockAdapter.remoteStore.exercises.size).toBe(1);
    expect(mockAdapter.remoteStore.exercises.has(customEx.id)).toBe(true);

    // Body metric adopted & synced
    const storedMetric = await testDb.body_metrics.get(metric.id);
    expect(storedMetric?.user_id).toBe('uid-test-123');
    expect(storedMetric?.sync_status).toBe('synced');
    expect(await syncRepository.countPendingRecords('uid-test-123', testDb)).toBe(0);
    expect(service.getLastSyncedAt('uid-test-123')).not.toBeNull();
  });

  it('resolves pull conflicts by latest updated_at and propagates soft deletes across devices', async () => {
    await service.signInWithGoogle();

    // Create two local body metrics and sync them
    const m1 = await bodyMetricsRepository.addBodyMetric(
      {
        recorded_at: '2026-12-10',
        weight_kg: 80,
        height_cm: 178,
        waist_high_cm: 82,
        waist_mid_cm: 86,
        hip_cm: 98,
      },
      testDb,
    );
    const m2 = await bodyMetricsRepository.addBodyMetric(
      {
        recorded_at: '2026-12-15',
        weight_kg: 81,
        height_cm: 178,
        waist_high_cm: 81,
        waist_mid_cm: 85,
        hip_cm: 98,
      },
      testDb,
    );
    await service.syncNow();

    // Force m1 locally to have a newer timestamp than remote
    const localNewerIso = '2026-12-20T12:00:00.000Z';
    await testDb.body_metrics.update(m1.id, {
      weight_kg: 83,
      updated_at: localNewerIso,
      sync_status: 'synced',
    });

    // Simulate another device pushing:
    // 1. Stale update for m1 (older updated_at) -> local 83 must win
    mockAdapter.remoteStore.body_metrics.set(m1.id, {
      ...(await testDb.body_metrics.get(m1.id))!,
      weight_kg: 79,
      updated_at: '2026-12-19T12:00:00.000Z',
    });

    // 2. Newer soft-delete for m2 -> remote delete must propagate locally
    mockAdapter.remoteStore.body_metrics.set(m2.id, {
      ...(await testDb.body_metrics.get(m2.id))!,
      deleted_at: '2026-12-21T08:00:00.000Z',
      updated_at: '2026-12-21T08:00:00.000Z',
    });

    // 3. Brand new record created on another device
    const remoteNewId = crypto.randomUUID();
    mockAdapter.remoteStore.body_metrics.set(remoteNewId, {
      id: remoteNewId,
      user_id: 'uid-test-123',
      created_at: '2026-12-21T09:00:00.000Z',
      updated_at: '2026-12-21T09:00:00.000Z',
      deleted_at: null,
      sync_status: 'synced',
      recorded_at: '2026-12-21',
      weight_kg: 82.5,
      height_cm: 178,
      waist_high_cm: 80,
      waist_mid_cm: 84,
      hip_cm: 98,
    });

    const summary = await service.syncNow();
    expect(mockAdapter.lastPullSinceIso).not.toBeNull();
    expect(summary.appliedCount).toBe(2); // m2 soft-delete + remoteNewId

    const m1After = await testDb.body_metrics.get(m1.id);
    expect(m1After?.weight_kg).toBe(83); // Local newer won!

    const m2After = await testDb.body_metrics.get(m2.id);
    expect(m2After?.deleted_at).toBe('2026-12-21T08:00:00.000Z'); // Soft-delete propagated!

    const activeHistory = await bodyMetricsRepository.getBodyMetricsHistory(testDb);
    expect(activeHistory.map((m) => m.id)).toEqual([m1.id, remoteNewId]);
  });

  it('keeps sync_status pending and preserves Dexie integrity when push fails due to network error', async () => {
    await service.signInWithGoogle();

    const metric = await bodyMetricsRepository.addBodyMetric(
      {
        recorded_at: '2026-12-18',
        weight_kg: 84,
        height_cm: 180,
        waist_high_cm: 80,
        waist_mid_cm: 84,
        hip_cm: 98,
      },
      testDb,
    );

    mockAdapter.failNextPush = true;
    await expect(service.syncNow()).rejects.toThrow('Simulated network error');

    const stored = await testDb.body_metrics.get(metric.id);
    expect(stored?.weight_kg).toBe(84);
    expect(stored?.user_id).toBe('uid-test-123');
    expect(stored?.sync_status).toBe('pending');
    expect(await service.getPendingCount('uid-test-123')).toBe(1);

    // Retry succeeds cleanly once network recovers
    mockAdapter.failNextPush = false;
    const retrySummary = await service.syncNow();
    expect(retrySummary.pushedCount).toBe(1);
    expect((await testDb.body_metrics.get(metric.id))?.sync_status).toBe('synced');
  });
});
