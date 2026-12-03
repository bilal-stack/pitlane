import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_PREFS, deleteTrip, loadPrefs, loadTrips, saveTrip, savePrefs, type Trip, type TripPrefs } from '../trips/store';
import { downsample, tripStats, type Sample, type TripStats } from '../trips/tripMath';
import { tripBelongs } from '../garage/garage';
import { useConnection } from './connection';
import { useGarage } from './garage';

/** Trips shorter than this are discarded on stop: an accidental tap, not a drive. */
export const MIN_TRIP_S = 60;
const SAMPLE_EVERY_MS = 1000;
const KEEP_AWAKE_TAG = 'trip';

interface Recording {
  startedAt: number;
  stats: TripStats;
  lastSpeed: number | null;
}

interface TripState {
  /** Trips of the current car (every trip while the garage is empty). */
  trips: Trip[];
  allTrips: Trip[];
  prefs: TripPrefs;
  recording: Recording | null;
  start(): void;
  /** Ends the trip; returns the saved trip, or null if it was too short to keep. */
  stop(): Promise<Trip | null>;
  remove(id: string): Promise<void>;
  setPrefs(p: TripPrefs): void;
}

const Ctx = createContext<TripState | null>(null);

/**
 * Records trips while connected. The loop lives here, not in a screen, so switching
 * tabs does not stop a trip. It needs the app open: the phone pauses JavaScript in the
 * background, which is why the screen is kept awake while recording.
 */
export function TripProvider({ children }: { children: ReactNode }) {
  const { elm, info, vin, status } = useConnection();
  const { current, vehicles } = useGarage();
  const vehicleAtStart = useRef<string | undefined>(undefined);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [prefs, setPrefsState] = useState<TripPrefs>(DEFAULT_PREFS);
  const [recording, setRecording] = useState<Recording | null>(null);
  const samples = useRef<Sample[]>([]);
  const running = useRef(false);
  const prefsRef = useRef(prefs);
  useEffect(() => { prefsRef.current = prefs; }, [prefs]);

  useEffect(() => {
    loadTrips().then(setTrips);
    loadPrefs().then(setPrefsState);
  }, []);

  const finish = useCallback(async (): Promise<Trip | null> => {
    running.current = false;
    deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
    const s = samples.current;
    samples.current = [];
    setRecording(null);
    if (s.length < 2 || (s[s.length - 1].t - s[0].t) / 1000 < MIN_TRIP_S) return null;
    const p = prefsRef.current;
    const trip: Trip = {
      id: `${s[0].t}`,
      vehicleId: vehicleAtStart.current,
      vin,
      startedAt: s[0].t,
      endedAt: s[s.length - 1].t,
      stats: tripStats(s, p.fuel, p.pricePerLitre),
      speedSeries: downsample(s.map((x) => x.speed ?? 0), 240),
      samples: s,
      fuel: p.fuel,
      pricePerLitre: p.pricePerLitre,
      currency: p.currency,
    };
    setTrips(await saveTrip(trip));
    return trip;
  }, [vin]);

  const start = useCallback(() => {
    if (!elm || running.current) return;
    running.current = true;
    vehicleAtStart.current = current?.id;
    samples.current = [];
    const startedAt = Date.now();
    setRecording({ startedAt, stats: tripStats([], prefsRef.current.fuel, null), lastSpeed: null });
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    const has = (pid: number) => !info?.supported.length || info.supported.includes(pid);
    const useRate = !!info?.supported.includes(0x5e);
    (async () => {
      while (running.current) {
        const begun = Date.now();
        const speed = await elm.readPid(0x0d).catch(() => null);
        const rpm = has(0x0c) ? await elm.readPid(0x0c).catch(() => null) : null;
        const fuelRate = useRate ? await elm.readPid(0x5e).catch(() => null) : null;
        const maf = !useRate && has(0x10) ? await elm.readPid(0x10).catch(() => null) : null;
        if (!running.current) break;
        samples.current.push({ t: Date.now(), speed, rpm, maf, fuelRate });
        const p = prefsRef.current;
        setRecording({ startedAt, stats: tripStats(samples.current, p.fuel, p.pricePerLitre), lastSpeed: speed });
        const wait = SAMPLE_EVERY_MS - (Date.now() - begun);
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      }
    })();
  }, [elm, info, current]);

  // A dropped connection ends the trip and keeps what was recorded.
  useEffect(() => {
    if (running.current && status !== 'connected') finish();
  }, [status, finish]);

  const remove = useCallback(async (id: string) => setTrips(await deleteTrip(id)), []);
  const setPrefs = useCallback((p: TripPrefs) => { setPrefsState(p); savePrefs(p); }, []);

  const mine = useMemo(() => (current ? trips.filter((t) => tripBelongs(t, current, vehicles.length === 1)) : trips), [trips, current, vehicles.length]);
  const value = useMemo(() => ({ trips: mine, allTrips: trips, prefs, recording, start, stop: finish, remove, setPrefs }),
    [mine, trips, prefs, recording, start, finish, remove, setPrefs]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTrips(): TripState {
  const c = useContext(Ctx);
  if (!c) throw new Error('useTrips outside TripProvider');
  return c;
}
