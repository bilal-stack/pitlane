import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { carName } from '../obd/dtc';
import { vehicleForVin, type Vehicle } from '../garage/garage';
import { useConnection } from './connection';

const KEY = 'garage:v1';
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

interface Saved { vehicles: Vehicle[]; currentId: string | null }

interface GarageState extends Saved {
  current: Vehicle | null;
  loaded: boolean;
  add(name: string): string;
  update(id: string, patch: Partial<Pick<Vehicle, 'name'>>): void;
  /** Removes the car from the list. Its trips and service records stay in storage. */
  remove(id: string): void;
  select(id: string): void;
}

const Ctx = createContext<GarageState | null>(null);

/**
 * The cars the driver has. Connecting to a car selects it (by VIN), adding it first if
 * it is new, so trips and service records always land on the car that was plugged in.
 */
export function GarageProvider({ children }: { children: ReactNode }) {
  const { vin } = useConnection();
  const [s, setS] = useState<Saved>({ vehicles: [], currentId: null });
  const [loaded, setLoaded] = useState(false);
  const ref = useRef(s);
  useEffect(() => { ref.current = s; }, [s]);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => { if (raw) setS(JSON.parse(raw) as Saved); })
      .catch(() => undefined)
      .finally(() => setLoaded(true));
  }, []);

  const save = useCallback((next: Saved) => {
    // Updated now, not after the next render, so two saves in a row each see the other.
    ref.current = next;
    setS(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!loaded || !vin) return;
    const cur = ref.current;
    const r = vehicleForVin(cur.vehicles, cur.currentId, vin, carName(vin), Date.now(), newId());
    if (r.list !== cur.vehicles || r.id !== cur.currentId) save({ vehicles: r.list, currentId: r.id });
  }, [vin, loaded, save]);

  const add = useCallback((name: string) => {
    const v: Vehicle = { id: newId(), name: name.trim() || 'My car', vin: null, createdAt: Date.now() };
    save({ vehicles: [...ref.current.vehicles, v], currentId: v.id });
    return v.id;
  }, [save]);
  const update = useCallback((id: string, patch: Partial<Pick<Vehicle, 'name'>>) => {
    const cur = ref.current;
    save({ ...cur, vehicles: cur.vehicles.map((v) => (v.id === id ? { ...v, ...patch } : v)) });
  }, [save]);
  const remove = useCallback((id: string) => {
    const cur = ref.current;
    const vehicles = cur.vehicles.filter((v) => v.id !== id);
    save({ vehicles, currentId: cur.currentId === id ? vehicles[0]?.id ?? null : cur.currentId });
  }, [save]);
  const select = useCallback((id: string) => save({ ...ref.current, currentId: id }), [save]);

  const value = useMemo<GarageState>(() => ({
    ...s, loaded, current: s.vehicles.find((v) => v.id === s.currentId) ?? null, add, update, remove, select,
  }), [s, loaded, add, update, remove, select]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useGarage(): GarageState {
  const c = useContext(Ctx);
  if (!c) throw new Error('useGarage outside GarageProvider');
  return c;
}
