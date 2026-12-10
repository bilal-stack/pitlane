// Custom sensors: readings the standard OBD list does not have (gearbox temperature, DPF soot,
// oil level...), entered by the driver as a code, an optional ECU address and a formula. Pure:
// validation, the commands to send, and how to read the answer.
import type { ProtocolKind } from '../obd/parse';
import { compile, type Compiled } from './formula';

/** 01 = standard OBD, 21 = older Toyota/Kia style, 22 = manufacturer data (UDS). */
export const CUSTOM_MODES = ['01', '21', '22'] as const;
export type CustomMode = (typeof CUSTOM_MODES)[number];

export interface CustomSensor {
  id: string;
  name: string;
  mode: CustomMode;
  /** Hex: two digits for 01 and 21, four for 22. */
  pid: string;
  /** The ECU to ask, as written in forum lists (7E0 engine, 7E1 gearbox); '' asks every ECU. */
  header: string;
  formula: string;
  unit: string;
}

export type SensorDraft = Omit<CustomSensor, 'id'>;
export type SensorErrors = Partial<Record<keyof SensorDraft, string>>;

const clean = (s: string) => s.replace(/\s/g, '').toUpperCase();

/** Tidies what was typed: hex upper-case without spaces. */
export const normalise = (d: SensorDraft): SensorDraft => ({ ...d, name: d.name.trim(), pid: clean(d.pid), header: clean(d.header), formula: d.formula.trim(), unit: d.unit.trim() });

export function validate(input: SensorDraft): SensorErrors {
  const d = normalise(input);
  const e: SensorErrors = {};
  if (!d.name) e.name = 'Give it a name.';
  else if (d.name.length > 40) e.name = 'Keep the name under 40 characters.';
  const digits = d.mode === '22' ? 4 : 2;
  if (!new RegExp(`^[0-9A-F]{${digits}}$`).test(d.pid)) e.pid = `${digits} hex digits for mode ${d.mode}, e.g. ${d.mode === '22' ? '1940' : '5C'}.`;
  if (d.header && !/^([0-9A-F]{3}|[0-9A-F]{8})$/.test(d.header)) e.header = 'Three hex digits (7E0) or eight (18DA10F1), or leave it empty.';
  const f = compile(d.formula);
  if (!f.ok) e.formula = f.error;
  if (d.unit.length > 10) e.unit = 'Keep the unit short, e.g. °C or %.';
  return e;
}

export const command = (s: Pick<CustomSensor, 'mode' | 'pid'>) => s.mode + clean(s.pid);

/** A header of the right length for the protocol: 3 digits on 11-bit CAN, 8 on 29-bit. */
export function headerFits(header: string, kind: ProtocolKind): boolean {
  if (!header) return true;
  return kind === 'can11' ? header.length === 3 : kind === 'can29' ? header.length === 8 : false;
}

/** Where the answer comes from: 7E0 is answered by 7E8; 18DA10F1 by 18DAF110. */
export function replyAddress(header: string, kind: ProtocolKind): string | null {
  if (!header) return null;
  if (kind === 'can11') return (parseInt(header, 16) + 8).toString(16).toUpperCase().padStart(3, '0');
  if (kind === 'can29') return header.slice(0, 4) + header.slice(6, 8) + header.slice(4, 6);
  return null;
}

/** The standard OBD request address to go back to after asking one ECU. */
export const DEFAULT_HEADER: Partial<Record<ProtocolKind, string>> = { can11: '7DF', can29: '18DB33F1' };

const REFUSALS: Record<number, string> = {
  0x11: 'This ECU does not answer that mode.',
  0x12: 'This ECU does not know that code.',
  0x13: 'The request was the wrong length.',
  0x22: 'Not now: the engine may need to be running, or stopped.',
  0x31: 'This ECU does not have that code.',
  0x33: 'Locked: this reading needs dealer access.',
  0x7f: 'Not in this mode: it may need a diagnostic session.',
};

export type Reading =
  | { kind: 'value'; value: number; bytes: number[] }
  | { kind: 'refused'; reason: string }
  | { kind: 'none'; reason: string };

/**
 * Reads one answer (payload from the service byte on, as parseResponse gives it). Only an answer
 * to this exact request counts: the echo of the mode and every PID byte must match.
 */
export function readAnswer(s: Pick<CustomSensor, 'mode' | 'pid'>, f: Compiled, payload: number[] | null): Reading {
  if (!payload || !payload.length) return { kind: 'none', reason: 'No answer.' };
  const mode = parseInt(s.mode, 16);
  if (payload[0] === 0x7f) {
    if (payload[1] !== mode) return { kind: 'none', reason: 'The answer was for another request.' };
    return { kind: 'refused', reason: REFUSALS[payload[2]] ?? `Refused (code ${payload[2]?.toString(16).toUpperCase() ?? '?'}).` };
  }
  const pid = clean(s.pid).match(/../g)!.map((x) => parseInt(x, 16));
  if (payload[0] !== mode + 0x40 || pid.some((b, i) => payload[1 + i] !== b)) return { kind: 'none', reason: 'The answer was for another request.' };
  const data = payload.slice(1 + pid.length);
  const v = f.run(data);
  if (v == null) return { kind: 'none', reason: data.length < f.bytes ? `The answer has ${data.length} byte${data.length === 1 ? '' : 's'}; the formula needs ${f.bytes}.` : 'The formula gives no number for this answer.' };
  return { kind: 'value', value: v, bytes: data };
}

/** Shows a value with sensible decimals: none for big numbers, up to two for small ones. */
export function formatCustom(v: number): string {
  const a = Math.abs(v);
  const d = a >= 100 ? 0 : a >= 10 ? 1 : 2;
  return String(Number(v.toFixed(d)));
}

/** Ready-made examples, to show the shape. Every car differs: these are not promises. */
export const EXAMPLES: SensorDraft[] = [
  { name: 'Engine oil temperature', mode: '01', pid: '5C', header: '', formula: 'A-40', unit: '°C' },
  { name: 'Fuel rail pressure', mode: '01', pid: '23', header: '', formula: '(A*256+B)*10', unit: 'kPa' },
];
