import { useCallback, useEffect, useState } from 'react';
import { sessionsRepository, type UpdateWorkoutSetInput } from '../db/repositories';
import type { ExercisePersonalRecord, SessionHistoryEntry } from '../domain/types';

export function useRecords() {
  const [history, setHistory] = useState<SessionHistoryEntry[]>([]);
  const [personalRecords, setPersonalRecords] = useState<ExercisePersonalRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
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

  const editSessionSet = useCallback(
    async (input: UpdateWorkoutSetInput) => {
      await sessionsRepository.updateWorkoutSet(input);
      await reload();
    },
    [reload],
  );

  const deleteSession = useCallback(
    async (sessionId: string) => {
      await sessionsRepository.softDeleteSession(sessionId);
      await reload();
    },
    [reload],
  );

  return {
    loading,
    history,
    personalRecords,
    reload,
    editSessionSet,
    deleteSession,
  };
}
