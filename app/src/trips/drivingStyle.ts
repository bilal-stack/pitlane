// How a trip was driven: harsh starts and stops, idling and high revs, and a score out of 100
// from them. Worked out from the samples every trip already keeps, so older trips get one too.
// Pure: no React, no storage.

import type { Sample } from './tripMath';

/** About 0.3 g: a firm, deliberate pull, well past ordinary driving. */
export const HARSH_ACCEL = 3.0;
/** About 0.36 g: braking hard enough to throw things off the seat. */
export const HARSH_BRAKE = 3.5;
/** Engine speed counted as high revs while moving. */
export const HIGH_RPM = 3000;
/** Shorter or slower trips are not scored: one junction would decide the whole score. */
export const MIN_SCORED_KM = 1;
export const MIN_SCORED_S = 120;

/** Readings closer than this are too noisy to judge acceleration from; further apart, too coarse. */
const MIN_STEP_MS = 500;
const MAX_STEP_MS = 3000;

export interface Event {
  kind: 'accel' | 'brake';
  at: number;
  /** Strongest rate in the event, m/s², always positive. */
  peak: number;
}

export interface DrivingStyle {
  events: Event[];
  harshAccels: number;
  harshBrakes: number;
  /** Share of the trip spent standing with the engine running, 0-1. */
  idleShare: number;
  /** Share of the moving time above HIGH_RPM, 0-1; null when the car gave no revs. */
  highRevShare: number | null;
  /** Out of 100; null for a trip too short to judge. */
  score: number | null;
  /** The main things that cost points, worst first, as advice. */
  tips: string[];
}

/** Harsh starts and stops: each run of hard readings counts once, at its strongest. */
export function harshEvents(samples: readonly Sample[]): Event[] {
  const out: Event[] = [];
  let open: Event | null = null;
  for (let i = 1; i < samples.length; i++) {
    const p = samples[i - 1], s = samples[i];
    const dt = s.t - p.t;
    let kind: Event['kind'] | null = null, rate = 0;
    if (p.speed != null && s.speed != null && dt >= MIN_STEP_MS && dt <= MAX_STEP_MS) {
      const a = (s.speed - p.speed) / 3.6 / (dt / 1000);
      if (a >= HARSH_ACCEL) { kind = 'accel'; rate = a; } else if (-a >= HARSH_BRAKE) { kind = 'brake'; rate = -a; }
    }
    if (kind && open && open.kind === kind) {
      open.peak = Math.max(open.peak, rate);
    } else {
      if (open) out.push(open);
      open = kind ? { kind, at: s.t, peak: rate } : null;
    }
  }
  if (open) out.push(open);
  return out.map((e) => ({ ...e, peak: Math.round(e.peak * 10) / 10 }));
}

const POINTS = { accel: 4, brake: 5, eventsCap: 30, idleFree: 0.1, idleCap: 20, revCap: 20 };

export function drivingStyle(samples: readonly Sample[], stats: { distanceKm: number; durationS: number; idleS: number }): DrivingStyle {
  const events = harshEvents(samples);
  const harshAccels = events.filter((e) => e.kind === 'accel').length;
  const harshBrakes = events.length - harshAccels;
  const idleShare = stats.durationS > 0 ? Math.min(1, stats.idleS / stats.durationS) : 0;

  let moving = 0, high = 0, revsKnown = false;
  for (let i = 1; i < samples.length; i++) {
    const p = samples[i - 1], s = samples[i];
    const dt = s.t - p.t;
    if (dt <= 0 || dt > 10_000 || (s.speed ?? 0) <= 0.5) continue;
    moving += dt;
    if (s.rpm != null) { revsKnown = true; if (s.rpm > HIGH_RPM) high += dt; }
  }
  const highRevShare = revsKnown && moving > 0 ? high / moving : null;

  const lost = {
    accel: Math.min(POINTS.eventsCap, harshAccels * POINTS.accel),
    brake: Math.min(POINTS.eventsCap, harshBrakes * POINTS.brake),
    // The first tenth of a trip at a standstill is traffic lights; past that, it costs.
    idle: Math.min(POINTS.idleCap, Math.max(0, idleShare - POINTS.idleFree) * 50),
    revs: Math.min(POINTS.revCap, (highRevShare ?? 0) * 100),
  };
  const scored = stats.distanceKm >= MIN_SCORED_KM && stats.durationS >= MIN_SCORED_S;
  const score = scored ? Math.max(0, Math.round(100 - lost.accel - lost.brake - lost.idle - lost.revs)) : null;

  const advice: [number, string][] = [
    [lost.brake, `${harshBrakes} hard stop${harshBrakes === 1 ? '' : 's'}: look further ahead and ease off earlier.`],
    [lost.accel, `${harshAccels} hard start${harshAccels === 1 ? '' : 's'}: pulling away gently saves the most fuel.`],
    [lost.idle, `Standing with the engine on for ${Math.round(idleShare * 100)}% of the trip: switch off for long waits.`],
    [lost.revs, `Above ${HIGH_RPM} rpm for ${Math.round((highRevShare ?? 0) * 100)}% of the driving: change up earlier.`],
  ];
  const tips = advice.filter(([n]) => n >= 2).sort((a, b) => b[0] - a[0]).map(([, t]) => t);

  return { events, harshAccels, harshBrakes, idleShare, highRevShare, score, tips };
}

/** "Smooth", "Fair" or "Hard", for the score's colour and a word beside it. */
export const scoreWord = (score: number) => (score >= 80 ? 'Smooth' : score >= 60 ? 'Fair' : 'Hard');

/** The month's average score, weighted by distance, from the trips that have one. */
export function averageScore(trips: readonly { score: number | null; km: number }[]): number | null {
  const scored = trips.filter((t): t is { score: number; km: number } => t.score != null && t.km > 0);
  const km = scored.reduce((a, t) => a + t.km, 0);
  return km > 0 ? Math.round(scored.reduce((a, t) => a + t.score * t.km, 0) / km) : null;
}
