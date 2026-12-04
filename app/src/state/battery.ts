import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { MAX_TESTS, type BatteryTest } from '../battery/batteryMath';
import { useGarage } from './garage';

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** The current car's battery tests, newest first. Only the battery screen uses them. */
export function useBatteryTests() {
  const { current } = useGarage();
  const key = `battery:v1:${current?.id ?? 'default'}`;
  // Tagged with the key it was loaded for, so a switch of car never shows or writes the old list.
  const [stored, setStored] = useState<{ key: string; tests: BatteryTest[] } | null>(null);
  const tests = stored?.key === key ? stored.tests : [];

  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(key)
      .then((raw) => (raw ? (JSON.parse(raw) as BatteryTest[]) : []))
      .catch(() => [])
      .then((t) => { if (live) setStored({ key, tests: t }); });
    return () => { live = false; };
  }, [key]);

  const write = useCallback((next: BatteryTest[]) => {
    setStored({ key, tests: next });
    AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => undefined);
  }, [key]);

  const save = useCallback((t: Omit<BatteryTest, 'id'>) => {
    if (stored?.key !== key) return;
    write([{ ...t, id: newId() }, ...stored.tests].slice(0, MAX_TESTS));
  }, [stored, key, write]);

  const remove = useCallback((id: string) => {
    if (stored?.key !== key) return;
    write(stored.tests.filter((t) => t.id !== id));
  }, [stored, key, write]);

  return { tests, ready: stored?.key === key, save, remove };
}
