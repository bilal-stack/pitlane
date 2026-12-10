import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { normalise, type CustomSensor, type SensorDraft } from '../custom/customSensor';
import { useGarage } from './garage';

/** Per car: the sensors one car's ECUs answer mean nothing to another's. */
const keyFor = (carId: string | undefined) => `custom-sensors:v1:${carId ?? 'default'}`;
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// One copy per car shared by every screen, so a sensor saved on the form shows on the list at once.
const cache = new Map<string, CustomSensor[]>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const EMPTY: CustomSensor[] = [];

function write(key: string, list: CustomSensor[]) {
  cache.set(key, list);
  notify();
  AsyncStorage.setItem(key, JSON.stringify(list)).catch(() => undefined);
}

/** The current car's custom sensors, and ways to change them. */
export function useCustomSensors() {
  const { current } = useGarage();
  const key = keyFor(current?.id);
  const sensors = useSyncExternalStore(subscribe, () => cache.get(key) ?? EMPTY, () => cache.get(key) ?? EMPTY);
  const ready = useSyncExternalStore(subscribe, () => cache.has(key), () => cache.has(key));

  useEffect(() => {
    if (cache.has(key)) return;
    AsyncStorage.getItem(key)
      .then((raw) => (raw ? (JSON.parse(raw) as CustomSensor[]) : []))
      .catch(() => [])
      .then((list) => { if (!cache.has(key)) { cache.set(key, list); notify(); } });
  }, [key]);

  const save = useCallback((d: SensorDraft, id?: string): CustomSensor | null => {
    // Before this car's list has loaded, a write would replace it with a list of one.
    const list = cache.get(key);
    if (!list) return null;
    const s: CustomSensor = { ...normalise(d), id: id ?? newId() };
    write(key, list.some((x) => x.id === s.id) ? list.map((x) => (x.id === s.id ? s : x)) : [...list, s]);
    return s;
  }, [key]);

  const remove = useCallback((id: string) => {
    const list = cache.get(key);
    if (list) write(key, list.filter((x) => x.id !== id));
  }, [key]);

  return { sensors, ready, save, remove };
}
