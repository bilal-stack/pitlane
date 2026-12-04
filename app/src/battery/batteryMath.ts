// The battery and charging test: what the voltage at the OBD port says about the battery, the
// starter's pull on it, and the alternator. No React and no storage, so it tests without a car.
//
// Figures are for a 12 V lead-acid battery (flooded, AGM or EFB) at about 20 °C, read at the port,
// which sits a little below the battery's own terminals.

export type Tone = 'ok' | 'warn' | 'bad';

export interface Verdict {
  tone: Tone;
  title: string;
  detail: string;
}

/** Resting voltage to state of charge, from the common lead-acid table. */
const CHARGE_TABLE: [number, number][] = [[11.89, 0], [12.06, 25], [12.24, 50], [12.45, 75], [12.65, 100]];

/** State of charge, 0-100, from the voltage with the engine off. */
export function stateOfCharge(volts: number): number {
  if (volts <= CHARGE_TABLE[0][0]) return 0;
  for (let i = 1; i < CHARGE_TABLE.length; i++) {
    const [v1, p1] = CHARGE_TABLE[i];
    if (volts <= v1) {
      const [v0, p0] = CHARGE_TABLE[i - 1];
      return Math.round(p0 + ((volts - v0) / (v1 - v0)) * (p1 - p0));
    }
  }
  return 100;
}

export function restVerdict(volts: number): Verdict {
  const pct = stateOfCharge(volts);
  const v = volts.toFixed(2);
  if (pct >= 75) return { tone: 'ok', title: `Battery ${v} V · about ${pct}%`, detail: 'Well charged.' };
  if (pct >= 50) {
    return { tone: 'warn', title: `Battery ${v} V · about ${pct}%`, detail: 'Partly charged. A longer drive or a charger will top it up; if it is often this low, have it tested.' };
  }
  return {
    tone: 'bad',
    title: `Battery ${v} V · about ${pct}%`,
    detail: pct > 0 ? 'Low. Charge it before trusting it, then test again; a battery left this low wears out quickly.' : 'Flat or failing. Charge it and have it load-tested.',
  };
}

/** The lowest voltage while the starter turns the engine. */
export function crankVerdict(minVolts: number): Verdict {
  const v = minVolts.toFixed(1);
  if (minVolts >= 10) return { tone: 'ok', title: `Starting ${v} V`, detail: 'The battery held up well while the engine started.' };
  if (minVolts >= 9.6) return { tone: 'warn', title: `Starting ${v} V`, detail: 'The voltage dipped a lot while starting. The battery is getting weak; expect trouble on cold mornings.' };
  return { tone: 'bad', title: `Starting ${v} V`, detail: 'Below 9.6 V while starting: the battery is failing, or a cable or the starter is drawing too much. Have it tested.' };
}

/** With the engine idling. */
export function chargeVerdict(volts: number): Verdict {
  const v = volts.toFixed(1);
  if (volts > 15.2) return { tone: 'bad', title: `Charging ${v} V`, detail: 'Too high: the regulator may be overcharging and cooking the battery.' };
  if (volts > 14.8) return { tone: 'warn', title: `Charging ${v} V`, detail: 'On the high side. Normal for a minute after a cold start; if it stays there, have the regulator checked.' };
  if (volts >= 13.2) return { tone: 'ok', title: `Charging ${v} V`, detail: 'The alternator is charging normally.' };
  if (volts >= 12.8) {
    return { tone: 'warn', title: `Charging ${v} V`, detail: 'Low. Many cars since about 2012 lower the charging voltage on purpose to save fuel, so this can be normal on them; on an older car the alternator may be failing.' };
  }
  return { tone: 'bad', title: `Charging ${v} V`, detail: 'Not charging: the voltage is no higher than a resting battery. Check the alternator and its belt.' };
}

/** With the engine idling and the lights, fan and rear demister on. */
export function loadVerdict(volts: number): Verdict {
  const v = volts.toFixed(1);
  if (volts >= 13.2) return { tone: 'ok', title: `Under load ${v} V`, detail: 'The alternator keeps up with the lights and heater on.' };
  if (volts >= 12.8) return { tone: 'warn', title: `Under load ${v} V`, detail: 'The alternator only just keeps up with everything on. Fine at idle if it rises when you drive.' };
  return { tone: 'bad', title: `Under load ${v} V`, detail: 'The battery is being drained with everything on: the alternator is not keeping up.' };
}

export interface Sample {
  at: number;
  volts: number | null;
  rpm: number | null;
}

/** The engine counts as running from this speed; a starter turns it at about 150-300 rpm. */
export const RUNNING_RPM = 400;
/** Wait this long for the start before giving up. */
export const CRANK_TIMEOUT_MS = 20_000;
/** Keep reading a moment after the engine fires: the lowest voltage can come right at the end. */
export const CRANK_SETTLE_MS = 1_000;

export interface CrankWatch {
  phase: 'waiting' | 'running' | 'done' | 'timeout';
  /** Lowest voltage seen since the watch began. */
  min: number | null;
  /** When the engine first counted as running. */
  firedAt: number | null;
}

export const startCrankWatch = (): CrankWatch => ({ phase: 'waiting', min: null, firedAt: null });

/**
 * One reading while watching the engine start. The lowest voltage from pressing "watch" to just
 * after the engine runs is the starting voltage. Readings come a few times a second, so the true
 * lowest point can fall between two of them: the figure is a guide.
 */
export function stepCrank(w: CrankWatch, s: Sample, startedAt: number): CrankWatch {
  if (w.phase === 'done' || w.phase === 'timeout') return w;
  const min = s.volts == null ? w.min : w.min == null ? s.volts : Math.min(w.min, s.volts);
  if (w.phase === 'waiting') {
    if ((s.rpm ?? 0) >= RUNNING_RPM) return { phase: 'running', min, firedAt: s.at };
    if (s.at - startedAt >= CRANK_TIMEOUT_MS) return { phase: 'timeout', min, firedAt: null };
    return { ...w, min };
  }
  return { phase: s.at - (w.firedAt ?? s.at) >= CRANK_SETTLE_MS ? 'done' : 'running', min, firedAt: w.firedAt };
}

/** The mean of the voltage readings, or null with none. */
export function meanVolts(samples: readonly Sample[]): number | null {
  const v = samples.map((s) => s.volts).filter((x): x is number => x != null);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null;
}

export interface BatteryTest {
  id: string;
  at: number;
  /** Engine off, ignition on. */
  rest: number | null;
  /** Lowest while starting. */
  crank: number | null;
  /** Idling. */
  charging: number | null;
  /** Idling with the lights, fan and demister on. */
  load: number | null;
}

export const MAX_TESTS = 30;

export function verdicts(t: Omit<BatteryTest, 'id' | 'at'>): Verdict[] {
  const out: Verdict[] = [];
  if (t.rest != null) out.push(restVerdict(t.rest));
  if (t.crank != null) out.push(crankVerdict(t.crank));
  if (t.charging != null) out.push(chargeVerdict(t.charging));
  if (t.load != null) out.push(loadVerdict(t.load));
  return out;
}

const RANK: Record<Tone, number> = { ok: 0, warn: 1, bad: 2 };

/** The whole test in one word, from its worst step. */
export function overall(t: Omit<BatteryTest, 'id' | 'at'>): { tone: Tone; title: string } | null {
  const v = verdicts(t);
  if (!v.length) return null;
  const tone = v.reduce<Tone>((w, x) => (RANK[x.tone] > RANK[w] ? x.tone : w), 'ok');
  return { tone, title: tone === 'ok' ? 'Battery and charging look healthy' : tone === 'warn' ? 'Worth keeping an eye on' : 'Needs attention' };
}

/** "12.6 V rest · 10.4 V start · 14.2 V idle" for the history list. */
export function summaryLine(t: BatteryTest): string {
  const parts: string[] = [];
  if (t.rest != null) parts.push(`${t.rest.toFixed(2)} V rest`);
  if (t.crank != null) parts.push(`${t.crank.toFixed(1)} V start`);
  if (t.charging != null) parts.push(`${t.charging.toFixed(1)} V idle`);
  if (t.load != null) parts.push(`${t.load.toFixed(1)} V load`);
  return parts.join(' · ');
}
