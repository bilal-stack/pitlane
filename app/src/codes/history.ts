import type { DtcKind } from '../obd/dtc';

/**
 * Fault-code history for one car, built from successive scans. A code is "active" while
 * scans keep finding it; when a scan no longer does, it is closed (cleared, or the car
 * stopped reporting it). If it comes back later, that is a new occurrence of the same code,
 * which is the useful thing to know: a code that keeps returning after being cleared.
 */
export interface CodeHistory {
  code: string;
  firstSeen: number;
  lastSeen: number;
  /** The worst list it has been seen in: stored or permanent beats pending. */
  kind: DtcKind;
  active: boolean;
  /** When a scan first stopped finding it; null while active. */
  goneAt: number | null;
  /** How many separate times it has appeared. */
  times: number;
}

const RANK: Record<DtcKind, number> = { pending: 0, stored: 1, permanent: 2 };

export function mergeScan(history: CodeHistory[], codes: Record<DtcKind, string[]>, at: number): CodeHistory[] {
  const seen = new Map<string, DtcKind>();
  for (const kind of ['pending', 'stored', 'permanent'] as DtcKind[]) {
    for (const code of codes[kind]) {
      const prev = seen.get(code);
      if (!prev || RANK[kind] > RANK[prev]) seen.set(code, kind);
    }
  }
  const out = history.map((h): CodeHistory => {
    const kind = seen.get(h.code);
    if (!kind) return h.active ? { ...h, active: false, goneAt: at } : h;
    const worse = RANK[kind] > RANK[h.kind] ? kind : h.kind;
    return h.active
      ? { ...h, lastSeen: at, kind: worse }
      : { ...h, lastSeen: at, kind: worse, active: true, goneAt: null, times: h.times + 1 };
  });
  for (const [code, kind] of seen) {
    if (!history.some((h) => h.code === code)) out.push({ code, firstSeen: at, lastSeen: at, kind, active: true, goneAt: null, times: 1 });
  }
  return out;
}

/** Codes no longer reported, most recently gone first. */
export function pastCodes(history: CodeHistory[]): CodeHistory[] {
  return history.filter((h) => !h.active).sort((a, b) => (b.goneAt ?? 0) - (a.goneAt ?? 0));
}
