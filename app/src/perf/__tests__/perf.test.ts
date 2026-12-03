import { perfInit, perfStep, QUARTER_MILE_M, type PerfState } from '../perfMath';

/** Feeds (seconds, km/h) readings and returns the final state. */
function run(s: PerfState, readings: [number, number][]): PerfState {
  let last: { t: number; v: number } | undefined;
  for (const [sec, v] of readings) {
    s = perfStep(s, sec * 1000, v, last);
    last = { t: sec * 1000, v };
  }
  return s;
}

describe('0-100', () => {
  it('waits for a stop, times from the last 0 and interpolates the crossing', () => {
    const s = run(perfInit('accel', 100), [[0, 20], [1, 0], [2, 0], [3, 30], [5, 80], [6, 96], [7, 104]]);
    expect(s.phase.kind).toBe('done');
    if (s.phase.kind !== 'done') return;
    // Last 0 at 2 s; 100 crossed half-way between 6 s (96) and 7 s (104).
    expect(s.phase.run.time).toBeCloseTo(4.5, 6);
    expect(s.phase.run.samples).toBe(5);
  });

  it('does not start while rolling', () => {
    expect(run(perfInit('accel', 100), [[0, 20], [1, 60], [2, 110]]).phase.kind).toBe('wait');
  });

  it('calls off a run when the driver lifts', () => {
    expect(run(perfInit('accel', 100), [[0, 0], [1, 30], [2, 60], [3, 50]]).phase).toEqual({ kind: 'aborted', reason: 'lifted' });
  });

  it('calls off a run that takes over a minute', () => {
    const r: [number, number][] = [[0, 0]];
    for (let i = 1; i <= 62; i++) r.push([i, Math.min(90, i)]);
    expect(run(perfInit('accel', 100), r).phase).toEqual({ kind: 'aborted', reason: 'too_long' });
  });
});

describe('100-0', () => {
  it('times from passing back through 100 to the stop', () => {
    const s = run(perfInit('brake', 100), [[0, 90], [1, 105], [2, 110], [3, 90], [4, 50], [5, 10], [6, 0]]);
    expect(s.phase.kind).toBe('done');
    if (s.phase.kind !== 'done') return;
    // 100 at 2.5 s; 0 at 6 s.
    expect(s.phase.run.time).toBeCloseTo(3.5, 6);
    expect(s.phase.run.distance).toBeGreaterThan(40);
    expect(s.phase.run.distance).toBeLessThan(60);
  });

  it('calls it off when the car speeds up again', () => {
    expect(run(perfInit('brake', 100), [[0, 105], [1, 95], [2, 90], [3, 99]]).phase).toEqual({ kind: 'aborted', reason: 'sped_up' });
  });
});

it('quarter mile time matches constant acceleration', () => {
  const a = 3.6; // m/s²
  const r: [number, number][] = [[0, 0]];
  for (let i = 1; i <= 80; i++) { const t = i / 4; r.push([t, a * t * 3.6]); }
  const s = run(perfInit('quarter', 0), r);
  expect(s.phase.kind).toBe('done');
  if (s.phase.kind !== 'done') return;
  expect(s.phase.run.distance).toBe(QUARTER_MILE_M);
  expect(s.phase.run.time).toBeCloseTo(Math.sqrt((2 * QUARTER_MILE_M) / a), 1);
  expect(s.phase.run.endSpeed).toBeCloseTo(a * Math.sqrt((2 * QUARTER_MILE_M) / a) * 3.6, 0);
});
