export interface SyncUser {
  uid: string;
  email: string | null;
  displayName: string | null;
}

export interface SyncResult {
  pushedCount: number;
  pulledCount: number;
  syncedAt: string;
}

/**
 * Decoupled cloud sync contract for Phase 4 (Firebase / Supabase).
 * UI and domain layers remain 100% local-first via Dexie.js.
 */
export interface CloudSyncAdapter {
  signInWithGoogle(): Promise<SyncUser>;
  signOut(): Promise<void>;
  pushChanges(): Promise<SyncResult>;
  pullChanges(): Promise<SyncResult>;
}
