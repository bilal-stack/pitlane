import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_PREFS, deleteTrip, loadPrefs, loadTrips, saveTrip, savePrefs, type Trip, type TripPrefs } from '../trips/store';
import { AUTO_IDLE, autoStep, trimTail, type AutoState } from '../trips/autoTrips';
import { downsample, tripStats, type Sample, type TripStats } from '../trips/tripMath';
import { tripBelongs } from '../garage/garage';
import { BACKGROUND_SUPPORTED, startTripService, stopTripService } from '../../modules/trip-service';
import { distanceUnit, toDistance } from '../obd/units';
import { serviceNote, wantsService } from '../trips/background';
import { useConnection } from './connection';
import { useSettings } from './settings';
import { useGarage } from './garage';

/** Trips shorter than this are discarded on stop: an accidental tap, not a drive. */
export const MIN_TRIP_S = 60;
const SAMPLE_EVERY_MS = 1000;
/** How often the car is checked for moving off while automatic trips are on and none is running. */
const WATCH_EVERY_MS = 2000;
const KEEP_AWAKE_TAG = 'trip';

interface Recording {
  startedAt: number;
  stats: TripStats;
  lastSpeed: number | null;
  /** Started by itself, because automatic trips are on. */
  auto: boolean;
}

interface TripState {
  /** Trips of the current car (every trip while the garage is empty). */
  trips: Trip[];
  allTrips: Trip[];
  prefs: TripPrefs;
  recording: Recording | null;
  start(auto?: boolean): void;
  /** Ends the trip; returns the saved trip, or null if it was too short to keep. */
  stop(): Promise<Trip | null>;
  remove(id: string): Promise<void>;
  setPrefs(p: TripPrefs): void;
}

const Ctx = createContext<TripState | null>(null);

/**
 * Records trips while connected. The loop lives here, not in a screen, so switching
 * tabs does not stop a trip. On Android a foreground service (modules/trip-service) keeps the
 * app running with the screen off; elsewhere the app must stay open, which is why the screen is
 * kept awake while recording.
 */
export function TripProvider({ children }: { children: ReactNode }) {
  const { elm, info, vin, status, adapter } = useConnection();
  const { current, vehicles } = useGarage();
  const { backgroundTrips, units } = useSettings();
  const vehicleAtStart = useRef<string | undefined>(undefined);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [prefs, setPrefsState] = useState<TripPrefs>(DEFAULT_PREFS);
  const [recording, setRecording] = useState<Recording | null>(null);
  const samples = useRef<Sample[]>([]);
  const running = useRef(false);
  const prefsRef = useRef(prefs);
  useEffect(() => { prefsRef.current = prefs; }, [prefs]);
  const auto = useRef<AutoState>(AUTO_IDLE);
  // After a trip stopped by hand, automatic trips wait for the engine to go off before starting
  // another: otherwise stopping while still driving would start a new trip at once.
  const holdUntilOff = useRef(false);

  useEffect(() => {
    loadTrips().then(setTrips);
    loadPrefs().then(setPrefsState);
  }, []);

  /** Ends the trip; an automatic stop passes when the drive really ended, to leave out the wait. */
  const finish = useCallback(async (endAt?: number): Promise<Trip | null> => {
    running.current = false;
    auto.current = AUTO_IDLE;
    deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
    const s = trimTail(samples.current, endAt);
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

  const start = useCallback((byItself = false) => {
    if (!elm || running.current) return;
    running.current = true;
    auto.current = AUTO_IDLE;
    vehicleAtStart.current = current?.id;
    samples.current = [];
    const startedAt = Date.now();
    setRecording({ startedAt, stats: tripStats([], prefsRef.current.fuel, null), lastSpeed: null, auto: byItself });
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
        const t = Date.now();
        samples.current.push({ t, speed, rpm, maf, fuelRate });
        const p = prefsRef.current;
        setRecording({ startedAt, stats: tripStats(samples.current, p.fuel, p.pricePerLitre), lastSpeed: speed, auto: byItself });
        if (p.autoTrips) {
          const a = autoStep(auto.current, { at: t, speed, rpm }, true);
          auto.current = a.state;
          if (a.action === 'stop') { finish(a.endAt); break; }
        }
        const wait = SAMPLE_EVERY_MS - (Date.now() - begun);
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      }
    })();
  }, [elm, info, current, finish]);

  // Automatic trips: while connected and not recording, watch for the car moving off.
  const startRef = useRef(start);
  useEffect(() => { startRef.current = start; }, [start]);
  const idle = recording == null;
  useEffect(() => {
    if (!prefs.autoTrips || status !== 'connected' || !elm || !idle) return;
    let stop = false;
    (async () => {
      let s: AutoState = AUTO_IDLE;
      while (!stop) {
        const speed = await elm.readPid(0x0d).catch(() => null);
        if (holdUntilOff.current) {
          const rpm = await elm.readPid(0x0c).catch(() => null);
          if ((rpm == null || rpm < 100) && (speed ?? 0) < 1) holdUntilOff.current = false;
          await new Promise((res) => setTimeout(res, WATCH_EVERY_MS));
          continue;
        }
        if (stop) return;
        const r = autoStep(s, { at: Date.now(), speed, rpm: null }, false);
        s = r.state;
        if (r.action === 'start') { startRef.current(true); return; }
        await new Promise((res) => setTimeout(res, WATCH_EVERY_MS));
      }
    })();
    return () => { stop = true; };
  }, [prefs.autoTrips, status, elm, idle]);

  // A dropped connection ends the trip and keeps what was recorded.
  useEffect(() => {
    if (running.current && status !== 'connected') finish();
  }, [status, finish]);

  // The Android service that keeps recording with the screen off, and its notification.
  const serviceInput = {
    // The demo car has no Bluetooth link to keep alive, and may run without Bluetooth permission.
    enabled: backgroundTrips && adapter?.kind !== 'demo', supported: BACKGROUND_SUPPORTED, connected: status === 'connected', autoTrips: prefs.autoTrips,
    recording: recording ? { durationS: recording.stats.durationS, distanceKm: recording.stats.distanceKm } : null,
  };
  const note = wantsService(serviceInput)
    ? serviceNote(serviceInput, (km) => `${toDistance(km, units).toFixed(1)} ${distanceUnit(units)}`)
    : null;
  const noteTitle = note?.title ?? null;
  const noteText = note?.text ?? '';
  useEffect(() => {
    if (noteTitle == null) stopTripService();
    else startTripService(noteTitle, noteText);
  }, [noteTitle, noteText]);
  useEffect(() => () => stopTripService(), []);

  const remove = useCallback(async (id: string) => setTrips(await deleteTrip(id)), []);
  const setPrefs = useCallback((p: TripPrefs) => { setPrefsState(p); savePrefs(p); }, []);

  const mine = useMemo(() => (current ? trips.filter((t) => tripBelongs(t, current, vehicles.length === 1)) : trips), [trips, current, vehicles.length]);
  const stop = useCallback(() => {
    if (prefsRef.current.autoTrips) holdUntilOff.current = true;
    return finish();
  }, [finish]);
  // A new connection is a new drive.
  useEffect(() => { if (status !== 'connected') holdUntilOff.current = false; }, [status]);
  const value = useMemo(() => ({ trips: mine, allTrips: trips, prefs, recording, start, stop, remove, setPrefs }),
    [mine, trips, prefs, recording, start, stop, remove, setPrefs]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTrips(): TripState {
  const c = useContext(Ctx);
  if (!c) throw new Error('useTrips outside TripProvider');
  return c;
}
