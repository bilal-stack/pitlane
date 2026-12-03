import type { ProtocolKind } from './parse';

export type DtcKind = 'stored' | 'pending' | 'permanent';

/** Mode that reads each kind, and the service byte its answer starts with. */
export const DTC_MODES: Record<DtcKind, { mode: string; reply: number }> = {
  stored: { mode: '03', reply: 0x43 },
  pending: { mode: '07', reply: 0x47 },
  permanent: { mode: '0A', reply: 0x4a },
};

const LETTERS = ['P', 'C', 'B', 'U'];

/** Two bytes → "P0171". Top two bits pick the system, the rest are four hex digits. */
export function decodeDtc(a: number, b: number): string {
  const letter = LETTERS[a >> 6];
  const d1 = (a >> 4) & 0x03;
  const rest = (((a & 0x0f) << 8) | b).toString(16).toUpperCase().padStart(3, '0');
  return `${letter}${d1}${rest}`;
}

/**
 * Codes from a mode 03/07/0A answer. On CAN the byte after the service byte is the
 * count; on older protocols there is none and frames are padded with 00 00.
 */
export function parseDtcs(payload: number[] | null, reply: number, kind: ProtocolKind): string[] {
  if (!payload || payload[0] !== reply) return [];
  let body: number[];
  if (kind === 'legacy') {
    // Each legacy frame is the service byte plus three codes (6 bytes); frames arrive concatenated.
    body = [];
    for (let i = 0; i < payload.length; i += 7) body.push(...payload.slice(i + 1, i + 7));
  } else {
    body = payload.slice(2);
  }
  const codes: string[] = [];
  for (let i = 0; i + 1 < body.length; i += 2) {
    const [a, b] = [body[i], body[i + 1]];
    if (a === 0 && b === 0) continue;
    const code = decodeDtc(a, b);
    if (!codes.includes(code)) codes.push(code);
  }
  return codes;
}

// ---------- readiness (mode 01 PID 01) ----------

export type MonitorState = 'complete' | 'incomplete' | 'unsupported';
export interface Readiness {
  milOn: boolean;
  dtcCount: number;
  diesel: boolean;
  monitors: { name: string; state: MonitorState }[];
}

const SPARK = ['Catalyst', 'Heated catalyst', 'Evaporative system', 'Secondary air', 'A/C refrigerant', 'O2 sensor', 'O2 sensor heater', 'EGR / VVT'];
const DIESEL = ['NMHC catalyst', 'NOx / SCR', '', 'Boost pressure', '', 'Exhaust gas sensor', 'PM filter', 'EGR / VVT'];

export function parseReadiness(payload: number[] | null): Readiness | null {
  if (!payload || payload[0] !== 0x41 || payload[1] !== 0x01 || payload.length < 6) return null;
  const [a, b, c, d] = payload.slice(2, 6);
  const state = (supported: boolean, incomplete: boolean): MonitorState =>
    !supported ? 'unsupported' : incomplete ? 'incomplete' : 'complete';
  const diesel = (b & 0x08) !== 0;
  const monitors = [
    { name: 'Misfire', state: state(!!(b & 0x01), !!(b & 0x10)) },
    { name: 'Fuel system', state: state(!!(b & 0x02), !!(b & 0x20)) },
    { name: 'Components', state: state(!!(b & 0x04), !!(b & 0x40)) },
  ];
  (diesel ? DIESEL : SPARK).forEach((name, i) => {
    if (!name || name === 'A/C refrigerant') return; // A/C was dropped from the standard
    monitors.push({ name, state: state(!!(c & (1 << i)), !!(d & (1 << i))) });
  });
  return { milOn: (a & 0x80) !== 0, dtcCount: a & 0x7f, diesel, monitors };
}

/** Ready for inspection: every supported monitor complete (some regions allow one incomplete). */
export function readinessSummary(r: Readiness): { ready: number; total: number } {
  const supported = r.monitors.filter((m) => m.state !== 'unsupported');
  return { ready: supported.filter((m) => m.state === 'complete').length, total: supported.length };
}

// ---------- VIN (mode 09 PID 02) ----------

/** The VIN is the last 17 printable characters; framing bytes differ by protocol. */
export function parseVin(payload: number[] | null): string | null {
  if (!payload || payload[0] !== 0x49 || payload[1] !== 0x02) return null;
  const chars = payload.slice(2).filter((c) => c >= 0x30 && c <= 0x5a).map((c) => String.fromCharCode(c)).join('');
  const vin = chars.slice(-17);
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(vin) ? vin : null;
}

/** Model year from VIN position 10 (the 30-year cycle is resolved to the most recent past year). */
export function vinYear(vin: string, now = new Date().getFullYear()): number | null {
  const codes = 'ABCDEFGHJKLMNPRSTVWXY123456789';
  const i = codes.indexOf(vin[9]);
  if (i < 0) return null;
  let year = 1980 + i;
  while (year + 30 <= now + 1) year += 30;
  return year;
}

const WMI: Record<string, string> = {
  WVW: 'Volkswagen', WV1: 'Volkswagen', WV2: 'Volkswagen', WAU: 'Audi', WBA: 'BMW', WBS: 'BMW M', WDD: 'Mercedes-Benz',
  WDB: 'Mercedes-Benz', WME: 'smart', VF1: 'Renault', VF3: 'Peugeot', VF7: 'Citroën', ZFA: 'Fiat', TMB: 'Škoda',
  VSS: 'SEAT', YV1: 'Volvo', JTD: 'Toyota', JT2: 'Toyota', SB1: 'Toyota', JHM: 'Honda', SHH: 'Honda', JN1: 'Nissan',
  SJN: 'Nissan', KMH: 'Hyundai', TMA: 'Hyundai', KNA: 'Kia', U5Y: 'Kia', WF0: 'Ford', '1FA': 'Ford', '1FT': 'Ford',
  W0L: 'Opel', JMZ: 'Mazda', JS2: 'Suzuki', TSM: 'Suzuki', '1G1': 'Chevrolet', '5YJ': 'Tesla', SAL: 'Land Rover',
  SAJ: 'Jaguar', JF1: 'Subaru', JMB: 'Mitsubishi', UU1: 'Dacia', VNK: 'Toyota', NMT: 'Toyota', MAL: 'Hyundai',
};
export const vinMake = (vin: string): string | null => WMI[vin.slice(0, 3)] ?? null;

/** "2016 Volkswagen" from the VIN, or "Your car" when there is none. */
export function carName(vin: string | null): string {
  if (!vin) return 'Your car';
  return [vinYear(vin), vinMake(vin)].filter(Boolean).join(' ') || 'Your car';
}
