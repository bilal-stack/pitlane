import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useConnection } from './connection';

const HISTORY = 120;

export interface LiveData {
  values: Record<number, number | null>;
  history: Record<number, number[]>;
  /** Full read cycles per second over the last cycle. */
  rate: number;
  /** When the last cycle finished (ms since epoch), 0 before the first. */
  at: number;
}

/**
 * Reads the given PIDs in a loop while the screen is in focus and a session is open.
 * One state update per full cycle, so a slow adapter costs fewer renders, not more.
 * PIDs the car does not support are skipped rather than asked every cycle.
 */
export function useLiveData(pids: number[], pauseMs = 0): LiveData {
  const { elm, info } = useConnection();
  const [data, setData] = useState<LiveData>({ values: {}, history: {}, rate: 0, at: 0 });
  const key = pids.join(',');

  useFocusEffect(useCallback(() => {
    if (!elm) return;
    let stop = false;
    const wanted = pids.filter((p) => !info?.supported.length || info.supported.includes(p));
    (async () => {
      while (!stop) {
        const started = Date.now();
        const cycle: Record<number, number | null> = {};
        for (const pid of wanted) {
          if (stop) return;
          cycle[pid] = await elm.readPid(pid).catch(() => null);
        }
        if (stop) return;
        const at = Date.now();
        const rate = wanted.length ? 1000 / Math.max(1, at - started) : 0;
        setData((prev) => {
          const history = { ...prev.history };
          for (const [pid, v] of Object.entries(cycle)) {
            if (v == null) continue;
            const h = (history[+pid] ?? []).concat(v);
            history[+pid] = h.length > HISTORY ? h.slice(-HISTORY) : h;
          }
          return { values: { ...prev.values, ...cycle }, history, rate, at };
        });
        if (pauseMs) await new Promise((r) => setTimeout(r, pauseMs));
        else if (!wanted.length) await new Promise((r) => setTimeout(r, 1000));
      }
    })();
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elm, key, pauseMs, info]));

  return data;
}
