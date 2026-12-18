import type { WinpronexDatabase } from '../db/database';
import { syncRepository } from '../db/repositories/syncRepository';
import {
  SYNC_ERROR_CODES,
  type CloudSyncAdapter,
  type SyncCycleSummary,
  type SyncUser,
} from './CloudSyncAdapter';
import { createFirebaseAdapter } from './firebaseAdapter';

export const LAST_SYNCED_STORAGE_KEY_PREFIX = 'winpronex_last_synced_at';
export { SYNC_ERROR_CODES };

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): KeyValueStorage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export class SyncService {
  private readonly adapter: CloudSyncAdapter;
  private readonly database?: WinpronexDatabase;
  private readonly storage: KeyValueStorage | null;

  constructor(
    adapter: CloudSyncAdapter,
    database?: WinpronexDatabase,
    storage: KeyValueStorage | null = getDefaultStorage(),
  ) {
    this.adapter = adapter;
    this.database = database;
    this.storage = storage;
  }

  private storageKey(userId: string): string {
    return `${LAST_SYNCED_STORAGE_KEY_PREFIX}:${userId}`;
  }

  isConfigured(): boolean {
    return this.adapter.isConfigured();
  }

  getCurrentUser(): SyncUser | null {
    return this.adapter.getCurrentUser();
  }

  onAuthStateChanged(callback: (user: SyncUser | null) => void): () => void {
    return this.adapter.onAuthStateChanged(callback);
  }

  getLastSyncedAt(userId: string | null = this.getCurrentUser()?.uid ?? null): string | null {
    if (!userId || !this.storage) return null;
    try {
      return this.storage.getItem(this.storageKey(userId));
    } catch {
      return null;
    }
  }

  private setLastSyncedAt(userId: string, iso: string): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(this.storageKey(userId), iso);
    } catch {
      // Ignore storage quota / private mode failures
    }
  }

  async getPendingCount(userId: string | null = this.getCurrentUser()?.uid ?? null): Promise<number> {
    return syncRepository.countPendingRecords(userId, this.database);
  }

  async signInWithGoogle(): Promise<{ user: SyncUser; summary: SyncCycleSummary | null }> {
    if (!this.adapter.isConfigured()) {
      throw new Error(SYNC_ERROR_CODES.NOT_CONFIGURED);
    }
    const user = await this.adapter.signInWithGoogle();
    await syncRepository.adoptOfflineRecords(user.uid, this.database);

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { user, summary: null };
    }

    const summary = await this.syncNow(user);
    return { user, summary };
  }

  async signOut(): Promise<void> {
    await this.adapter.signOut();
  }

  async syncNow(explicitUser?: SyncUser | null): Promise<SyncCycleSummary> {
    if (!this.adapter.isConfigured()) {
      throw new Error(SYNC_ERROR_CODES.NOT_CONFIGURED);
    }

    const user = explicitUser ?? this.adapter.getCurrentUser();
    if (!user) {
      throw new Error(SYNC_ERROR_CODES.NOT_AUTHENTICATED);
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error(SYNC_ERROR_CODES.OFFLINE);
    }

    // 1. Adopt any offline-created records (`user_id === null`) before pushing
    const adoptedCount = await syncRepository.adoptOfflineRecords(user.uid, this.database);

    // 2. Push pending records (only mark synced AFTER remote adapter confirms)
    const pendingBatch = await syncRepository.getPendingRecords(user.uid, this.database);
    let pushedCount = 0;

    if (Object.keys(pendingBatch).length > 0) {
      const pushResult = await this.adapter.pushChanges(user.uid, pendingBatch);
      await syncRepository.markRecordsSynced(pushResult.pushedIdsByTable, this.database);
      pushedCount = pushResult.pushedCount;
    }

    // 3. Pull incremental remote changes and resolve conflicts via last-write-wins
    const lastSyncedAt = this.getLastSyncedAt(user.uid);
    const pullResult = await this.adapter.pullChanges(user.uid, lastSyncedAt);
    const { appliedCount } = await syncRepository.applyPulledRecords(
      pullResult.recordsByTable,
      this.database,
    );

    const syncedAt = pullResult.syncedAt || new Date().toISOString();
    this.setLastSyncedAt(user.uid, syncedAt);

    return {
      adoptedCount,
      pushedCount,
      pulledCount: pullResult.pulledCount,
      appliedCount,
      syncedAt,
    };
  }
}

export const syncService = new SyncService(createFirebaseAdapter());
