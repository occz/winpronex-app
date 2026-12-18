import type { BaseEntity } from '../domain/types';

export type SyncTableName =
  | 'exercises'
  | 'routines'
  | 'routine_days'
  | 'routine_exercises'
  | 'workout_sessions'
  | 'workout_sets'
  | 'body_metrics';

export const SYNC_TABLES: readonly SyncTableName[] = [
  'exercises',
  'routines',
  'routine_days',
  'routine_exercises',
  'workout_sessions',
  'workout_sets',
  'body_metrics',
];

export const SYNC_ERROR_CODES = {
  NOT_CONFIGURED: 'SYNC_NOT_CONFIGURED',
  NOT_AUTHENTICATED: 'SYNC_NOT_AUTHENTICATED',
  OFFLINE: 'SYNC_OFFLINE',
  NATIVE_AUTH_NOT_CONFIGURED: 'SYNC_NATIVE_AUTH_NOT_CONFIGURED',
} as const;

export interface SyncUser {
  uid: string;
  email: string | null;
  displayName: string | null;
}

export type SyncRecord = BaseEntity & Record<string, unknown>;

export type SyncBatchPayload = Partial<Record<SyncTableName, SyncRecord[]>>;

export interface SyncPushResult {
  pushedCount: number;
  pushedIdsByTable: Partial<Record<SyncTableName, string[]>>;
  syncedAt: string;
}

export interface SyncPullResult {
  pulledCount: number;
  recordsByTable: SyncBatchPayload;
  syncedAt: string;
}

export interface SyncCycleSummary {
  adoptedCount: number;
  pushedCount: number;
  pulledCount: number;
  appliedCount: number;
  syncedAt: string;
}

/**
 * Decoupled cloud sync contract (Firebase -> Supabase replaceable).
 * UI, hooks, and domain layers remain 100% local-first via Dexie.js.
 */
export interface CloudSyncAdapter {
  isConfigured(): boolean;
  getCurrentUser(): SyncUser | null;
  onAuthStateChanged(callback: (user: SyncUser | null) => void): () => void;
  signInWithGoogle(): Promise<SyncUser>;
  signOut(): Promise<void>;
  pushChanges(userId: string, batch: SyncBatchPayload): Promise<SyncPushResult>;
  pullChanges(userId: string, sinceIso: string | null): Promise<SyncPullResult>;
}
