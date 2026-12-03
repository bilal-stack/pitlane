import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MAX_FILLS, type FillUp } from '../fuel/fuelMath';
import { useGarage } from './garage';

const NONE: FillUp[] = [];
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

interface FuelState {
  /** The current car's fill-ups, newest first. */
  fills: FillUp[];
  ready: boolean;
  saveFill(fill: Omit<FillUp, 'id'> & { id?: string }): void;
  removeFill(id: string): void;
}

const Ctx = createContext<FuelState | null>(null);

/** The current car's fuel log. A car with no garage entry yet uses 'default'. */
export function FuelProvider({ children }: { children: ReactNode }) {
  const { current } = useGarage();
  const key = `fuel:v1:${current?.id ?? 'default'}`;
  // Tagged with the key it was loaded for, as the service book is: after a switch of car the old
  // log stops matching until the new car's has loaded, and writes wait for it.
  const [stored, setStored] = useState<{ key: string; fills: FillUp[] } | null>(null);
  const ready = stored != null && stored.key === key;
  const fills = ready ? stored.fills : NONE;
  const ref = useRef({ key, fills, ready });
  useEffect(() => { ref.current = { key, fills, ready }; }, [key, fills, ready]);

  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(key)
      .then((raw) => (raw ? (JSON.parse(raw) as FillUp[]) : []))
      .catch(() => [])
      .then((f) => { if (live) setStored({ key, fills: f }); });
    return () => { live = false; };
  }, [key]);

  const write = useCallback((fn: (f: FillUp[]) => FillUp[]) => {
    const { key: k, fills: f, ready: r } = ref.current;
    if (!r) return;
    const next = fn(f).sort((a, b) => b.at - a.at || b.odoKm - a.odoKm).slice(0, MAX_FILLS);
    ref.current.fills = next;
    setStored({ key: k, fills: next });
    AsyncStorage.setItem(k, JSON.stringify(next)).catch(() => undefined);
  }, []);

  const saveFill = useCallback((fill: Omit<FillUp, 'id'> & { id?: string }) => write((f) => {
    const full: FillUp = { ...fill, id: fill.id ?? newId() };
    return f.some((x) => x.id === full.id) ? f.map((x) => (x.id === full.id ? full : x)) : [...f, full];
  }), [write]);
  const removeFill = useCallback((id: string) => write((f) => f.filter((x) => x.id !== id)), [write]);

  const value = useMemo(() => ({ fills, ready, saveFill, removeFill }), [fills, ready, saveFill, removeFill]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFuel(): FuelState {
  const c = useContext(Ctx);
  if (!c) throw new Error('useFuel outside FuelProvider');
  return c;
}
