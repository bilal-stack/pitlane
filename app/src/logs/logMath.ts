// A sensor log: chosen sensors read in a loop, one row per read cycle. Pure: no React, no storage.

export interface LogRow {
  /** When the cycle finished, ms since epoch. */
  t: number;
  /** One value per logged sensor, in the log's order; null when the car did not answer. */
  v: (number | null)[];
}

export interface LogColumn { pid: number; short: string; unit: string; decimals: number }

export interface SensorLog {
  id: string;
  startedAt: number;
  endedAt: number;
  vehicleId?: string;
  columns: LogColumn[];
  rows: LogRow[];
}

/** At most 8 sensors: each one costs a round trip per cycle, so more means fewer rows a second. */
export const MAX_SENSORS = 8;
/** Two hours at one row a second. Keeps one log comfortably inside what the phone stores per key. */
export const MAX_ROWS = 7200;
/** Read at most once a second: plenty for a spreadsheet, and leaves the adapter time for the screens. */
export const LOG_EVERY_MS = 1000;

/** Rounds to the sensor's own decimals plus one, so the log keeps a little more than the screen shows. */
export function roundFor(col: LogColumn, v: number | null): number | null {
  if (v == null || !Number.isFinite(v)) return null;
  const f = 10 ** (col.decimals + 1);
  return Math.round(v * f) / f;
}

/** A header cell a spreadsheet will not split or misread: letters, digits and underscores. */
export function headerFor(col: LogColumn): string {
  const unit = col.unit.replace('°C', 'C').replace('%', 'pct').replace('/', '').replace(/[^A-Za-z0-9]+/g, '');
  const name = col.short.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '').toLowerCase();
  return unit ? `${name}_${unit.toLowerCase()}` : name;
}

export function logToCsv(log: SensorLog): string {
  const head = ['time', 'elapsed_s', ...log.columns.map(headerFor)].join(',');
  const t0 = log.rows[0]?.t ?? log.startedAt;
  const lines = log.rows.map((r) => [
    new Date(r.t).toISOString(),
    ((r.t - t0) / 1000).toFixed(1),
    ...r.v.map((x) => (x == null ? '' : String(x))),
  ].join(','));
  return [head, ...lines].join('\n');
}

/** A file name from the local date and time, as the phone shows them: log-2026-12-03-20-05.csv. */
export function stampedName(prefix: string, at: number): string {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${prefix}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}-${p(d.getMinutes())}.csv`;
}

export const logFileName = (startedAt: number) => stampedName('log', startedAt);

/** The sensors a new log starts with: revs and speed, then the dashboard's, that the car has. */
export function defaultLogSensors(supported: readonly number[], dashboard: readonly number[]): number[] {
  return [0x0c, 0x0d, ...dashboard]
    .filter((p, i, a) => supported.includes(p) && a.indexOf(p) === i)
    .slice(0, MAX_SENSORS);
}
