// Turns the text an ELM327 sends back into payload bytes per ECU.
//
// We always run the adapter with headers ON (ATH1) and spaces ON (ATS1), so every line
// starts with the sender's address. That lets us tell ECUs apart (engine 7E8, gearbox 7E9)
// and reassemble CAN multi-frame answers (ISO 15765-2) such as the VIN.

export type ProtocolKind = 'can11' | 'can29' | 'legacy';

/** Errors the ELM327 reports in place of data. */
// "BUS INIT: ...OK" is success on KWP, so ERROR is matched as a word, not BUS INIT.
const ERROR_LINES = ['NO DATA', 'UNABLE TO CONNECT', 'BUS BUSY', 'LV RESET', 'STOPPED', 'BUFFER FULL', '?'];

export class ElmError extends Error {
  constructor(public readonly code: string, public readonly raw: string) {
    super(`Adapter answered: ${code}`);
  }
}

/** ELM327 protocol numbers (ATDPN) mapped to how frames look. A = automatic, stripped. */
export function protocolKind(dpn: string): ProtocolKind | null {
  const n = dpn.trim().toUpperCase().replace(/^A/, '');
  if (['1', '2', '3', '4', '5'].includes(n)) return 'legacy';
  if (n === '6' || n === '8') return 'can11';
  if (n === '7' || n === '9') return 'can29';
  return null; // 0 = not found yet, A..C = J1939 / user CAN: not supported
}

export const PROTOCOL_NAMES: Record<string, string> = {
  '1': 'SAE J1850 PWM', '2': 'SAE J1850 VPW', '3': 'ISO 9141-2', '4': 'ISO 14230-4 KWP (5 baud)',
  '5': 'ISO 14230-4 KWP (fast)', '6': 'ISO 15765-4 CAN 11/500', '7': 'ISO 15765-4 CAN 29/500',
  '8': 'ISO 15765-4 CAN 11/250', '9': 'ISO 15765-4 CAN 29/250',
};

/** Lines of hex bytes, with echoes, prompts and status text removed. Throws ElmError. */
export function cleanLines(raw: string): string[] {
  const lines = raw
    .replace(/>/g, '')
    .split(/[\r\n]+/)
    .map((l) => l.trim().toUpperCase())
    .filter((l) => l.length > 0 && !l.startsWith('SEARCHING'));
  const data: string[] = [];
  for (const l of lines) {
    if (/^[0-9A-F ]+$/.test(l)) { data.push(l); continue; }
    const known = ERROR_LINES.find((e) => l === e || l.startsWith(e));
    if (known) throw new ElmError(known, raw);
    if (/\bERROR\b/.test(l)) throw new ElmError(l.replace(/^.*?(\w+ ERROR).*$/, '$1'), raw);
    // Anything else ("OK", "BUS INIT: ...OK", a stray echo) carries no data.
  }
  return data;
}

const hexBytes = (s: string) => s.split(' ').filter(Boolean).map((h) => parseInt(h, 16));

interface Frame { ecu: string; bytes: number[] }

function splitFrame(line: string, kind: ProtocolKind): Frame | null {
  const tokens = line.split(' ').filter(Boolean);
  if (kind === 'can11') {
    // "7E8 06 41 0C 1A F8 00 00 00" — 3-hex-digit id, then 8 data bytes.
    if (tokens.length < 2 || tokens[0].length !== 3) return null;
    return { ecu: tokens[0], bytes: hexBytes(tokens.slice(1).join(' ')) };
  }
  if (kind === 'can29') {
    // "18 DA F1 10 06 41 0C ..." — 4 header bytes, the last is the sender.
    if (tokens.length < 5) return null;
    return { ecu: tokens.slice(0, 4).join(''), bytes: hexBytes(tokens.slice(4).join(' ')) };
  }
  // Legacy (J1850 / ISO 9141 / KWP): "48 6B 10 41 0C 1A F8 C4" — 3 header bytes,
  // the third is the sender; the last byte is a checksum.
  if (tokens.length < 5) return null;
  const b = hexBytes(line);
  return { ecu: tokens[2], bytes: b.slice(3, -1) };
}

/**
 * Payload bytes per ECU, starting at the service byte (e.g. 0x41 for a mode 01 answer).
 * CAN frames are reassembled from ISO-TP single / first / consecutive frames.
 */
export function parseResponse(raw: string, kind: ProtocolKind): Map<string, number[]> {
  const out = new Map<string, number[]>();
  const pending = new Map<string, { length: number; data: number[] }>();
  for (const line of cleanLines(raw)) {
    const f = splitFrame(line, kind);
    if (!f || f.bytes.length === 0) continue;
    if (kind === 'legacy') {
      out.set(f.ecu, [...(out.get(f.ecu) ?? []), ...f.bytes]);
      continue;
    }
    const pci = f.bytes[0] >> 4;
    if (pci === 0) {
      const len = f.bytes[0] & 0x0f;
      out.set(f.ecu, f.bytes.slice(1, 1 + len));
    } else if (pci === 1) {
      const len = ((f.bytes[0] & 0x0f) << 8) | f.bytes[1];
      pending.set(f.ecu, { length: len, data: f.bytes.slice(2) });
    } else if (pci === 2) {
      const p = pending.get(f.ecu);
      if (!p) continue;
      p.data.push(...f.bytes.slice(1));
      if (p.data.length >= p.length) {
        out.set(f.ecu, p.data.slice(0, p.length));
        pending.delete(f.ecu);
      }
    }
  }
  // A multi-frame answer cut short still gives what arrived.
  for (const [ecu, p] of pending) if (!out.has(ecu)) out.set(ecu, p.data.slice(0, p.length));
  return out;
}

/** The engine ECU's answer if present (7E8 / 10 / F1-ending), else the lowest address. */
export function primary(map: Map<string, number[]>): number[] | null {
  if (map.size === 0) return null;
  for (const key of ['7E8', '18DAF110', '10']) if (map.has(key)) return map.get(key)!;
  return map.get([...map.keys()].sort()[0])!;
}
