// The phone's GPS as a second speed source for performance runs. GPS speed comes from the
// Doppler shift of the satellite signals, not from wheel rotation, so it is not thrown off by
// tyre size, wheelspin or the car rounding to whole km/h. But it only counts when the fix is
// good and frequent. Pure: no React, no location API.

export interface GpsFix {
  /** ms since epoch. */
  t: number;
  /** km/h; null when the phone gives no speed. */
  speed: number | null;
  /** Horizontal accuracy in metres; null when unknown. */
  accuracy: number | null;
}

export type SpeedSource = 'car' | 'gps';

/** A fix older than this means the GPS has stopped giving speed. */
export const GPS_STALE_MS = 2500;
/** Worse than this, the fix is too rough to time a run with. */
export const GPS_MAX_ACCURACY_M = 20;
/** At least this many fixes a second over the last few seconds. */
export const GPS_MIN_RATE = 0.8;
const RATE_WINDOW_MS = 5000;

export type GpsStatus =
  | { kind: 'off' }
  | { kind: 'searching' }
  | { kind: 'weak'; accuracy: number | null; rate: number }
  | { kind: 'good'; accuracy: number | null; rate: number };

/** How the GPS is doing, from its recent fixes (oldest first). */
export function gpsStatus(fixes: readonly GpsFix[], now: number): GpsStatus {
  const last = fixes[fixes.length - 1];
  if (!last || now - last.t > GPS_STALE_MS || last.speed == null) return { kind: 'searching' };
  const recent = fixes.filter((f) => now - f.t <= RATE_WINDOW_MS);
  const span = recent.length > 1 ? (recent[recent.length - 1].t - recent[0].t) / 1000 : 0;
  const rate = span > 0 ? Math.round(((recent.length - 1) / span) * 10) / 10 : 0;
  const good = rate >= GPS_MIN_RATE && (last.accuracy == null || last.accuracy <= GPS_MAX_ACCURACY_M);
  return { kind: good ? 'good' : 'weak', accuracy: last.accuracy, rate };
}

/** GPS when it is switched on and good; otherwise the car's own speed. */
export const chooseSource = (gpsOn: boolean, status: GpsStatus): SpeedSource =>
  gpsOn && status.kind === 'good' ? 'gps' : 'car';

/** Keeps the last few seconds of fixes, oldest first. */
export function addFix(fixes: readonly GpsFix[], fix: GpsFix, keepMs = 10_000): GpsFix[] {
  return [...fixes.filter((f) => fix.t - f.t <= keepMs), fix];
}

/** Below this, a speedometer comparison is too noisy: rounding to whole km/h alone is 3% at 30. */
export const COMPARE_MIN_KMH = 40;
export const COMPARE_MIN_PAIRS = 10;

/**
 * How far the car's own speed reading is from GPS, in percent (positive reads high), from pairs
 * of readings taken within half a second of each other at a steady speed. Null until there are
 * enough. The median, so a moment in a tunnel or a gear change does not skew it.
 */
export function speedOffset(pairs: readonly { car: number; gps: number }[]): number | null {
  const ratios = pairs.filter((p) => p.gps >= COMPARE_MIN_KMH && p.car > 0).map((p) => (p.car - p.gps) / p.gps).sort((a, b) => a - b);
  if (ratios.length < COMPARE_MIN_PAIRS) return null;
  const mid = ratios.length >> 1;
  const median = ratios.length % 2 ? ratios[mid] : (ratios[mid - 1] + ratios[mid]) / 2;
  return Math.round(median * 1000) / 10;
}

/** Speed changing faster than this (km/h a second) is not steady enough to compare. */
export const STEADY_KMH_PER_S = 1.5;

/**
 * A car and GPS reading to compare, made once per new GPS fix: only at a steady speed (judged
 * from the last two fixes) and with the car's reading taken within half a second of the fix.
 * While speeding up, half a second between the two readings alone would be several percent.
 */
export function steadyPair(prev: GpsFix | undefined, fix: GpsFix, car: { t: number; v: number } | null): { car: number; gps: number } | null {
  if (!prev || prev.speed == null || fix.speed == null || !car || Math.abs(car.t - fix.t) > 500) return null;
  const dt = (fix.t - prev.t) / 1000;
  if (dt <= 0 || dt > 3 || Math.abs(fix.speed - prev.speed) / dt > STEADY_KMH_PER_S) return null;
  return { car: car.v, gps: fix.speed };
}

/** The fix closest in time to `t`, if within half a second. */
export function fixAt(fixes: readonly GpsFix[], t: number): GpsFix | null {
  let best: GpsFix | null = null;
  for (const f of fixes) if (Math.abs(f.t - t) <= 500 && (!best || Math.abs(f.t - t) < Math.abs(best.t - t))) best = f;
  return best;
}
