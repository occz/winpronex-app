import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged as firebaseOnAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut as firebaseSignOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  getFirestore,
  query,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import {
  SYNC_ERROR_CODES,
  SYNC_TABLES,
  type CloudSyncAdapter,
  type SyncBatchPayload,
  type SyncPullResult,
  type SyncPushResult,
  type SyncRecord,
  type SyncTableName,
  type SyncUser,
} from './CloudSyncAdapter';

const FIRESTORE_BATCH_LIMIT = 400;

export interface FirebaseEnvConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

function readFirebaseEnvConfig(override?: Partial<FirebaseEnvConfig>): FirebaseEnvConfig | null {
  const apiKey = (override?.apiKey ?? import.meta.env.VITE_FIREBASE_API_KEY ?? '').trim();
  const authDomain = (override?.authDomain ?? import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '').trim();
  const projectId = (override?.projectId ?? import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '').trim();
  const storageBucket = (
    override?.storageBucket ??
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ??
    ''
  ).trim();
  const messagingSenderId = (
    override?.messagingSenderId ??
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ??
    ''
  ).trim();
  const appId = (override?.appId ?? import.meta.env.VITE_FIREBASE_APP_ID ?? '').trim();

  if (!apiKey || !authDomain || !projectId || !storageBucket || !messagingSenderId || !appId) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
  };
}

function mapFirebaseUser(user: User | null): SyncUser | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
  };
}

export function createFirebaseAdapter(
  envOverride?: Partial<FirebaseEnvConfig>,
): CloudSyncAdapter {
  const config = readFirebaseEnvConfig(envOverride);
  let app: FirebaseApp | null = null;
  let auth: Auth | null = null;
  let firestore: Firestore | null = null;

  function ensureInitialized(): { auth: Auth; firestore: Firestore } {
    if (!config) {
      throw new Error(SYNC_ERROR_CODES.NOT_CONFIGURED);
    }
    if (!app) {
      app = getApps().length > 0 ? getApps()[0] : initializeApp(config);
      auth = getAuth(app);
      firestore = getFirestore(app);
    }
    return { auth: auth!, firestore: firestore! };
  }

  return {
    isConfigured(): boolean {
      return config !== null;
    },

    getCurrentUser(): SyncUser | null {
      if (!config) return null;
      const { auth: currentAuth } = ensureInitialized();
      return mapFirebaseUser(currentAuth.currentUser);
    },

    onAuthStateChanged(callback: (user: SyncUser | null) => void): () => void {
      if (!config) {
        callback(null);
        return () => {};
      }
      const { auth: currentAuth } = ensureInitialized();
      return firebaseOnAuthStateChanged(currentAuth, (user) => {
        callback(mapFirebaseUser(user));
      });
    },

    async signInWithGoogle(): Promise<SyncUser> {
      const { auth: currentAuth } = ensureInitialized();

      if (Capacitor.isNativePlatform()) {
        let idToken: string | undefined;
        try {
          const nativeResult = await FirebaseAuthentication.signInWithGoogle();
          idToken = nativeResult.credential?.idToken;
        } catch {
          throw new Error(SYNC_ERROR_CODES.NATIVE_AUTH_NOT_CONFIGURED);
        }

        if (!idToken) {
          throw new Error(SYNC_ERROR_CODES.NATIVE_AUTH_NOT_CONFIGURED);
        }

        const credential = GoogleAuthProvider.credential(idToken);
        const userCredential = await signInWithCredential(currentAuth, credential);
        const mapped = mapFirebaseUser(userCredential.user);
        if (!mapped) {
          throw new Error('Failed to resolve authenticated user');
        }
        return mapped;
      }

      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const credential = await signInWithPopup(currentAuth, provider);
      const mapped = mapFirebaseUser(credential.user);
      if (!mapped) {
        throw new Error('Failed to resolve authenticated user');
      }
      return mapped;
    },

    async signOut(): Promise<void> {
      if (!config) return;
      const { auth: currentAuth } = ensureInitialized();
      if (Capacitor.isNativePlatform()) {
        await FirebaseAuthentication.signOut().catch(() => {});
      }
      await firebaseSignOut(currentAuth);
    },

    async pushChanges(userId: string, batchPayload: SyncBatchPayload): Promise<SyncPushResult> {
      const { firestore: db } = ensureInitialized();
      const pushedIdsByTable: Partial<Record<SyncTableName, string[]>> = {};
      let pushedCount = 0;

      const operations: Array<{ table: SyncTableName; record: SyncRecord }> = [];
      for (const table of SYNC_TABLES) {
        const records = batchPayload[table];
        if (!records || records.length === 0) continue;

        for (const record of records) {
          // Defensively exclude preloaded seed catalog exercises
          if (table === 'exercises' && record.is_custom !== true) {
            continue;
          }
          operations.push({ table, record });
        }
      }

      for (let i = 0; i < operations.length; i += FIRESTORE_BATCH_LIMIT) {
        const chunk = operations.slice(i, i + FIRESTORE_BATCH_LIMIT);
        const batch = writeBatch(db);

        for (const { table, record } of chunk) {
          const docRef = doc(db, table, record.id);
          batch.set(docRef, {
            ...record,
            user_id: userId,
            sync_status: 'synced',
          });
        }

        await batch.commit();

        for (const { table, record } of chunk) {
          if (!pushedIdsByTable[table]) {
            pushedIdsByTable[table] = [];
          }
          pushedIdsByTable[table]!.push(record.id);
          pushedCount += 1;
        }
      }

      return {
        pushedCount,
        pushedIdsByTable,
        syncedAt: new Date().toISOString(),
      };
    },

    async pullChanges(userId: string, sinceIso: string | null): Promise<SyncPullResult> {
      const { firestore: db } = ensureInitialized();
      const recordsByTable: SyncBatchPayload = {};
      let pulledCount = 0;

      for (const table of SYNC_TABLES) {
        const colRef = collection(db, table);
        const q = query(colRef, where('user_id', '==', userId));
        const snapshot = await getDocs(q);

        const items: SyncRecord[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as SyncRecord;
          if (!data || typeof data.id !== 'string') return;
          if (table === 'exercises' && data.is_custom !== true) return;
          if (sinceIso && typeof data.updated_at === 'string' && data.updated_at <= sinceIso) {
            return;
          }
          items.push(data);
        });

        if (items.length > 0) {
          recordsByTable[table] = items;
          pulledCount += items.length;
        }
      }

      return {
        pulledCount,
        recordsByTable,
        syncedAt: new Date().toISOString(),
      };
    },
  };
}
