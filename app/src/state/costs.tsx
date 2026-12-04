import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MAX_EXPENSES, type Expense } from '../costs/costMath';
import { useGarage } from './garage';

const NONE: Expense[] = [];
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

interface CostsState {
  /** The current car's expenses besides fuel and service, newest first. */
  expenses: Expense[];
  ready: boolean;
  saveExpense(e: Omit<Expense, 'id'> & { id?: string }): void;
  removeExpense(id: string): void;
}

const Ctx = createContext<CostsState | null>(null);

/** The current car's other expenses. A car with no garage entry yet uses 'default'. */
export function CostsProvider({ children }: { children: ReactNode }) {
  const { current } = useGarage();
  const key = `costs:v1:${current?.id ?? 'default'}`;
  // Tagged with the key it was loaded for, like the fuel log: after a switch of car the old list
  // stops matching until the new car's has loaded, and writes wait for it.
  const [stored, setStored] = useState<{ key: string; items: Expense[] } | null>(null);
  const ready = stored != null && stored.key === key;
  const expenses = ready ? stored.items : NONE;
  const ref = useRef({ key, expenses, ready });
  useEffect(() => { ref.current = { key, expenses, ready }; }, [key, expenses, ready]);

  useEffect(() => {
    let live = true;
    AsyncStorage.getItem(key)
      .then((raw) => (raw ? (JSON.parse(raw) as Expense[]) : []))
      .catch(() => [])
      .then((f) => { if (live) setStored({ key, items: f }); });
    return () => { live = false; };
  }, [key]);

  const write = useCallback((fn: (f: Expense[]) => Expense[]) => {
    const { key: k, expenses: f, ready: r } = ref.current;
    if (!r) return;
    const next = fn(f).sort((a, b) => b.at - a.at).slice(0, MAX_EXPENSES);
    ref.current.expenses = next;
    setStored({ key: k, items: next });
    AsyncStorage.setItem(k, JSON.stringify(next)).catch(() => undefined);
  }, []);

  const saveExpense = useCallback((e: Omit<Expense, 'id'> & { id?: string }) => write((f) => {
    const full: Expense = { ...e, id: e.id ?? newId() };
    return f.some((x) => x.id === full.id) ? f.map((x) => (x.id === full.id ? full : x)) : [...f, full];
  }), [write]);
  const removeExpense = useCallback((id: string) => write((f) => f.filter((x) => x.id !== id)), [write]);

  const value = useMemo(() => ({ expenses, ready, saveExpense, removeExpense }), [expenses, ready, saveExpense, removeExpense]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCosts(): CostsState {
  const c = useContext(Ctx);
  if (!c) throw new Error('useCosts outside CostsProvider');
  return c;
}
