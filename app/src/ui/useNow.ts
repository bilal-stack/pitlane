import { useEffect, useState } from 'react';

/**
 * The current time, refreshed every `everyMs`. Reading the clock while rendering gives a
 * different answer on every render; this reads it in a timer instead, so a screen showing an
 * elapsed time also ticks on its own rather than only when something else changes.
 */
export function useNow(everyMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}
