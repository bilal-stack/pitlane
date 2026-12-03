import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { mergeScan, type CodeHistory } from '../codes/history';
import { useConnection } from './connection';
import { useGarage } from './garage';

const Ctx = createContext<CodeHistory[]>([]);

/**
 * Fault-code history per car. Every scan is merged in once, and only when the selected
 * car is the one plugged in (same VIN), so a scan cannot be filed under the wrong car
 * during the moment the garage switches cars on connection.
 */
export function CodeHistoryProvider({ children }: { children: ReactNode }) {
  const { lastScan, vin } = useConnection();
  const { current } = useGarage();
  const key = current ? `codes:v1:${current.id}` : null;
  const [history, setHistory] = useState<CodeHistory[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const merged = useRef<Record<string, number>>({});

  useEffect(() => {
    let live = true;
    setHistory([]);
    setLoadedKey(null);
    if (!key) return;
    AsyncStorage.getItem(key)
      .then((raw) => { if (live && raw) setHistory(JSON.parse(raw) as CodeHistory[]); })
      .catch(() => undefined)
      .finally(() => { if (live) setLoadedKey(key); });
    return () => { live = false; };
  }, [key]);

  useEffect(() => {
    if (!lastScan || !key || loadedKey !== key || !current) return;
    if (vin && current.vin !== vin) return;
    if ((merged.current[key] ?? 0) >= lastScan.at) return;
    merged.current[key] = lastScan.at;
    setHistory((prev) => {
      const next = mergeScan(prev, lastScan.codes, lastScan.at);
      AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }, [lastScan, key, loadedKey, current, vin]);

  return <Ctx.Provider value={history}>{children}</Ctx.Provider>;
}

export const useCodeHistory = () => useContext(Ctx);
