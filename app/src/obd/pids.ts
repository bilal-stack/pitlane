// Mode 01 sensors (SAE J1979). Each decoder takes the data bytes A, B, C, D that follow
// "41 <pid>" and returns the value in metric units. Conversion to other units is display-only.

export type Category = 'engine' | 'fuel' | 'air' | 'o2' | 'power' | 'other';

export interface PidDef {
  pid: number;
  name: string;
  short: string;
  unit: string;
  category: Category;
  bytes: number;
  min: number;
  max: number;
  decimals: number;
  decode: (b: number[]) => number;
}

const A = (b: number[]) => b[0];
const AB = (b: number[]) => b[0] * 256 + b[1];
const pct = (b: number[]) => (b[0] * 100) / 255;
const temp = (b: number[]) => b[0] - 40;
const trim = (b: number[]) => (b[0] - 128) * (100 / 128);
const o2volt = (b: number[]) => b[0] / 200;

const defs: PidDef[] = [
  { pid: 0x04, name: 'Engine load', short: 'Load', unit: '%', category: 'engine', bytes: 1, min: 0, max: 100, decimals: 1, decode: pct },
  { pid: 0x05, name: 'Coolant temperature', short: 'Coolant', unit: '°C', category: 'engine', bytes: 1, min: -40, max: 130, decimals: 0, decode: temp },
  { pid: 0x06, name: 'Short term fuel trim B1', short: 'STFT B1', unit: '%', category: 'fuel', bytes: 1, min: -25, max: 25, decimals: 1, decode: trim },
  { pid: 0x07, name: 'Long term fuel trim B1', short: 'LTFT B1', unit: '%', category: 'fuel', bytes: 1, min: -25, max: 25, decimals: 1, decode: trim },
  { pid: 0x08, name: 'Short term fuel trim B2', short: 'STFT B2', unit: '%', category: 'fuel', bytes: 1, min: -25, max: 25, decimals: 1, decode: trim },
  { pid: 0x09, name: 'Long term fuel trim B2', short: 'LTFT B2', unit: '%', category: 'fuel', bytes: 1, min: -25, max: 25, decimals: 1, decode: trim },
  { pid: 0x0a, name: 'Fuel pressure', short: 'Fuel press.', unit: 'kPa', category: 'fuel', bytes: 1, min: 0, max: 765, decimals: 0, decode: (b) => b[0] * 3 },
  { pid: 0x0b, name: 'Intake manifold pressure', short: 'MAP', unit: 'kPa', category: 'air', bytes: 1, min: 0, max: 255, decimals: 0, decode: A },
  { pid: 0x0c, name: 'Engine RPM', short: 'RPM', unit: 'rpm', category: 'engine', bytes: 2, min: 0, max: 8000, decimals: 0, decode: (b) => AB(b) / 4 },
  { pid: 0x0d, name: 'Vehicle speed', short: 'Speed', unit: 'km/h', category: 'engine', bytes: 1, min: 0, max: 255, decimals: 0, decode: A },
  { pid: 0x0e, name: 'Timing advance', short: 'Timing', unit: '°', category: 'engine', bytes: 1, min: -64, max: 64, decimals: 1, decode: (b) => b[0] / 2 - 64 },
  { pid: 0x0f, name: 'Intake air temperature', short: 'Intake air', unit: '°C', category: 'air', bytes: 1, min: -40, max: 100, decimals: 0, decode: temp },
  { pid: 0x10, name: 'MAF air flow', short: 'MAF', unit: 'g/s', category: 'air', bytes: 2, min: 0, max: 300, decimals: 2, decode: (b) => AB(b) / 100 },
  { pid: 0x11, name: 'Throttle position', short: 'Throttle', unit: '%', category: 'air', bytes: 1, min: 0, max: 100, decimals: 1, decode: pct },
  ...[0x14, 0x15, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x1b].map((pid, i): PidDef => ({
    pid, name: `O2 sensor B${i < 4 ? 1 : 2}S${(i % 4) + 1}`, short: `O2 B${i < 4 ? 1 : 2}S${(i % 4) + 1}`, unit: 'V',
    category: 'o2', bytes: 2, min: 0, max: 1.275, decimals: 2, decode: o2volt,
  })),
  { pid: 0x1f, name: 'Run time since start', short: 'Run time', unit: 's', category: 'other', bytes: 2, min: 0, max: 65535, decimals: 0, decode: AB },
  { pid: 0x21, name: 'Distance with check engine light on', short: 'Dist. MIL', unit: 'km', category: 'other', bytes: 2, min: 0, max: 65535, decimals: 0, decode: AB },
  { pid: 0x2f, name: 'Fuel level', short: 'Fuel', unit: '%', category: 'fuel', bytes: 1, min: 0, max: 100, decimals: 0, decode: pct },
  { pid: 0x30, name: 'Warm-ups since codes cleared', short: 'Warm-ups', unit: '', category: 'other', bytes: 1, min: 0, max: 255, decimals: 0, decode: A },
  { pid: 0x31, name: 'Distance since codes cleared', short: 'Dist. cleared', unit: 'km', category: 'other', bytes: 2, min: 0, max: 65535, decimals: 0, decode: AB },
  { pid: 0x33, name: 'Barometric pressure', short: 'Baro', unit: 'kPa', category: 'air', bytes: 1, min: 0, max: 255, decimals: 0, decode: A },
  { pid: 0x42, name: 'Control module voltage', short: 'Battery', unit: 'V', category: 'power', bytes: 2, min: 0, max: 18, decimals: 2, decode: (b) => AB(b) / 1000 },
  { pid: 0x43, name: 'Absolute load', short: 'Abs. load', unit: '%', category: 'engine', bytes: 2, min: 0, max: 400, decimals: 1, decode: (b) => (AB(b) * 100) / 255 },
  { pid: 0x46, name: 'Ambient air temperature', short: 'Ambient', unit: '°C', category: 'air', bytes: 1, min: -40, max: 60, decimals: 0, decode: temp },
  { pid: 0x4d, name: 'Time with check engine light on', short: 'Time MIL', unit: 'min', category: 'other', bytes: 2, min: 0, max: 65535, decimals: 0, decode: AB },
  { pid: 0x4e, name: 'Time since codes cleared', short: 'Time cleared', unit: 'min', category: 'other', bytes: 2, min: 0, max: 65535, decimals: 0, decode: AB },
  { pid: 0x5c, name: 'Engine oil temperature', short: 'Oil temp', unit: '°C', category: 'engine', bytes: 1, min: -40, max: 160, decimals: 0, decode: temp },
  { pid: 0x5e, name: 'Engine fuel rate', short: 'Fuel rate', unit: 'L/h', category: 'fuel', bytes: 2, min: 0, max: 50, decimals: 2, decode: (b) => AB(b) / 20 },
];

export const PIDS: ReadonlyMap<number, PidDef> = new Map(defs.map((d) => [d.pid, d]));

export const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');

/**
 * Decodes a mode 01 payload ("41 pid A B ..."). Returns null when the payload is for
 * another PID or too short — a short answer must never read as a value.
 */
export function decodePid(pid: number, payload: number[] | null): number | null {
  const def = PIDS.get(pid);
  if (!def || !payload || payload[0] !== 0x41 || payload[1] !== pid) return null;
  const data = payload.slice(2);
  if (data.length < def.bytes) return null;
  return def.decode(data);
}

/**
 * Supported PIDs from the 0x00/0x20/0x40... bitmask answers. Bit 7 of A is PID base+1.
 * Returns the set and whether the next range (base+0x20) is supported.
 */
export function supportedFromBitmask(base: number, payload: number[] | null): { pids: number[]; more: boolean } {
  if (!payload || payload[0] !== 0x41 || payload[1] !== base || payload.length < 6) return { pids: [], more: false };
  const pids: number[] = [];
  for (let i = 0; i < 32; i++) {
    const byte = payload[2 + (i >> 3)];
    if (byte & (0x80 >> (i & 7))) pids.push(base + i + 1);
  }
  const next = base + 0x20;
  return { pids: pids.filter((p) => p !== next), more: pids.includes(next) };
}

/** Formats a value with the PID's own decimals; signed for fuel trims. */
export function formatValue(def: PidDef, v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—';
  const s = v.toLocaleString('en-US', { minimumFractionDigits: def.decimals, maximumFractionDigits: def.decimals });
  return def.category === 'fuel' && def.unit === '%' && def.min < 0 && v > 0 ? `+${s}` : s;
}
