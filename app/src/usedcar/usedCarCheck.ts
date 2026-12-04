// The used-car check: what the engine computer says that a seller might not. Above all, whether
// fault codes were cleared shortly before a viewing, which hides a fault until the car has been
// driven enough for its self-tests to run again. No React and no storage.

import { readinessSummary, type DtcKind, type Readiness } from '../obd/dtc';

export type Tone = 'ok' | 'warn' | 'bad' | 'unknown';

export interface Flag {
  tone: Tone;
  title: string;
  detail: string;
}

export interface UsedCarInput {
  /** The VIN the engine computer reports, and the one on the papers if typed. */
  vin: string | null;
  paperVin: string | null;
  codes: Record<DtcKind, string[]>;
  readiness: Readiness | null;
  /** PID 31, 30 and 4E: distance, warm-ups and minutes since the codes were last cleared. */
  kmSinceClear: number | null;
  warmupsSinceClear: number | null;
  minutesSinceClear: number | null;
  /** PID 21 and 4D: distance and minutes driven with the warning light on. */
  kmWithLight: number | null;
  minutesWithLight: number | null;
  voltage: number | null;
  rpm: number | null;
}

/** Codes cleared within this much driving: very likely before the viewing. */
export const RECENT_KM = 200;
export const RECENT_WARMUPS = 10;
/** Within this much: worth asking about. */
export const FAIRLY_RECENT_KM = 1000;
export const FAIRLY_RECENT_WARMUPS = 40;

/** Normalises a typed VIN: capitals, no spaces or dashes. Null if it cannot be one. */
export function cleanVin(text: string): string | null {
  const v = text.toUpperCase().replace(/[\s-]/g, '');
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(v) ? v : null;
}

/**
 * The check digit in position 9, used on VINs for North America (they start with 1-5). Other
 * markets do not have to use it, so a mismatch there means nothing. Null when it does not apply.
 */
export function vinCheckDigitOk(vin: string): boolean | null {
  if (!/^[1-5]/.test(vin)) return null;
  const value = (c: string) => {
    if (/\d/.test(c)) return Number(c);
    return { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 }[c] ?? 0;
  };
  const weights = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
  const sum = [...vin].reduce((a, c, i) => a + value(c) * weights[i], 0);
  const r = sum % 11;
  return vin[8] === (r === 10 ? 'X' : String(r));
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

function sinceClearText(i: UsedCarInput, km: (n: number) => string): string {
  const parts: string[] = [];
  if (i.kmSinceClear != null) parts.push(km(i.kmSinceClear));
  if (i.warmupsSinceClear != null) parts.push(plural(i.warmupsSinceClear, 'warm-up'));
  if (i.minutesSinceClear != null) parts.push(i.minutesSinceClear < 120 ? plural(i.minutesSinceClear, 'minute') : plural(Math.round(i.minutesSinceClear / 60), 'hour') + ' of running');
  return parts.join(', ');
}

/**
 * Every finding, worst first. `km` writes a distance in the user's units, so the logic stays in
 * kilometres.
 */
export function usedCarCheck(i: UsedCarInput, km: (n: number) => string = (n) => `${Math.round(n).toLocaleString('en-US')} km`): Flag[] {
  const flags: Flag[] = [];

  // Identity.
  if (!i.vin) {
    flags.push({ tone: 'unknown', title: 'No VIN from the engine computer', detail: 'Normal on many cars before about 2005. Check the VIN on the windscreen plate and the papers match each other.' });
  } else if (i.paperVin) {
    if (i.paperVin === i.vin) flags.push({ tone: 'ok', title: 'VIN matches the papers', detail: i.vin });
    else flags.push({ tone: 'bad', title: 'VIN does not match the papers', detail: `The car reports ${i.vin}; the papers say ${i.paperVin}. The engine computer may have been swapped, or the papers belong to another car. Ask before going any further.` });
  }
  if (i.vin && vinCheckDigitOk(i.vin) === false) {
    flags.push({ tone: 'warn', title: 'VIN check digit is wrong', detail: 'A North American VIN with a wrong check digit can mean an altered or retyped VIN. Compare it with the plate.' });
  }

  // Cleared codes.
  const known = i.kmSinceClear != null || i.warmupsSinceClear != null;
  const recent = (i.kmSinceClear != null && i.kmSinceClear < RECENT_KM) || (i.warmupsSinceClear != null && i.warmupsSinceClear < RECENT_WARMUPS);
  const fairly = (i.kmSinceClear != null && i.kmSinceClear < FAIRLY_RECENT_KM) || (i.warmupsSinceClear != null && i.warmupsSinceClear < FAIRLY_RECENT_WARMUPS);
  if (!known) {
    flags.push({ tone: 'unknown', title: 'When codes were last cleared: not reported', detail: 'This car does not report it, so a recent clearing cannot be ruled out. The self-tests below are the next best sign.' });
  } else if (recent) {
    flags.push({ tone: 'bad', title: 'Fault codes were cleared recently', detail: `Only ${sinceClearText(i, km)} since. Clearing codes, or disconnecting the battery, hides faults until the car has been driven for a while. Ask why it was done, and check again after a week of driving if you can.` });
  } else if (fairly) {
    flags.push({ tone: 'warn', title: 'Fault codes were cleared fairly recently', detail: `${sinceClearText(i, km)} since. Could be a garage visit or a battery change; worth asking about.` });
  } else {
    flags.push({ tone: 'ok', title: 'No recent clearing of fault codes', detail: `${sinceClearText(i, km)} since they were last cleared.` });
  }

  // The warning light, now and before.
  const stored = new Set([...i.codes.stored, ...i.codes.permanent]);
  if (i.readiness?.milOn) flags.push({ tone: 'bad', title: 'Check engine light is on', detail: 'There is an active fault the engine computer considers serious enough to tell the driver.' });
  const lightKm = i.kmWithLight ?? 0, lightMin = i.minutesWithLight ?? 0;
  if (!i.readiness?.milOn && (lightKm > 0 || lightMin > 0)) {
    flags.push({ tone: 'warn', title: 'The check engine light was on earlier', detail: `It was on for ${lightKm > 0 ? km(lightKm) : plural(lightMin, 'minute')} and has gone out by itself since. Ask what it was.` });
  }

  // Codes.
  const permanentOnly = i.codes.permanent.filter((c) => !i.codes.stored.includes(c));
  if (permanentOnly.length) {
    flags.push({ tone: 'bad', title: `Permanent code${permanentOnly.length > 1 ? 's' : ''} ${permanentOnly.join(', ')}`, detail: 'Permanent codes cannot be cleared with a scanner: they stay until the car has checked the fault is fixed. Left over after clearing, they show a fault that was there recently.' });
  }
  if (i.codes.stored.length) flags.push({ tone: 'bad', title: `Stored fault code${i.codes.stored.length > 1 ? 's' : ''}: ${i.codes.stored.join(', ')}`, detail: 'Open them in the Codes tab for what they mean, and get a price for the repair before agreeing one for the car.' });
  const pendingOnly = i.codes.pending.filter((c) => !stored.has(c));
  if (pendingOnly.length) flags.push({ tone: 'warn', title: `Pending code${pendingOnly.length > 1 ? 's' : ''}: ${pendingOnly.join(', ')}`, detail: 'Seen once and not yet confirmed: a fault that may be on its way.' });
  if (!stored.size && !i.codes.pending.length && !i.readiness?.milOn) flags.push({ tone: 'ok', title: 'No fault codes', detail: 'No stored, pending or permanent codes.' });

  // Self-tests.
  if (i.readiness) {
    const { ready, total } = readinessSummary(i.readiness);
    const left = total - ready;
    if (!total) flags.push({ tone: 'unknown', title: 'Self-tests not reported', detail: 'This car does not report its self-tests.' });
    else if (left >= 2) flags.push({ tone: 'warn', title: `${left} of ${total} self-tests not finished`, detail: 'They reset when codes are cleared or the battery is disconnected and need a few days of mixed driving to finish. Many unfinished ones on a car said to be in daily use do not add up.' });
    else if (left === 1) flags.push({ tone: 'ok', title: `Self-tests ${ready} of ${total} finished`, detail: 'One still to finish, which is common (often the evaporative system). Most inspections allow it.' });
    else flags.push({ tone: 'ok', title: `All ${total} self-tests finished`, detail: 'The car has been driven normally since any clearing.' });
  }

  // Battery and charging.
  if (i.voltage != null) {
    const v = i.voltage.toFixed(1);
    if ((i.rpm ?? 0) > 400) {
      if (i.voltage < 13.2 || i.voltage > 15) flags.push({ tone: 'warn', title: `Charging ${v} V`, detail: 'Outside 13.2-15 V with the engine running: have the alternator checked, or run the battery test.' });
      else flags.push({ tone: 'ok', title: `Charging ${v} V`, detail: 'The alternator is charging normally.' });
    } else if (i.voltage < 12.2) flags.push({ tone: 'warn', title: `Battery ${v} V`, detail: 'Low with the engine off: the battery may be old, or the car has stood for a long time.' });
    else flags.push({ tone: 'ok', title: `Battery ${v} V`, detail: 'Healthy with the engine off.' });
  }

  const order: Record<Tone, number> = { bad: 0, warn: 1, unknown: 2, ok: 3 };
  return flags.sort((a, b) => order[a.tone] - order[b.tone]);
}

export function verdict(flags: readonly Flag[]): { tone: 'ok' | 'warn' | 'bad'; title: string; detail: string } {
  if (flags.some((f) => f.tone === 'bad')) return { tone: 'bad', title: 'Ask questions before buying', detail: 'The car reports something a buyer should know about. Each point below says what to ask.' };
  if (flags.some((f) => f.tone === 'warn')) return { tone: 'warn', title: 'A few things to ask about', detail: 'Nothing serious, but worth a question or two.' };
  return { tone: 'ok', title: 'No red flags from the electronics', detail: 'The engine computer has nothing to hide. Still have the car looked at: see below.' };
}

/** What an OBD check cannot see, said every time. */
export const CANNOT_SEE = 'The engine computer cannot show rust, accident damage, worn suspension, brakes or tyres, or whether the odometer was wound back. Have the car inspected and check its service history.';
