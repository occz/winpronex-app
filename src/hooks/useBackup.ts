import { useCallback, useState } from 'react';
import { backupRepository } from '../db/repositories';
import { buildBackupFilename } from '../domain/backupLogic';
import { ACTIVE_WORKOUT_DRAFT_STORAGE_KEY } from '../domain/workoutLogic';
import { LAST_SYNCED_STORAGE_KEY_PREFIX } from '../sync/syncService';

function clearLocalUserDataStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(ACTIVE_WORKOUT_DRAFT_STORAGE_KEY);
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(LAST_SYNCED_STORAGE_KEY_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore restricted storage errors
  }
}

export function useBackup(onImported?: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    key: string;
    count?: number;
  } | null>(null);

  const exportJsonBackup = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const data = await backupRepository.exportBackup();
      const jsonText = JSON.stringify(data, null, 2);
      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = buildBackupFilename();
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setFeedback({ type: 'success', key: 'backup.exportSuccess' });
    } catch {
      setFeedback({ type: 'error', key: 'backup.errorGeneric' });
    } finally {
      setBusy(false);
    }
  }, [busy]);

  const importJsonBackup = useCallback(
    async (file: File) => {
      if (busy) return;
      setBusy(true);
      setFeedback(null);
      try {
        const text = await file.text();
        const result = await backupRepository.importBackup(text);
        if (onImported) {
          await onImported();
        }
        setFeedback({
          type: 'success',
          key: 'backup.importSuccess',
          count: result.importedCount,
        });
      } catch (error) {
        const key =
          error instanceof Error && error.message.startsWith('backup.')
            ? error.message
            : 'backup.errorInvalidJson';
        setFeedback({ type: 'error', key });
      } finally {
        setBusy(false);
      }
    },
    [busy, onImported],
  );

  return {
    busy,
    feedback,
    exportJsonBackup,
    importJsonBackup,
  };
}

export function useResetData(onAfterReset?: () => Promise<void>) {
  const [resetting, setResetting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    key: string;
  } | null>(null);

  const resetAllData = useCallback(async () => {
    if (resetting) return false;
    setResetting(true);
    setFeedback(null);
    try {
      await backupRepository.resetAllData();
      clearLocalUserDataStorage();
      if (onAfterReset) {
        await onAfterReset();
      }
      setFeedback({ type: 'success', key: 'resetData.successNotice' });
      return true;
    } catch {
      setFeedback({ type: 'error', key: 'resetData.errorGeneric' });
      return false;
    } finally {
      setResetting(false);
    }
  }, [resetting, onAfterReset]);

  return {
    resetting,
    feedback,
    resetAllData,
  };
}
