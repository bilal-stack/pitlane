import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Vibration } from 'react-native';
import {
  closeAll, MAX_RULES, stepAll, WATCH_EVERY_MS, watchedPids,
  type AlertEvent, type AlertRule, type RuleState,
} from '../alerts/alertMath';
import { useConnection } from './connection';
import { useGarage } from './garage';

const RULES_KEY = 'alerts:rules:v1';
const EVENTS_KEY = 'alerts:events:v1';
/** Two long buzzes: noticeable through a pocket, not mistaken for a message. */
const BUZZ = [0, 450, 250, 450];

interface AlertsState {
  rules: AlertRule[];
  events: AlertEvent[];
  /** Alerts on now, newest first. */
  active: AlertEvent[];
  /** Hidden from the banner until each clears (they stay in the log). */
  dismissed: string[];
  saveRule(rule: Omit<AlertRule, 'id'> & { id?: string }): boolean;
  removeRule(id: string): void;
  dismiss(eventIds: string[]): void;
  clearLog(): void;
}

const Ctx = createContext<AlertsState | null>(null);

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Watches the sensors in the alert rules while a car is connected, whatever screen is open,
 * and buzzes when one goes past its limit. Only while the app is open: Android stops a closed
 * app's Bluetooth link anyway.
 */
export function AlertsProvider({ children }: { children: ReactNode }) {
  const { elm, status, info } = useConnection();
  const { current } = useGarage();
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [events, setEvents] = useState<AlertEvent[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const live = useRef({ rules, events, vehicleId: current?.id });
  useEffect(() => { live.current = { rules, events, vehicleId: current?.id }; }, [rules, events, current]);

  useEffect(() => {
    Promise.all([AsyncStorage.getItem(RULES_KEY), AsyncStorage.getItem(EVENTS_KEY)])
      .then(([r, e]) => {
        if (r) setRules(JSON.parse(r) as AlertRule[]);
        // Anything left open was cut off when the app last closed.
        if (e) setEvents(closeAll(JSON.parse(e) as AlertEvent[], Date.now()));
      })
      .catch(() => undefined);
  }, []);

  const storeRules = useCallback((next: AlertRule[]) => {
    live.current.rules = next;
    setRules(next);
    AsyncStorage.setItem(RULES_KEY, JSON.stringify(next)).catch(() => undefined);
  }, []);
  const storeEvents = useCallback((next: AlertEvent[]) => {
    live.current.events = next;
    setEvents(next);
    AsyncStorage.setItem(EVENTS_KEY, JSON.stringify(next)).catch(() => undefined);
  }, []);

  // Only the sensors this car has; restarts when the rules or the connection change.
  const pids = watchedPids(rules).filter((p) => !info?.supported.length || info.supported.includes(p));
  const pidKey = pids.join(',');

  useEffect(() => {
    if (!elm || status !== 'connected' || !pidKey) return;
    let stop = false;
    let states: Record<string, RuleState> = {};
    const wanted = pidKey.split(',').map(Number);
    (async () => {
      while (!stop) {
        const begun = Date.now();
        const values: Record<number, number | null> = {};
        for (const pid of wanted) {
          if (stop) return;
          values[pid] = await elm.readPid(pid).catch(() => null);
        }
        if (stop) return;
        const { rules: rs, events: es, vehicleId } = live.current;
        const r = stepAll(rs, states, es, values, Date.now(), vehicleId);
        states = r.states;
        if (r.events !== es && JSON.stringify(r.events) !== JSON.stringify(es)) storeEvents(r.events);
        if (r.fired.length) Vibration.vibrate(BUZZ);
        const wait = WATCH_EVERY_MS - (Date.now() - begun);
        if (wait > 0) await new Promise((res) => setTimeout(res, wait));
      }
    })();
    return () => {
      stop = true;
      // Nothing more can be known about an alert once the car is gone.
      const closed = closeAll(live.current.events, Date.now());
      if (JSON.stringify(closed) !== JSON.stringify(live.current.events)) storeEvents(closed);
    };
  }, [elm, status, pidKey, storeEvents]);

  const saveRule = useCallback((rule: Omit<AlertRule, 'id'> & { id?: string }) => {
    const rs = live.current.rules;
    if (!rule.id && rs.length >= MAX_RULES) return false;
    const full: AlertRule = { ...rule, id: rule.id ?? newId() };
    storeRules(rs.some((r) => r.id === full.id) ? rs.map((r) => (r.id === full.id ? full : r)) : [...rs, full]);
    return true;
  }, [storeRules]);
  const removeRule = useCallback((id: string) => storeRules(live.current.rules.filter((r) => r.id !== id)), [storeRules]);
  const dismiss = useCallback((ids: string[]) => setDismissed((d) => [...new Set([...d, ...ids])]), []);
  const clearLog = useCallback(() => storeEvents(live.current.events.filter((e) => e.clearedAt == null)), [storeEvents]);

  const active = useMemo(() => events.filter((e) => e.clearedAt == null), [events]);
  const value = useMemo(() => ({ rules, events, active, dismissed, saveRule, removeRule, dismiss, clearLog }),
    [rules, events, active, dismissed, saveRule, removeRule, dismiss, clearLog]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAlerts(): AlertsState {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAlerts outside AlertsProvider');
  return c;
}
