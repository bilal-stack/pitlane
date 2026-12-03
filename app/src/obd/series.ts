// The graph's rolling buffer and its drawing maths. No React, so it tests without a device.

/** One read cycle: when it finished (ms) and each sensor's value. */
export interface Point { t: number; v: Record<number, number | null> }

/** Adds a point and drops those older than `keepMs` before it. Returns a new array. */
export function appendPoint(buffer: readonly Point[], point: Point, keepMs: number): Point[] {
  const cutoff = point.t - keepMs;
  const kept = buffer.filter((p) => p.t >= cutoff);
  kept.push(point);
  return kept;
}

/**
 * The part of the buffer a window shows, ending at the newest point (not at "now", so a paused
 * graph stays put). Null while there is nothing to show.
 */
export function windowOf(buffer: readonly Point[], windowMs: number): { start: number; end: number; shown: Point[] } | null {
  if (!buffer.length) return null;
  const end = buffer[buffer.length - 1].t;
  const start = end - windowMs;
  return { start, end, shown: buffer.filter((p) => p.t >= start) };
}

/**
 * An SVG path for one sensor, scaled to its own range so sensors in different units share a
 * chart. Null with fewer than two values.
 */
export function seriesPath(shown: readonly Point[], pid: number, start: number, end: number, width: number, height: number): string | null {
  const pts = shown.flatMap((p) => (p.v[pid] == null ? [] : [{ t: p.t, v: p.v[pid] as number }]));
  if (pts.length < 2) return null;
  const lo = Math.min(...pts.map((p) => p.v));
  const hi = Math.max(...pts.map((p) => p.v));
  const span = hi - lo || 1;
  const dur = end - start || 1;
  return pts
    .map((p, j) => `${j ? 'L' : 'M'}${(((p.t - start) / dur) * width).toFixed(1)} ${(height - 4 - ((p.v - lo) / span) * (height - 8)).toFixed(1)}`)
    .join(' ');
}

/** Min, average and max of one sensor over the shown points; undefined when it has none. */
export function seriesStats(shown: readonly Point[], pid: number): { min?: number; avg?: number; max?: number } {
  const vals = shown.map((p) => p.v[pid]).filter((v): v is number => v != null);
  if (!vals.length) return {};
  return { min: Math.min(...vals), avg: vals.reduce((a, b) => a + b, 0) / vals.length, max: Math.max(...vals) };
}
