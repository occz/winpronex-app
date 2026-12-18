import { useCallback, useEffect, useRef, useState } from 'react';
import { SYNC_ERROR_CODES, type SyncUser } from '../sync/CloudSyncAdapter';
import { syncService, type SyncService } from '../sync/syncService';

export type CloudSyncStatus = 'offline' | 'syncing' | 'pending' | 'synced';

function mapSyncErrorToI18nKey(error: unknown): string {
  if (error instanceof Error) {
    if (error.message === SYNC_ERROR_CODES.OFFLINE) {
      return 'sync.errorOffline';
    }
    if (error.message === SYNC_ERROR_CODES.NATIVE_AUTH_NOT_CONFIGURED) {
      return 'sync.errorNativeAuth';
    }
  }
  return 'sync.errorGeneric';
}

export function useCloudSync(service: SyncService = syncService) {
  const configured = service.isConfigured();
  const [user, setUser] = useState<SyncUser | null>(() => service.getCurrentUser());
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  );
  const [syncing, setSyncing] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() =>
    service.getLastSyncedAt(),
  );
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const refreshSeqRef = useRef(0);
  const mountedRef = useRef(true);

  const refreshMetadata = useCallback(
    async (targetUser: SyncUser | null) => {
      const requestId = ++refreshSeqRef.current;
      const uid = targetUser?.uid ?? null;
      try {
        const count = await service.getPendingCount(uid);
        if (!mountedRef.current || requestId !== refreshSeqRef.current) {
          return;
        }
        setPendingCount(count);
        setLastSyncedAt(service.getLastSyncedAt(uid));
      } catch {
        // Ignore transient IndexedDB closure errors on unmount
      }
    },
    [service],
  );

  useEffect(() => {
    mountedRef.current = true;
    const unsubscribe = service.onAuthStateChanged((nextUser) => {
      if (!mountedRef.current) return;
      setUser(nextUser);
      void refreshMetadata(nextUser);
    });
    return () => {
      mountedRef.current = false;
      refreshSeqRef.current += 1;
      unsubscribe();
    };
  }, [service, refreshMetadata]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const signIn = useCallback(async () => {
    if (connecting || syncing) return;
    setConnecting(true);
    setErrorKey(null);
    try {
      const { user: signedInUser } = await service.signInWithGoogle();
      setUser(signedInUser);
      await refreshMetadata(signedInUser);
    } catch (error) {
      setErrorKey(mapSyncErrorToI18nKey(error));
    } finally {
      setConnecting(false);
    }
  }, [connecting, syncing, service, refreshMetadata]);

  const syncNow = useCallback(async () => {
    if (syncing || connecting || !user) return;
    setSyncing(true);
    setErrorKey(null);
    try {
      await service.syncNow(user);
      await refreshMetadata(user);
    } catch (error) {
      setErrorKey(mapSyncErrorToI18nKey(error));
      await refreshMetadata(user);
    } finally {
      setSyncing(false);
    }
  }, [syncing, connecting, user, service, refreshMetadata]);

  const signOut = useCallback(async () => {
    if (syncing || connecting) return;
    setErrorKey(null);
    try {
      await service.signOut();
      setUser(null);
      await refreshMetadata(null);
    } catch (error) {
      setErrorKey(mapSyncErrorToI18nKey(error));
    }
  }, [syncing, connecting, service, refreshMetadata]);

  const busy = syncing || connecting;

  const status: CloudSyncStatus = !online
    ? 'offline'
    : busy
      ? 'syncing'
      : pendingCount > 0
        ? 'pending'
        : 'synced';

  return {
    configured,
    user,
    online,
    syncing,
    connecting,
    pendingCount,
    lastSyncedAt,
    status,
    errorKey,
    signIn,
    syncNow,
    signOut,
  };
}
