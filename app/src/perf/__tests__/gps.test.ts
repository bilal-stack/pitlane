import { addFix, chooseSource, fixAt, gpsStatus, speedOffset, steadyPair, type GpsFix } from '../gps';
import { perfInit, perfStep } from '../perfMath';

const fixes = (from: number, count: number, everyMs: number, accuracy: number | null = 5): GpsFix[] =>
  Array.from({ length: count }, (_, i) => ({ t: from + i * everyMs, speed: 50, accuracy }));

describe('GPS status', () => {
  it('is good with frequent, accurate fixes, and says how good', () => {
    expect(gpsStatus(fixes(0, 6, 1000), 5200)).toEqual({ kind: 'good', accuracy: 5, rate: 1 });
    expect(gpsStatus(fixes(0, 11, 200), 2100)).toMatchObject({ kind: 'good', rate: 5 });
  });

  it('is weak when rough or slow, and searching when stale or without speed', () => {
    expect(gpsStatus(fixes(0, 6, 1000, 35), 5200).kind).toBe('weak');
    expect(gpsStatus(fixes(0, 3, 2000), 4200).kind).toBe('weak');
    expect(gpsStatus(fixes(0, 6, 1000), 8000).kind).toBe('searching');
    expect(gpsStatus([], 0).kind).toBe('searching');
    expect(gpsStatus([{ t: 0, speed: null, accuracy: 3 }], 100).kind).toBe('searching');
  });

  it('chooses GPS only when it is on and good', () => {
    const good = gpsStatus(fixes(0, 6, 1000), 5200);
    expect(chooseSource(true, good)).toBe('gps');
    expect(chooseSource(false, good)).toBe('car');
    expect(chooseSource(true, { kind: 'searching' })).toBe('car');
  });

  it('keeps only recent fixes', () => {
    const f = addFix(fixes(0, 5, 3000), { t: 13_000, speed: 1, accuracy: 3 });
    expect(f.map((x) => x.t)).toEqual([3000, 6000, 9000, 12000, 13000]);
  });
});

describe('the car against GPS', () => {
  it('gives the median offset in percent once there are enough steady pairs', () => {
    const pairs = Array.from({ length: 11 }, () => ({ car: 103, gps: 100 }));
    pairs.push({ car: 200, gps: 100 }); // a glitch
    expect(speedOffset(pairs)).toBe(3);
    expect(speedOffset(pairs.slice(0, 5))).toBeNull();
    expect(speedOffset(Array.from({ length: 20 }, () => ({ car: 31, gps: 30 })))).toBeNull();
  });

  it('compares only at a steady speed, with readings close in time', () => {
    const a = { t: 0, speed: 80, accuracy: 4 }, b = { t: 1000, speed: 81, accuracy: 4 };
    expect(steadyPair(a, b, { t: 1200, v: 82 })).toEqual({ car: 82, gps: 81 });
    // Speeding up 10 km/h in a second: not steady.
    expect(steadyPair(a, { ...b, speed: 90 }, { t: 1100, v: 91 })).toBeNull();
    // The car's reading too far from the fix, or no previous fix.
    expect(steadyPair(a, b, { t: 1600, v: 82 })).toBeNull();
    expect(steadyPair(undefined, b, { t: 1000, v: 82 })).toBeNull();
    expect(steadyPair(a, b, null)).toBeNull();
  });

  it('pairs a reading with the fix nearest in time', () => {
    const f = fixes(0, 3, 1000);
    expect(fixAt(f, 1900)?.t).toBe(2000);
    expect(fixAt(f, 2600)).toBeNull();
  });
});

describe('timing a run from GPS', () => {
  it('times a run closely from either source', () => {
    // A steady 3 m/s² pull: 100 km/h at 9.26 s.
    const trueSpeed = (t: number) => Math.min(150, 3 * 3.6 * t);
    const time = (step: number, round: boolean) => {
      let s = perfInit('accel', 100);
      let last: { t: number; v: number } | undefined;
      for (let ms = -2000; ms <= 15_000; ms += step) {
        const raw = trueSpeed(Math.max(0, ms) / 1000);
        const v = round ? Math.floor(raw) : raw;
        s = perfStep(s, ms, v, last);
        last = { t: ms, v };
      }
      return s.phase.kind === 'done' ? s.phase.run.time : null;
    };
    const truth = 100 / 3.6 / 3;
    // GPS once a second with exact speeds; the car four times a second, rounding down to whole
    // km/h. Both land close, because the start is worked out from the first moving readings.
    expect(Math.abs(time(1000, false)! - truth)).toBeLessThan(0.02);
    expect(Math.abs(time(250, true)! - truth)).toBeLessThan(0.1);
  });
});
