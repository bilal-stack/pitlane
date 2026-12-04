// Automatic trip recording: start when the car moves off, stop when the engine is switched off.
// Pure: one reading in, what to do out. The recorder feeds it from its own loop.

/** Moving at least this fast… */
export const START_KMH = 10;
/** …for this long starts a trip: a car rolling in a car park is not a drive. */
export const START_HOLD_MS = 4_000;
/** The engine off (or not answering) for this long ends the trip: a stall restarted at once does not. */
export const STOP_ENGINE_OFF_MS = 30_000;
/** Standing still with the engine running this long also ends it: waiting, not driving. */
export const STOP_PARKED_MS = 15 * 60_000;

export interface AutoState {
  /** When the car started moving fast enough, while not yet recording. */
  movingSince: number | null;
  /** While recording: when the engine went off, and when the car last stood still. */
  offSince: number | null;
  stillSince: number | null;
}

export const AUTO_IDLE: AutoState = { movingSince: null, offSince: null, stillSince: null };

export interface Reading {
  at: number;
  speed: number | null;
  rpm: number | null;
}

export type AutoAction = 'start' | 'stop' | null;

/**
 * One reading. Not recording: says 'start' once the car has kept moving. Recording: says 'stop'
 * once the engine has been off, or the car parked with it running, long enough, with `endAt`:
 * when the drive really ended, so the wait is not counted as part of the trip.
 */
export function autoStep(s: AutoState, r: Reading, recording: boolean): { state: AutoState; action: AutoAction; endAt?: number } {
  if (!recording) {
    const moving = (r.speed ?? 0) >= START_KMH;
    const movingSince = moving ? (s.movingSince ?? r.at) : null;
    if (movingSince != null && r.at - movingSince >= START_HOLD_MS) return { state: AUTO_IDLE, action: 'start' };
    return { state: { ...AUTO_IDLE, movingSince }, action: null };
  }
  // Engine off: no revs (or no answer at all) and not moving.
  const off = (r.rpm == null || r.rpm < 100) && (r.speed ?? 0) < 1;
  const still = (r.speed ?? 0) < 1;
  const offSince = off ? (s.offSince ?? r.at) : null;
  const stillSince = still ? (s.stillSince ?? r.at) : null;
  if (offSince != null && r.at - offSince >= STOP_ENGINE_OFF_MS) return { state: AUTO_IDLE, action: 'stop', endAt: offSince };
  if (stillSince != null && r.at - stillSince >= STOP_PARKED_MS) return { state: AUTO_IDLE, action: 'stop', endAt: stillSince };
  return { state: { movingSince: null, offSince, stillSince }, action: null };
}

/**
 * The trip as saved on an automatic stop: the wait at the end is not part of it, so readings
 * after `endAt` are dropped (the one at it is kept, so the trip ends standing still).
 */
export function trimTail<T extends { t: number }>(samples: readonly T[], endAt: number | undefined): T[] {
  return endAt == null ? [...samples] : samples.filter((s) => s.t <= endAt);
}
