/**
 * Performance runs, timed from the car's own speed reading (PID 0D).
 *
 * The car reports whole km/h a few times a second, so every crossing is interpolated
 * between the two readings either side of it. A run is still only as good as that
 * sample rate: the result says how many readings it was timed from, and the screen
 * says so when that is few.
 */

export type PerfMode = 'accel' | 'brake' | 'quarter';

export interface PerfRun {
  mode: PerfMode;
  /** km/h the run was timed to (accel) or from (brake). */
  target: number;
  /** Seconds. */
  time: number;
  /** Metres covered during the run. */
  distance: number;
  /** km/h at the finish (quarter mile: the trap speed). */
  endSpeed: number;
  samples: number;
  at: number;
}

export const QUARTER_MILE_M = 402.336;
/** A run that takes longer than this is not a performance run. */
export const MAX_RUN_S = 60;
/** km/h a reading may drop below the run's best so far before an accel run is called off. */
const LIFT_KMH = 5;

export type PerfPhase =
  | { kind: 'wait' } // accel: waiting for the car to stop. brake: waiting to reach the target.
  | { kind: 'ready' } // accel: stopped, ready. brake: at or above the target.
  | { kind: 'running'; t0: number; prevT: number; prevV: number; distance: number; peak: number; samples: number }
  | { kind: 'done'; run: PerfRun }
  | { kind: 'aborted'; reason: 'lifted' | 'too_long' | 'sped_up' };

export interface PerfState { mode: PerfMode; target: number; phase: PerfPhase }

export function perfInit(mode: PerfMode, target: number): PerfState {
  return { mode, target, phase: { kind: 'wait' } };
}

/** Linear crossing time of `v` between (t1, v1) and (t2, v2). */
function cross(t1: number, v1: number, t2: number, v2: number, v: number): number {
  return v2 === v1 ? t2 : t1 + ((v - v1) / (v2 - v1)) * (t2 - t1);
}

/** Metres travelled between two readings, speeds in km/h, times in ms. */
function metres(t1: number, v1: number, t2: number, v2: number): number {
  return (((v1 + v2) / 2) / 3.6) * ((t2 - t1) / 1000);
}

/**
 * Feeds one speed reading (km/h, at time t ms). Pure: returns the next state.
 * Once done or aborted the state stays put until the caller re-arms it.
 */
export function perfStep(s: PerfState, t: number, v: number, last?: { t: number; v: number }): PerfState {
  const p = s.phase;
  if (p.kind === 'done' || p.kind === 'aborted') return s;
  const set = (phase: PerfPhase): PerfState => ({ ...s, phase });

  if (s.mode !== 'brake') {
    if (p.kind === 'wait') return v === 0 ? set({ kind: 'ready' }) : s;
    if (p.kind === 'ready') {
      if (v === 0) return s;
      // Moving: the run began at the last reading that was still 0.
      const t0 = last && last.v === 0 ? last.t : t;
      const run = set({ kind: 'running', t0, prevT: t0, prevV: 0, distance: 0, peak: 0, samples: 1 });
      return perfStep(run, t, v);
    }
    // running
    const samples = p.samples + 1;
    const d = p.distance + metres(p.prevT, p.prevV, t, v);
    if (s.mode === 'accel' && v >= s.target) {
      const tc = cross(p.prevT, p.prevV, t, v, s.target);
      const dc = p.distance + metres(p.prevT, p.prevV, tc, s.target);
      return set({ kind: 'done', run: { mode: s.mode, target: s.target, time: (tc - p.t0) / 1000, distance: dc, endSpeed: s.target, samples, at: t } });
    }
    if (s.mode === 'quarter' && d >= QUARTER_MILE_M) {
      // Where between the two readings the line was crossed, by distance.
      const step = d - p.distance;
      const f = step > 0 ? (QUARTER_MILE_M - p.distance) / step : 1;
      const tc = p.prevT + f * (t - p.prevT);
      const vc = p.prevV + f * (v - p.prevV);
      return set({ kind: 'done', run: { mode: s.mode, target: 0, time: (tc - p.t0) / 1000, distance: QUARTER_MILE_M, endSpeed: vc, samples, at: t } });
    }
    if ((t - p.t0) / 1000 > MAX_RUN_S) return set({ kind: 'aborted', reason: 'too_long' });
    if (v < p.peak - LIFT_KMH || v === 0) return set({ kind: 'aborted', reason: 'lifted' });
    return set({ ...p, prevT: t, prevV: v, distance: d, peak: Math.max(p.peak, v), samples });
  }

  // Braking: reach the target, then time from passing back through it to a stop.
  if (p.kind === 'wait') return v >= s.target ? set({ kind: 'ready' }) : s;
  if (p.kind === 'ready') {
    if (v >= s.target) return s;
    const t0 = last && last.v >= s.target ? cross(last.t, last.v, t, v, s.target) : t;
    const startV = last && last.v >= s.target ? s.target : v;
    if (t0 === t) return set({ kind: 'running', t0, prevT: t, prevV: v, distance: 0, peak: v, samples: 1 });
    return perfStep(set({ kind: 'running', t0, prevT: t0, prevV: startV, distance: 0, peak: startV, samples: 1 }), t, v);
  }
  const samples = p.samples + 1;
  if (v > p.prevV + 3) return set({ kind: 'aborted', reason: 'sped_up' });
  if ((t - p.t0) / 1000 > MAX_RUN_S) return set({ kind: 'aborted', reason: 'too_long' });
  if (v === 0) {
    // The car stopped somewhere between the last moving reading and this one.
    const tc = cross(p.prevT, p.prevV, t, 0, 0);
    const d = p.distance + metres(p.prevT, p.prevV, tc, 0);
    return set({ kind: 'done', run: { mode: s.mode, target: s.target, time: (tc - p.t0) / 1000, distance: d, endSpeed: 0, samples, at: t } });
  }
  return set({ ...p, prevT: t, prevV: v, distance: p.distance + metres(p.prevT, p.prevV, t, v), samples });
}

/** Readings per second during a run; below ~4 the result is rough. */
export function sampleRate(run: PerfRun): number {
  return run.time > 0 ? run.samples / run.time : 0;
}
