// How to get the self-tests (readiness monitors) to finish after codes were cleared or the
// battery was disconnected, what the car needs for each, and how far along it is. Pure: no
// React, no storage.
//
// The conditions are the common OBD-II ones (they vary by maker): a test only runs when its
// conditions are met, and stops if they are broken halfway.

import { readinessSummary, type Readiness } from '../obd/dtc';

export type Condition = 'cold' | 'warm' | 'fuel' | 'ambient' | 'cruise';

export const CONDITION_NAMES: Record<Condition, string> = {
  cold: 'Cold start',
  warm: 'Engine warm',
  fuel: 'Fuel ¼ to ¾',
  ambient: 'Mild weather',
  cruise: 'Steady speed',
};

export interface MonitorHelp {
  /** What driving runs it, in plain words. */
  needs: string;
  conditions: Condition[];
}

/** Keyed by the monitor names parseReadiness gives. */
export const MONITOR_HELP: Record<string, MonitorHelp> = {
  Misfire: { needs: 'Runs all the time while driving.', conditions: [] },
  'Fuel system': { needs: 'Runs all the time once the engine is warm.', conditions: ['warm'] },
  Components: { needs: 'Runs all the time.', conditions: [] },
  Catalyst: { needs: 'Several minutes at a steady 60-90 km/h once the engine is fully warm, without touching the throttle much.', conditions: ['warm', 'cruise'] },
  'Heated catalyst': { needs: 'Runs in the first minutes after a cold start.', conditions: ['cold'] },
  'Evaporative system': {
    needs: 'The hardest one: usually needs the car parked for 8 hours or more, the tank between a quarter and three quarters full and mild weather, then a cold start and a drive. Can take a few days.',
    conditions: ['cold', 'fuel', 'ambient'],
  },
  'Secondary air': { needs: 'Runs in the first minute or two after a cold start, at idle.', conditions: ['cold'] },
  'O2 sensor': { needs: 'Steady cruising at 50-90 km/h, then lifting off the throttle and coasting down without braking.', conditions: ['warm', 'cruise'] },
  'O2 sensor heater': { needs: 'Runs within a few minutes of starting, from cold.', conditions: ['cold'] },
  'EGR / VVT': { needs: 'Coasting down from about 70 km/h to 30 km/h without braking, a few times.', conditions: ['warm'] },
  'NMHC catalyst': { needs: 'Steady motorway driving with the engine fully warm.', conditions: ['warm', 'cruise'] },
  'NOx / SCR': { needs: 'Steady driving with the engine warm and AdBlue in the tank.', conditions: ['warm', 'cruise'] },
  'Boost pressure': { needs: 'Firm acceleration through the gears, then steady driving.', conditions: ['warm'] },
  'Exhaust gas sensor': { needs: 'Steady cruising, then coasting down without braking.', conditions: ['warm', 'cruise'] },
  'PM filter': { needs: 'Twenty minutes or more of motorway driving, which also lets the filter clean itself.', conditions: ['warm', 'cruise'] },
};

export const helpFor = (monitor: string): MonitorHelp =>
  MONITOR_HELP[monitor] ?? { needs: 'Drive normally for a few days, with some steady motorway driving.', conditions: ['warm'] };

export interface LiveConditions {
  coolant: number | null;
  ambient: number | null;
  fuel: number | null;
  speed: number | null;
  /** Coolant when the session began: a cold start is judged then, not now. */
  coolantAtStart: number | null;
}

export type ConditionState = 'met' | 'not' | 'unknown';

/** Whether a condition holds now, from the live readings. */
export function conditionState(c: Condition, l: LiveConditions): ConditionState {
  const k = (v: number | null, ok: (v: number) => boolean): ConditionState => (v == null ? 'unknown' : ok(v) ? 'met' : 'not');
  switch (c) {
    // Cold: the engine started within a few degrees of the air around it.
    case 'cold':
      if (l.coolantAtStart == null) return 'unknown';
      return l.ambient == null ? k(l.coolantAtStart, (v) => v < 35) : k(l.coolantAtStart, (v) => v - l.ambient! <= 7);
    case 'warm': return k(l.coolant, (v) => v >= 70);
    case 'fuel': return k(l.fuel, (v) => v >= 15 && v <= 85);
    case 'ambient': return k(l.ambient, (v) => v >= 4 && v <= 35);
    case 'cruise': return k(l.speed, (v) => v >= 50 && v <= 100);
  }
}

export const CONDITION_HINT: Record<Condition, Record<'met' | 'not', string>> = {
  cold: { met: 'This drive began from cold.', not: 'This drive began with the engine already warm: the cold-start tests wait for the next one.' },
  warm: { met: 'The engine is warm.', not: 'Waiting for the engine to warm up (70 °C).' },
  fuel: { met: 'The fuel level is in range.', not: 'Fuel must be between a quarter and three quarters full.' },
  ambient: { met: 'The air temperature is in range.', not: 'Too hot or too cold outside for this test (needs about 4-35 °C).' },
  cruise: { met: 'Driving at a steady speed.', not: 'Needs a steady 50-100 km/h.' },
};

/** A typical drive that gives every test its chance, as the makers' drive cycles do. */
export const DRIVE_PLAN: { step: string; serves: string[] }[] = [
  { step: 'Leave the car parked overnight (8 hours or more) with the tank between ¼ and ¾ full.', serves: ['Evaporative system'] },
  { step: 'Cold start, and idle for 2-3 minutes with the lights and heater off.', serves: ['Heated catalyst', 'Secondary air', 'O2 sensor heater', 'Evaporative system'] },
  { step: 'Drive gently until the engine is warm (the temperature gauge in the middle).', serves: ['Fuel system'] },
  { step: 'Hold a steady 80-90 km/h for 3-5 minutes on a motorway or open road.', serves: ['Catalyst', 'O2 sensor', 'NMHC catalyst', 'NOx / SCR', 'Exhaust gas sensor', 'PM filter'] },
  { step: 'Lift off and coast down to about 30 km/h without braking. Repeat two or three times.', serves: ['EGR / VVT', 'O2 sensor', 'Exhaust gas sensor'] },
  { step: 'Accelerate firmly through the gears, then cruise at 70 km/h for 5 minutes.', serves: ['Boost pressure', 'Catalyst'] },
  { step: 'Slow down and idle for 2 minutes before switching off.', serves: ['Evaporative system'] },
];

/** The steps of the plan that serve a test still to finish, in order. */
export function planFor(incomplete: readonly string[]): { step: string; serves: string[] }[] {
  return DRIVE_PLAN.map((p) => ({ ...p, serves: p.serves.filter((s) => incomplete.includes(s)) })).filter((p) => p.serves.length > 0);
}

export const incompleteOf = (r: Readiness) => r.monitors.filter((m) => m.state === 'incomplete').map((m) => m.name);

export interface Snapshot {
  at: number;
  ready: number;
  total: number;
  incomplete: string[];
}

export const MAX_SNAPSHOTS = 60;

/**
 * Adds a reading to the history if it says something new: a different set of unfinished tests,
 * or a day since the last entry; otherwise gives back the same array. Newest first.
 */
export function recordSnapshot(history: readonly Snapshot[], r: Readiness, at: number): Snapshot[] {
  const { ready, total } = readinessSummary(r);
  const snap: Snapshot = { at, ready, total, incomplete: incompleteOf(r) };
  const last = history[0];
  if (!total) return history as Snapshot[];
  if (last && last.incomplete.join('|') === snap.incomplete.join('|') && at - last.at < 24 * 3600_000) return history as Snapshot[];
  return [snap, ...history].slice(0, MAX_SNAPSHOTS);
}

/** Which tests finished between an older and a newer reading. */
export function finishedSince(older: Snapshot, newer: Snapshot): string[] {
  return older.incomplete.filter((m) => !newer.incomplete.includes(m));
}
