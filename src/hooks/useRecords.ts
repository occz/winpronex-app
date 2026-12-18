import { useCallback, useEffect, useState } from 'react';
import { sessionsRepository } from '../db/repositories';
import type { ExercisePersonalRecord, SessionHistoryEntry } from '../domain/types';

export function useRecords() {
  const [history, setHistory] = useState<SessionHistoryEntry[]>([]);
  const [personalRecords, setPersonalRecords] = useState<ExercisePersonalRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [loadedHistory, loadedRecords] = await Promise.all([
        sessionsRepository.getSessionHistoryDetails(),
        sessionsRepository.getPersonalRecords(),
      ]);
      setHistory(loadedHistory);
      setPersonalRecords(loadedRecords);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
    loading,
    history,
    personalRecords,
    reload,
  };
}
