// Sensor alerts: when a rule fires and clears, and the log of what happened. No React and no
// storage, so all of it tests without a car.
import { PIDS, type PidDef } from '../obd/pids';
import { display, fromUnits, toUnits, unitFor, type Units } from '../obd/units';

export type AlertOp = 'above' | 'below';

/** A sensor, a direction and a limit. The limit is stored as the car sends it (metric). */
export interface AlertRule {
  id: string;
  pid: number;
  op: AlertOp;
  value: number;
  enabled: boolean;
}

/** How long a reading must stay past the limit before the alert goes off. One bad reading is not enough. */
export const HOLD_MS = 3000;
/** How often the watcher reads its sensors while connected. */
export const WATCH_EVERY_MS = 1000;
export const MAX_RULES = 12;
export const MAX_EVENTS = 50;

/** Ready-made rules for the usual worries. Each is only offered when the car has the sensor. */
export const PRESETS: { name: string; pid: number; op: AlertOp; value: number }[] = [
  { name: 'Engine running hot', pid: 0x05, op: 'above', value: 105 },
  { name: 'Oil running hot', pid: 0x5c, op: 'above', value: 130 },
  { name: 'Battery voltage low', pid: 0x42, op: 'below', value: 12.0 },
  { name: 'Fuel low', pid: 0x2f, op: 'below', value: 10 },
  { name: 'High revs', pid: 0x0c, op: 'above', value: 6000 },
];

/** Per rule, between readings. */
export interface RuleState {
  /** When the reading first went past the limit in the current stretch; null when it is not past. */
  since: number | null;
  firing: boolean;
}
export const IDLE: RuleState = { since: null, firing: false };

export const breaches = (rule: AlertRule, v: number) => (rule.op === 'above' ? v > rule.value : v < rule.value);

/**
 * How far back past the limit a reading must come before a firing alert clears, so a value
 * sitting right on the limit does not set it off and on every second: 2% of the limit, and at
 * least one step of what the sensor can show.
 */
export function margin(rule: AlertRule): number {
  const def = PIDS.get(rule.pid);
  const step = def ? 10 ** -def.decimals : 1;
  return Math.max(Math.abs(rule.value) * 0.02, step);
}

export const clears = (rule: AlertRule, v: number) =>
  rule.op === 'above' ? v <= rule.value - margin(rule) : v >= rule.value + margin(rule);

/**
 * One reading for one rule. A missing reading (the car did not answer) tells nothing: a firing
 * alert stays on, and a stretch past the limit starts again.
 */
export function stepRule(rule: AlertRule, s: RuleState, v: number | null, at: number): { state: RuleState; event: 'fired' | 'cleared' | null } {
  if (v == null) return { state: s.firing ? s : IDLE, event: null };
  if (s.firing) return clears(rule, v) ? { state: IDLE, event: 'cleared' } : { state: s, event: null };
  if (!breaches(rule, v)) return { state: IDLE, event: null };
  const since = s.since ?? at;
  return at - since >= HOLD_MS ? { state: { since, firing: true }, event: 'fired' } : { state: { since, firing: false }, event: null };
}

/** One entry in the alert log. */
export interface AlertEvent {
  id: string;
  ruleId: string;
  pid: number;
  op: AlertOp;
  /** The limit when it fired (metric), so editing the rule later does not rewrite the log. */
  limit: number;
  at: number;
  /** The furthest past the limit while it was on. */
  peak: number;
  clearedAt: number | null;
  vehicleId?: string;
}

export interface CycleResult {
  states: Record<string, RuleState>;
  events: AlertEvent[];
  fired: AlertRule[];
}

/** Steps every enabled rule with one cycle of readings, and keeps the log in step. Newest event first. */
export function stepAll(
  rules: readonly AlertRule[],
  states: Readonly<Record<string, RuleState>>,
  events: readonly AlertEvent[],
  values: Readonly<Record<number, number | null>>,
  at: number,
  vehicleId?: string,
): CycleResult {
  const next: Record<string, RuleState> = {};
  let log = [...events];
  const fired: AlertRule[] = [];
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const v = values[rule.pid] ?? null;
    const { state, event } = stepRule(rule, states[rule.id] ?? IDLE, v, at);
    next[rule.id] = state;
    const open = log.findIndex((e) => e.ruleId === rule.id && e.clearedAt == null);
    if (event === 'fired' && v != null) {
      fired.push(rule);
      log.unshift({ id: `${at}-${rule.id}`, ruleId: rule.id, pid: rule.pid, op: rule.op, limit: rule.value, at, peak: v, clearedAt: null, vehicleId });
    } else if (open >= 0) {
      const e = log[open];
      if (event === 'cleared') log[open] = { ...e, clearedAt: at };
      else if (v != null && (e.op === 'above' ? v > e.peak : v < e.peak)) log[open] = { ...e, peak: v };
    }
  }
  // A rule switched off or deleted while it was on: its alert ends now.
  log = log.map((e) => (e.clearedAt == null && !(e.ruleId in next) ? { ...e, clearedAt: at } : e));
  if (log.length > MAX_EVENTS) log = log.slice(0, MAX_EVENTS);
  return { states: next, events: log, fired };
}

/** Closes every open event, as when the car is disconnected and nothing more can be known. */
export function closeAll(events: readonly AlertEvent[], at: number): AlertEvent[] {
  return events.some((e) => e.clearedAt == null) ? events.map((e) => (e.clearedAt == null ? { ...e, clearedAt: at } : e)) : [...events];
}

/** The sensors the watcher has to read: one per enabled rule, each once. */
export const watchedPids = (rules: readonly AlertRule[]) => [...new Set(rules.filter((r) => r.enabled).map((r) => r.pid))];

/** "Coolant above 105 °C", in the chosen units. */
export function describeRule(rule: Pick<AlertRule, 'pid' | 'op' | 'value'>, u: Units): string {
  const def = PIDS.get(rule.pid);
  if (!def) return 'Unknown sensor';
  const d = display(def, rule.value, u);
  return `${def.short} ${rule.op} ${d.text} ${d.unit}`;
}

/** The limit as the field shows it: in the chosen units, rounded to what the sensor can show. */
export function limitText(def: PidDef, value: number, u: Units): string {
  const x = toUnits(def, value, u);
  const decimals = Math.max(def.decimals, def.unit === 'kPa' && u.pressure === 'bar' ? 2 : def.unit === 'kPa' && u.pressure === 'psi' ? 1 : 0);
  return String(Number(x.toFixed(decimals)));
}

/**
 * Reads the limit typed in the chosen units and checks it against the sensor's range. Returns
 * the metric value, or a sentence saying what is wrong.
 */
export function parseLimit(def: PidDef, text: string, u: Units): { value: number } | { error: string } {
  const t = text.trim().replace(',', '.');
  if (!/^-?\d{1,6}(\.\d{1,3})?$/.test(t)) return { error: 'Type a number, such as 105.' };
  const value = fromUnits(def, Number(t), u);
  if (value < def.min || value > def.max) {
    const lo = display(def, def.min, u).text, hi = display(def, def.max, u).text;
    return { error: `The car reports this between ${lo} and ${hi} ${unitFor(def, u)}.` };
  }
  return { value };
}

/** "4 min", "35 s" or "still on". */
export function durationText(e: AlertEvent): string {
  if (e.clearedAt == null) return 'still on';
  const s = Math.max(1, Math.round((e.clearedAt - e.at) / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** "Coolant above 105 °C" and "Reached 112 °C", for the banner and the log. */
export function eventText(e: AlertEvent, u: Units): { title: string; detail: string } {
  const def = PIDS.get(e.pid);
  const peak = def ? display(def, e.peak, u) : { text: String(e.peak), unit: '' };
  return {
    title: describeRule({ pid: e.pid, op: e.op, value: e.limit }, u),
    detail: `${e.op === 'above' ? 'Reached' : 'Fell to'} ${peak.text} ${peak.unit}`.trim(),
  };
}
