import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { recordSnapshot, type Snapshot } from '../readiness/driveCycle';
import { useConnection } from './connection';
import { useGarage } from './garage';

interface ReadinessState {
  /** The current car's readiness over time, newest first. */
  history: Snapshot[];
  /** Coolant temperature when this connection began, to tell a cold start. */
  coolantAtStart: number | null;
}

const Ctx = createContext<ReadinessState>({ history: [], coolantAtStart: null });

/**
 * Keeps a history of the self-tests from every scan, whatever screen made it, so the readiness
 * screen can show how they are coming along after codes were cleared.
 */
export function ReadinessProvider({ children }: { children: ReactNode }) {
  const { lastScan, elm, status } = useConnection();
  const { current } = useGarage();
  const key = `readiness:v1:${current?.id ?? 'default'}`;
  // Tagged with its key, like the other per-car stores: a switch of car never mixes histories.
  // `seen` is the last scan recorded, so each one is added once.
  const [stored, setStored] = useState<{ key: string; history: Snapshot[]; seen: number | null } | null>(null);
  const [start, setStart] = useState<{ elm: unknown; coolant: number | null } | null>(null);
  const saved = useRef<Snapshot[] | null>(null);

  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(key)
      .then((raw) => (raw ? (JSON.parse(raw) as Snapshot[]) : []))
      .catch(() => [])
      .then((h) => { if (live) { saved.current = h; setStored({ key, history: h, seen: null }); } });
    return () => { live = false; };
  }, [key]);

  // A new scan for this car, once its history has loaded: recorded while rendering, which is
  // React's way to adjust state from a changed input.
  const r = lastScan?.readiness;
  if (r && stored?.key === key && stored.seen !== lastScan.at) {
    setStored({ key, history: recordSnapshot(stored.history, r, lastScan.at), seen: lastScan.at });
  }
  const history = useMemo(() => (stored?.key === key ? stored.history : []), [stored, key]);

  // Written to storage only when it changed.
  useEffect(() => {
    if (!stored || stored.key !== key || stored.history === saved.current) return;
    saved.current = stored.history;
    AsyncStorage.setItem(key, JSON.stringify(stored.history)).catch(() => undefined);
  }, [stored, key]);

  // The coolant temperature right after connecting, once per session.
  useEffect(() => {
    if (status !== 'connected' || !elm) return;
    let live = true;
    elm.readPid(0x05).catch(() => null).then((c) => { if (live) setStart((s) => (s?.elm === elm ? s : { elm, coolant: c })); });
    return () => { live = false; };
  }, [status, elm]);

  const coolantAtStart = start && start.elm === elm ? start.coolant : null;
  const value = useMemo(() => ({ history, coolantAtStart }), [history, coolantAtStart]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useReadiness = () => useContext(Ctx);
