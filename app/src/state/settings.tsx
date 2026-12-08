import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { METRIC, type Units } from '../obd/units';

/** The six small gauges on the Dashboard, in order. */
export const DEFAULT_TILES = [0x05, 0x0f, 0x11, 0x0b, 0x42, 0x06];

export interface Settings {
  units: Units;
  dashboardTiles: number[];
  /** Keep the screen on while connected (driving screens always keep it on). */
  keepAwake: boolean;
  /** Time performance runs from the phone's GPS when its signal is good. */
  perfGps: boolean;
  /** Phone notifications when a service job is due soon or due. */
  serviceReminders: boolean;
  /** Keep recording trips with the screen off or another app open (Android). */
  backgroundTrips: boolean;
}

const KEY = 'settings:v1';
const DEFAULTS: Settings = { units: METRIC, dashboardTiles: DEFAULT_TILES, keepAwake: true, perfGps: false, serviceReminders: false, backgroundTrips: true };

interface Ctx extends Settings {
  update(patch: Partial<Settings>): void;
}
const SettingsCtx = createContext<Ctx | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<Settings>(DEFAULTS);
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as Partial<Settings>;
        setS({ ...DEFAULTS, ...saved, units: { ...METRIC, ...saved.units } });
      })
      .catch(() => undefined);
  }, []);
  const update = useCallback((patch: Partial<Settings>) => {
    setS((prev) => {
      const next = { ...prev, ...patch };
      AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }, []);
  const value = useMemo(() => ({ ...s, update }), [s, update]);
  return <SettingsCtx.Provider value={value}>{children}</SettingsCtx.Provider>;
}

export function useSettings(): Ctx {
  const c = useContext(SettingsCtx);
  if (!c) throw new Error('useSettings outside SettingsProvider');
  return c;
}
