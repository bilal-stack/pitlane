import { Elm327 } from '../../obd/elm327';
import { demoCar, DEMO_CRANK_MS, SimulatedElm } from '../../transport/simulator';
import {
  chargeVerdict, crankVerdict, loadVerdict, meanVolts, overall, restVerdict, startCrankWatch, stateOfCharge,
  stepCrank, summaryLine, verdicts, type CrankWatch,
} from '../batteryMath';

describe('state of charge', () => {
  it('follows the lead-acid table and stays within 0-100', () => {
    expect(stateOfCharge(12.65)).toBe(100);
    expect(stateOfCharge(12.9)).toBe(100);
    expect(stateOfCharge(12.45)).toBe(75);
    expect(stateOfCharge(12.24)).toBe(50);
    expect(stateOfCharge(12.06)).toBe(25);
    expect(stateOfCharge(11.5)).toBe(0);
    // Halfway between 12.24 (50%) and 12.45 (75%).
    expect(stateOfCharge(12.345)).toBe(63);
  });

  it('grades the resting battery', () => {
    expect(restVerdict(12.6).tone).toBe('ok');
    expect(restVerdict(12.6).title).toBe('Battery 12.60 V · about 94%');
    expect(restVerdict(12.3).tone).toBe('warn');
    expect(restVerdict(12.1).tone).toBe('bad');
    expect(restVerdict(11.7).detail).toMatch(/Flat/);
  });
});

describe('verdicts', () => {
  it('grades starting, charging and the load test at their limits', () => {
    expect([10, 9.99, 9.6, 9.59].map((v) => crankVerdict(v).tone)).toEqual(['ok', 'warn', 'warn', 'bad']);
    expect([15.3, 15, 14.8, 13.2, 13.1, 12.8, 12.7].map((v) => chargeVerdict(v).tone)).toEqual(['bad', 'warn', 'ok', 'ok', 'warn', 'warn', 'bad']);
    expect([13.2, 13, 12.7].map((v) => loadVerdict(v).tone)).toEqual(['ok', 'warn', 'bad']);
  });

  it('a low charging voltage mentions smart charging rather than calling it broken', () => {
    expect(chargeVerdict(13).detail).toMatch(/on purpose/);
  });

  it('sums up a test by its worst step and skips steps not done', () => {
    const t = { rest: 12.6, crank: 9.8, charging: 14.1, load: null };
    expect(verdicts(t).map((v) => v.tone)).toEqual(['ok', 'warn', 'ok']);
    expect(overall(t)).toEqual({ tone: 'warn', title: 'Worth keeping an eye on' });
    expect(overall({ rest: null, crank: null, charging: null, load: null })).toBeNull();
    expect(summaryLine({ id: 'x', at: 0, ...t })).toBe('12.60 V rest · 9.8 V start · 14.1 V idle');
  });

  it('averages voltage readings and ignores missing ones', () => {
    expect(meanVolts([{ at: 0, volts: 12.6, rpm: 0 }, { at: 1, volts: null, rpm: 0 }, { at: 2, volts: 12.5, rpm: 0 }])).toBe(12.55);
    expect(meanVolts([{ at: 0, volts: null, rpm: 0 }])).toBeNull();
  });
});

describe('watching the engine start', () => {
  const run = (samples: [number, number | null, number | null][]) =>
    samples.reduce<CrankWatch>((w, [at, volts, rpm]) => stepCrank(w, { at, volts, rpm }, 0), startCrankWatch());

  it('keeps the lowest voltage until a moment after the engine runs', () => {
    const w = run([[0, 12.6, 0], [300, 10.2, 220], [600, 10.5, 250], [900, 13.8, 800], [1500, 9.0, 800], [2000, 14.1, 800]]);
    // The dip at 1500 ms is still inside the settle second after firing at 900 ms.
    expect(w).toEqual({ phase: 'done', min: 9.0, firedAt: 900 });
  });

  it('stops counting once done', () => {
    const w = run([[0, 12.6, 0], [500, 10.2, 900], [1600, 14, 900], [1700, 5, 900]]);
    expect(w.min).toBe(10.2);
  });

  it('gives up when the engine is not started in time', () => {
    expect(run([[0, 12.6, 0], [19_999, 12.6, 0]]).phase).toBe('waiting');
    expect(run([[0, 12.6, 0], [20_000, 12.6, 0]]).phase).toBe('timeout');
  });
});

describe('against the demo car', () => {
  it('rests, dips while starting, then charges, read through the real session', async () => {
    let ms = 0;
    const elm = new Elm327(new SimulatedElm({ latencyMs: 0, now: () => ms }));
    await elm.init();
    const car = demoCar()!;
    car.setEngine(false);
    expect(await elm.readVoltage()).toBe(12.6);
    expect(await elm.readPid(0x0c)).toBe(0);

    car.setEngine(true);
    let w = startCrankWatch();
    for (ms = 0; ms <= 5000 && w.phase !== 'done'; ms += 100) {
      w = stepCrank(w, { at: ms, volts: await elm.readVoltage(), rpm: await elm.readPid(0x0c) }, 0);
    }
    expect(w.phase).toBe('done');
    expect(w.firedAt).toBe(DEMO_CRANK_MS);
    expect(w.min).toBeGreaterThanOrEqual(10.4);
    expect(w.min).toBeLessThan(10.8);
    expect(crankVerdict(w.min!).tone).toBe('ok');
    expect(await elm.readVoltage()).toBe(14.2);
  });
});
