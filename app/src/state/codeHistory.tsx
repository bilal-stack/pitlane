import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { mergeScan, type CodeHistory } from '../codes/history';
import { useConnection } from './connection';
import { useGarage } from './garage';

const NONE: CodeHistory[] = [];
const Ctx = createContext<CodeHistory[]>(NONE);

/**
 * Fault-code history per car. Every scan is merged in once, and only when the selected
 * car is the one plugged in (same VIN), so a scan cannot be filed under the wrong car
 * during the moment the garage switches cars on connection.
 */
export function CodeHistoryProvider({ children }: { children: ReactNode }) {
  const { lastScan, vin } = useConnection();
  const { current } = useGarage();
  const key = current ? `codes:v1:${current.id}` : null;
  // Tagged with the key it was loaded for: after a switch of car it simply does not match
  // until the new car's history has loaded, so nothing has to be reset.
  const [stored, setStored] = useState<{ key: string; history: CodeHistory[] } | null>(null);
  const loaded = stored != null && stored.key === key;
  const history = loaded ? stored.history : NONE;
  const merged = useRef<Record<string, number>>({});

  useEffect(() => {
    let live = true;
    if (!key) return;
    AsyncStorage.getItem(key)
      .then((raw) => (raw ? (JSON.parse(raw) as CodeHistory[]) : []))
      .catch(() => [])
      .then((h) => { if (live) setStored({ key, history: h }); });
    return () => { live = false; };
  }, [key]);

  useEffect(() => {
    if (!lastScan || !key || !loaded || !current) return;
    if (vin && current.vin !== vin) return;
    if ((merged.current[key] ?? 0) >= lastScan.at) return;
    merged.current[key] = lastScan.at;
    setStored((prev) => {
      if (!prev || prev.key !== key) return prev;
      const next = mergeScan(prev.history, lastScan.codes, lastScan.at);
      AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => undefined);
      return { key, history: next };
    });
  }, [lastScan, key, loaded, current, vin]);

  return <Ctx.Provider value={history}>{children}</Ctx.Provider>;
}

export const useCodeHistory = () => useContext(Ctx);
