/**
 * Mode 06: the results of the car's own on-board monitor tests (SAE J1979, CAN format).
 *
 * A CAN answer is "46" then one 9-byte record per test:
 *   MID  TID  UASID  value(2)  min(2)  max(2)
 * MID says which monitor (O2 sensor, catalyst, EVAP...), TID which test within it, and the
 * unit-and-scaling id (UASID) how to turn the raw 16-bit numbers into units. A test passes
 * when min <= value <= max, which is decided on the RAW numbers, before scaling, so a
 * rounding difference can never flip the verdict.
 *
 * Cars on the older protocols answer Mode 06 in a manufacturer-specific format; those are
 * reported as unsupported rather than guessed at.
 */

export interface Mode06Test {
  mid: number;
  tid: number;
  uasid: number;
  value: number;
  min: number;
  max: number;
  unit: string;
  /** The value of one raw step (0.122 for mV readings, 1 for counts): sets the decimals shown. */
  step: number;
  /** False when the unit id is not one this app knows: the numbers are then raw counts. */
  known: boolean;
  pass: boolean;
}

export interface Mode06Group { mid: number; name: string; tests: Mode06Test[] }

// ---------- Monitor ids ----------

const O2 = (bank: number, sensor: number) => `O2 sensor, bank ${bank} sensor ${sensor}`;

export function midName(mid: number): string {
  if (mid >= 0x01 && mid <= 0x10) return O2(Math.floor((mid - 1) / 4) + 1, ((mid - 1) % 4) + 1);
  if (mid >= 0x21 && mid <= 0x24) return `Catalyst, bank ${mid - 0x20}`;
  if (mid >= 0x31 && mid <= 0x38) return mid === 0x31 ? 'EGR / VVT' : `EGR / VVT ${mid - 0x30}`;
  const fixed: Record<number, string> = {
    0x39: 'EVAP, cap off (0.150")', 0x3a: 'EVAP leak (0.090")', 0x3b: 'EVAP leak (0.040")',
    0x3c: 'EVAP leak (0.020")', 0x3d: 'EVAP purge flow',
    0x61: 'Heated catalyst, bank 1', 0x62: 'Heated catalyst, bank 2',
    0x63: 'Heated catalyst, bank 3', 0x64: 'Heated catalyst, bank 4',
    0x71: 'Secondary air 1', 0x72: 'Secondary air 2', 0x73: 'Secondary air 3', 0x74: 'Secondary air 4',
    0x81: 'Fuel system, bank 1', 0x82: 'Fuel system, bank 2', 0x83: 'Fuel system, bank 3', 0x84: 'Fuel system, bank 4',
    0x85: 'Boost pressure, bank 1', 0x86: 'Boost pressure, bank 2',
    0x90: 'NOx adsorber, bank 1', 0x91: 'NOx adsorber, bank 2',
    0x98: 'NOx catalyst, bank 1', 0x99: 'NOx catalyst, bank 2',
    0xa1: 'Misfire, all cylinders',
    0xb0: 'Particulate filter, bank 1', 0xb1: 'Particulate filter, bank 2',
  };
  if (fixed[mid]) return fixed[mid];
  if (mid >= 0x41 && mid <= 0x50) return `O2 sensor heater, bank ${Math.floor((mid - 0x41) / 4) + 1} sensor ${((mid - 0x41) % 4) + 1}`;
  if (mid >= 0xa2 && mid <= 0xad) return `Misfire, cylinder ${mid - 0xa1}`;
  return `Monitor ${mid.toString(16).toUpperCase().padStart(2, '0')}`;
}

// ---------- Units and scaling (J1979 Appendix E, the common ids) ----------

/** [unit, scale, offset]; the value is raw * scale + offset. Ids 0x80+ read the raw number as signed. */
const UAS: Record<number, [string, number, number]> = {
  0x01: ['', 1, 0], 0x02: ['', 0.1, 0], 0x03: ['', 0.01, 0], 0x04: ['', 0.001, 0],
  0x05: ['', 0.0000305, 0], 0x06: ['', 0.000305, 0],
  0x07: ['rpm', 0.25, 0], 0x08: ['km/h', 0.01, 0], 0x09: ['km/h', 1, 0],
  0x0a: ['mV', 0.122, 0], 0x0b: ['V', 0.001, 0], 0x0c: ['V', 0.01, 0],
  0x0d: ['mA', 0.00390625, 0], 0x0e: ['A', 0.001, 0], 0x0f: ['A', 0.01, 0],
  0x10: ['ms', 1, 0], 0x11: ['ms', 100, 0], 0x12: ['s', 1, 0],
  0x13: ['mΩ', 1, 0], 0x14: ['Ω', 1, 0], 0x15: ['kΩ', 1, 0],
  0x16: ['°C', 0.1, -40], 0x17: ['kPa', 0.01, 0], 0x18: ['kPa', 0.0117, 0], 0x19: ['kPa', 0.079, 0],
  0x1a: ['kPa', 1, 0], 0x1b: ['kPa', 10, 0], 0x1c: ['°', 0.01, 0], 0x1d: ['°', 0.5, 0],
  0x1e: ['λ', 0.0000305, 0], 0x1f: ['ratio', 0.05, 0], 0x20: ['ratio', 0.00390625, 0],
  0x21: ['Hz', 0.001, 0], 0x22: ['Hz', 1, 0], 0x23: ['kHz', 1, 0], 0x24: ['counts', 1, 0],
  0x25: ['km', 1, 0], 0x26: ['mV/ms', 0.1, 0], 0x27: ['g/s', 0.01, 0], 0x28: ['g/s', 1, 0],
  0x29: ['Pa/s', 0.25, 0], 0x2a: ['kg/h', 0.001, 0], 0x2b: ['switches', 1, 0],
  0x2c: ['g/cyl', 0.01, 0], 0x2d: ['mg/stroke', 0.01, 0], 0x2f: ['%', 0.01, 0],
  0x30: ['%', 0.001526, 0], 0x31: ['L', 0.001, 0], 0x34: ['min', 1, 0], 0x35: ['ms', 10, 0],
  0x36: ['g', 0.01, 0], 0x37: ['g', 0.1, 0], 0x38: ['g', 1, 0], 0x3c: ['µs', 0.1, 0],
  0x3d: ['mA', 0.01, 0], 0x3f: ['L', 0.01, 0], 0x40: ['ppm', 1, 0], 0x41: ['µA', 0.01, 0],
  0x81: ['', 1, 0], 0x82: ['', 0.1, 0], 0x83: ['', 0.01, 0], 0x84: ['', 0.001, 0],
  0x8a: ['mV', 0.122, 0], 0x8b: ['V', 0.001, 0], 0x8c: ['V', 0.01, 0], 0x8d: ['mA', 0.00390625, 0],
  0x8e: ['A', 0.001, 0], 0x90: ['ms', 1, 0], 0x96: ['°C', 0.1, 0], 0x9c: ['°', 0.01, 0],
  0x9d: ['°', 0.5, 0], 0xa8: ['g/s', 1, 0], 0xa9: ['Pa/s', 0.25, 0], 0xaf: ['%', 0.01, 0],
  0xb0: ['%', 0.003052, 0], 0xfc: ['kPa', 0.01, 0], 0xfd: ['kPa', 0.001, 0], 0xfe: ['Pa', 0.25, 0],
};

function scaled(uasid: number, raw: number): { v: number; unit: string; known: boolean; step: number } {
  const n = uasid >= 0x80 && raw >= 0x8000 ? raw - 0x10000 : raw;
  const u = UAS[uasid];
  return u ? { v: n * u[1] + u[2], unit: u[0], known: true, step: u[1] } : { v: n, unit: '', known: false, step: 1 };
}

/**
 * The tests in one Mode 06 answer. `payload` is the reassembled answer starting at 0x46.
 * Each record repeats its MID, so one answer can carry several monitors' tests.
 */
export function parseMode06(payload: number[] | null): Mode06Test[] {
  if (!payload || payload[0] !== 0x46) return [];
  const out: Mode06Test[] = [];
  for (let i = 1; i + 9 <= payload.length; i += 9) {
    const [mid, tid, uasid, vh, vl, nh, nl, xh, xl] = payload.slice(i, i + 9);
    // A record for MID 00/20/40... is a "supported monitors" bitmask, not a test.
    if (mid % 0x20 === 0) continue;
    const rawV = (vh << 8) | vl, rawMin = (nh << 8) | nl, rawMax = (xh << 8) | xl;
    const sign = (r: number) => (uasid >= 0x80 && r >= 0x8000 ? r - 0x10000 : r);
    const v = scaled(uasid, rawV), lo = scaled(uasid, rawMin), hi = scaled(uasid, rawMax);
    out.push({
      mid, tid, uasid, value: v.v, min: lo.v, max: hi.v, unit: v.unit, step: v.step, known: v.known,
      pass: sign(rawMin) <= sign(rawV) && sign(rawV) <= sign(rawMax),
    });
  }
  return out;
}

/** Supported monitor ids from one "06 xx" bitmask answer (xx = 00, 20, 40...). */
export function supportedMids(base: number, payload: number[] | null): { mids: number[]; more: boolean } {
  if (!payload || payload[0] !== 0x46 || payload[1] !== base || payload.length < 6) return { mids: [], more: false };
  const mids: number[] = [];
  for (let i = 0; i < 32; i++) if (payload[2 + (i >> 3)] & (0x80 >> (i & 7))) mids.push(base + i + 1);
  const more = mids.includes(base + 0x20);
  return { mids: mids.filter((m) => m % 0x20 !== 0), more };
}

export function groupTests(tests: Mode06Test[]): Mode06Group[] {
  const map = new Map<number, Mode06Test[]>();
  for (const t of tests) map.set(t.mid, [...(map.get(t.mid) ?? []), t]);
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([mid, ts]) => ({ mid, name: midName(mid), tests: ts }));
}

/** A value for display, with as many decimals as one raw step has (at most 4): counts stay whole. */
export function formatMode06(v: number, step: number): string {
  const digits = step >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log10(step) - 1e-9));
  return v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
