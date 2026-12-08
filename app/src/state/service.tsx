import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { estimateOdo, type OdoReading, type ServiceItem, type ServiceRecord } from '../service/serviceMath';
import { useGarage } from './garage';
import { useTrips } from './trips';

interface Book { items: ServiceItem[]; records: ServiceRecord[]; readings: OdoReading[] }
const EMPTY: Book = { items: [], records: [], readings: [] };
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export interface Done { date: number; km: number | null; cost: number | null; note: string }

interface ServiceState extends Book {
  /** This car's book has loaded (before that the lists are empty, not known to be empty). */
  ready: boolean;
  /** Estimated odometer in km, or null before the first reading. */
  odo: number | null;
  saveItem(item: Omit<ServiceItem, 'id'> & { id?: string }): void;
  removeItem(id: string): void;
  /** Records a service: logs it, moves the item's last-done, and keeps the km as a reading. */
  markDone(itemId: string | null, name: string, done: Done): void;
  removeRecord(id: string): void;
  addReading(km: number): void;
}

const Ctx = createContext<ServiceState | null>(null);

/** The current car's service book. A car with no garage entry yet uses 'default'. */
export function ServiceProvider({ children }: { children: ReactNode }) {
  const { current, vehicles } = useGarage();
  const onlyCar = vehicles.length === 1;
  const { trips } = useTrips();
  const key = `service:v1:${current?.id ?? 'default'}`;
  // Tagged with the key it was loaded for: after a switch of car it simply does not match
  // until the new car's book has loaded, so nothing has to be reset.
  const [stored, setStored] = useState<{ key: string; book: Book } | null>(null);
  const ready = stored != null && stored.key === key;
  const book = ready ? stored.book : EMPTY;
  const ref = useRef({ key, book, ready: false });
  useEffect(() => { ref.current = { key, book, ready }; }, [key, book, ready]);

  useEffect(() => {
    let live = true;
    const DEFAULT = 'service:v1:default';
    AsyncStorage.getItem(key)
      .then(async (raw) => {
        // The first car takes over anything entered before there was a car.
        if (!raw && onlyCar && key !== DEFAULT) {
          raw = await AsyncStorage.getItem(DEFAULT);
          if (raw) {
            await AsyncStorage.setItem(key, raw);
            await AsyncStorage.removeItem(DEFAULT);
          }
        }
        return raw ? { ...EMPTY, ...(JSON.parse(raw) as Book) } : EMPTY;
      })
      .catch(() => EMPTY)
      .then((b) => { if (live) setStored({ key, book: b }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const write = useCallback((fn: (b: Book) => Book) => {
    const { key: k, book: b, ready } = ref.current;
    // Before this car's book has loaded, a write would replace it with an empty one.
    if (!ready) return;
    const next = fn(b);
    ref.current.book = next;
    setStored({ key: k, book: next });
    AsyncStorage.setItem(k, JSON.stringify(next)).catch(() => undefined);
  }, []);

  const saveItem = useCallback((item: Omit<ServiceItem, 'id'> & { id?: string }) => write((b) => {
    const full: ServiceItem = { ...item, id: item.id ?? newId() };
    return { ...b, items: b.items.some((i) => i.id === full.id) ? b.items.map((i) => (i.id === full.id ? full : i)) : [...b.items, full] };
  }), [write]);
  const removeItem = useCallback((id: string) => write((b) => ({ ...b, items: b.items.filter((i) => i.id !== id) })), [write]);
  const markDone = useCallback((itemId: string | null, name: string, d: Done) => write((b) => {
    const record: ServiceRecord = { id: newId(), itemId, name, date: d.date, km: d.km, cost: d.cost, note: d.note };
    const items = b.items.map((i) => {
      if (i.id !== itemId) return i;
      // An older record must not move last-done backwards.
      if (i.lastDate != null && d.date < i.lastDate) return i;
      return { ...i, lastDate: d.date, lastKm: d.km ?? i.lastKm };
    });
    const readings = d.km != null ? [...b.readings, { km: d.km, at: d.date }] : b.readings;
    return { items, readings, records: [record, ...b.records].sort((x, y) => y.date - x.date) };
  }), [write]);
  const removeRecord = useCallback((id: string) => write((b) => ({ ...b, records: b.records.filter((r) => r.id !== id) })), [write]);
  const addReading = useCallback((km: number) => write((b) => ({ ...b, readings: [...b.readings, { km, at: Date.now() }] })), [write]);

  const odo = useMemo(() => estimateOdo(book.readings, trips.map((t) => ({ startedAt: t.startedAt, distanceKm: t.stats.distanceKm }))), [book.readings, trips]);
  const value = useMemo<ServiceState>(() => ({ ...book, ready, odo, saveItem, removeItem, markDone, removeRecord, addReading }),
    [book, ready, odo, saveItem, removeItem, markDone, removeRecord, addReading]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useService(): ServiceState {
  const c = useContext(Ctx);
  if (!c) throw new Error('useService outside ServiceProvider');
  return c;
}
