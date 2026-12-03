import type { DtcKind, Readiness } from '../obd/dtc';
import { readinessSummary } from '../obd/dtc';
import { dtcInfo, type Severity } from '../obd/dtcInfo';

/**
 * The health check behind the report: a 0-100 score and the findings it came from.
 * The score is a summary for people, not a diagnosis, so every point taken off is
 * listed as a finding the reader can see and check.
 */

export interface HealthInput {
  codes: Record<DtcKind, string[]>;
  readiness: Readiness | null;
  /** Adapter-measured battery voltage. */
  voltage: number | null;
  /** Engine speed at the time, to tell charging voltage from resting voltage. */
  rpm: number | null;
  coolant: number | null;
}

export type Tone = 'ok' | 'warn' | 'bad';
export interface Finding { tone: Tone; title: string; detail: string; points: number }
export interface HealthResult { score: number; grade: 'Good' | 'Fair' | 'Needs attention'; findings: Finding[] }

const CODE_POINTS: Record<Severity, number> = { serious: 25, moderate: 12, low: 5 };

export function healthCheck(h: HealthInput): HealthResult {
  const findings: Finding[] = [];
  const add = (tone: Tone, title: string, detail: string, points = 0) => findings.push({ tone, title, detail, points });

  if (h.readiness?.milOn) add('bad', 'Check engine light is on', 'The car has switched its warning light on.', 20);

  // A code can be stored and permanent at once; it counts once, at its worst list.
  const stored = new Set([...h.codes.stored, ...h.codes.permanent]);
  for (const code of stored) {
    const i = dtcInfo(code);
    add(i.severity === 'serious' ? 'bad' : 'warn', `${code} · ${i.title}`, `Stored fault, ${i.severity}.`, CODE_POINTS[i.severity]);
  }
  for (const code of h.codes.pending.filter((c) => !stored.has(c))) {
    const i = dtcInfo(code);
    add('warn', `${code} · ${i.title}`, 'Pending: seen once, not yet confirmed.', Math.round(CODE_POINTS[i.severity] / 2));
  }
  if (!stored.size && !h.codes.pending.length) add('ok', 'No fault codes', 'No stored, pending or permanent codes.');

  if (h.readiness) {
    const { ready, total } = readinessSummary(h.readiness);
    if (total && ready < total) add('warn', `Emissions readiness ${ready}/${total}`, 'Some self-tests have not finished. Normal after clearing codes or a battery change; an inspection may fail until they do.', Math.min(15, (total - ready) * 3));
    else if (total) add('ok', `Emissions readiness ${ready}/${total}`, 'Every supported self-test has finished.');
  }

  if (h.voltage != null) {
    const v = h.voltage.toFixed(1);
    const running = (h.rpm ?? 0) > 400;
    if (running) {
      if (h.voltage < 13.2) add('bad', `Charging ${v} V`, 'Below 13.2 V with the engine running: the alternator may not be charging.', 15);
      else if (h.voltage > 15) add('bad', `Charging ${v} V`, 'Above 15 V: the regulator may be overcharging the battery.', 15);
      else add('ok', `Charging ${v} V`, 'The alternator is charging normally.');
    } else if (h.voltage < 11.8) add('bad', `Battery ${v} V`, 'Very low with the engine off: the battery is flat or failing.', 20);
    else if (h.voltage < 12.2) add('warn', `Battery ${v} V`, 'Low with the engine off: charge it and have it tested.', 10);
    else add('ok', `Battery ${v} V`, 'Healthy with the engine off.');
  }

  if (h.coolant != null) {
    if (h.coolant >= 110) add('bad', `Coolant ${Math.round(h.coolant)} °C`, 'Running hot. Stop and let it cool; check the coolant level.', 20);
    else if (h.coolant >= 70) add('ok', `Coolant ${Math.round(h.coolant)} °C`, 'Normal operating temperature.');
  }

  const score = Math.max(0, Math.min(100, 100 - findings.reduce((n, f) => n + f.points, 0)));
  const order: Record<Tone, number> = { bad: 0, warn: 1, ok: 2 };
  findings.sort((a, b) => order[a.tone] - order[b.tone]);
  return { score, grade: score >= 85 ? 'Good' : score >= 60 ? 'Fair' : 'Needs attention', findings };
}
