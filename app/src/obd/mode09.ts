import type { ProtocolKind } from './parse';

/**
 * Mode 09 vehicle information beyond the VIN: calibration IDs (09 04), calibration
 * verification numbers (09 06) and the ECU's name (09 0A).
 *
 * CAN answers are one reassembled message: "49 pid count data...". Older protocols send
 * one 7-byte message per 4 data bytes, each "49 pid seq d d d d", which arrive concatenated.
 */
function body(payload: number[] | null, pid: number, kind: ProtocolKind): number[] | null {
  if (!payload || payload[0] !== 0x49 || payload[1] !== pid) return null;
  if (kind !== 'legacy') return payload.slice(3);
  const out: number[] = [];
  for (let i = 0; i + 3 < payload.length; i += 7) out.push(...payload.slice(i + 3, i + 7));
  return out;
}

const ascii = (bytes: number[]) =>
  bytes.filter((c) => c >= 0x20 && c < 0x7f).map((c) => String.fromCharCode(c)).join('').trim();

/** Calibration IDs: 16 characters each, padded with zero bytes. */
export function parseCalIds(payload: number[] | null, kind: ProtocolKind): string[] {
  const b = body(payload, 0x04, kind);
  if (!b) return [];
  const ids: string[] = [];
  for (let i = 0; i + 16 <= b.length; i += 16) {
    const id = ascii(b.slice(i, i + 16));
    if (id) ids.push(id);
  }
  return ids;
}

/** Calibration verification numbers: 4 bytes each, shown as 8 hex digits. */
export function parseCvns(payload: number[] | null, kind: ProtocolKind): string[] {
  const b = body(payload, 0x06, kind);
  if (!b) return [];
  const out: string[] = [];
  for (let i = 0; i + 4 <= b.length; i += 4) {
    out.push(b.slice(i, i + 4).map((x) => x.toString(16).toUpperCase().padStart(2, '0')).join(''));
  }
  return out;
}

/** "ECM-EngineControl": a 4-character acronym, a dash, then the name, zero-padded. */
export function parseEcuName(payload: number[] | null, kind: ProtocolKind): string | null {
  const b = body(payload, 0x0a, kind);
  if (!b) return null;
  const s = String.fromCharCode(...b.slice(0, 20)).replace(/\0/g, ' ');
  const m = /^\s*([A-Z0-9]{1,4})\s*-\s*([\x20-\x7e]*?)\s*$/.exec(s);
  if (m) return m[2] ? `${m[2]} (${m[1]})` : m[1];
  const plain = ascii(b.slice(0, 20));
  return plain || null;
}
