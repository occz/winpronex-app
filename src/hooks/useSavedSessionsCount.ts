import { useEffect, useState } from 'react';
import { sessionsRepository } from '../db/repositories';

export function useSavedSessionsCount(): number {
  const [savedCount, setSavedCount] = useState<number>(0);

  useEffect(() => {
    let cancelled = false;
    void sessionsRepository.getCompletedSessions().then((sessions) => {
      if (!cancelled) {
        setSavedCount(sessions.length);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return savedCount;
}
