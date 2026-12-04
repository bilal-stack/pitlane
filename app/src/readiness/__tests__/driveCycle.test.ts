import { parseReadiness, type Readiness } from '../../obd/dtc';
import {
  conditionState, DRIVE_PLAN, finishedSince, helpFor, MONITOR_HELP, planFor, recordSnapshot, type LiveConditions,
} from '../driveCycle';

const live: LiveConditions = { coolant: 88, ambient: 12, fuel: 62, speed: 80, coolantAtStart: 15 };
const r = (incomplete: string[]): Readiness => ({
  milOn: false, dtcCount: 0, diesel: false,
  monitors: ['Misfire', 'Catalyst', 'Evaporative system', 'O2 sensor'].map((name) => ({ name, state: incomplete.includes(name) ? 'incomplete' : 'complete' })),
});

describe('help for each test', () => {
  it('covers every monitor the parser can name, petrol and diesel, and every plan step names a known one', () => {
    // All supported, all incomplete, both kinds.
    const names = [parseReadiness([0x41, 0x01, 0, 0x07, 0xff, 0xff])!, parseReadiness([0x41, 0x01, 0, 0x0f, 0xff, 0xff])!]
      .flatMap((x) => x.monitors.map((m) => m.name));
    for (const n of names) expect(MONITOR_HELP[n]).toBeDefined();
    for (const p of DRIVE_PLAN) for (const s of p.serves) expect(MONITOR_HELP[s]).toBeDefined();
    expect(helpFor('Something new').needs).toMatch(/Drive normally/);
  });

  it('gives only the plan steps that serve unfinished tests', () => {
    const plan = planFor(['Catalyst']);
    expect(plan.map((p) => p.serves)).toEqual([['Catalyst'], ['Catalyst']]);
    expect(planFor([])).toEqual([]);
  });
});

describe('conditions', () => {
  it('reads each from the live values', () => {
    expect(['cold', 'warm', 'fuel', 'ambient', 'cruise'].map((c) => conditionState(c as never, live))).toEqual(['met', 'met', 'met', 'met', 'met']);
    expect(conditionState('warm', { ...live, coolant: 55 })).toBe('not');
    expect(conditionState('fuel', { ...live, fuel: 90 })).toBe('not');
    expect(conditionState('cruise', { ...live, speed: 120 })).toBe('not');
    expect(conditionState('ambient', { ...live, ambient: -2 })).toBe('not');
    expect(conditionState('fuel', { ...live, fuel: null })).toBe('unknown');
  });

  it('judges a cold start from the temperature when the drive began, against the air outside', () => {
    expect(conditionState('cold', { ...live, coolantAtStart: 60 })).toBe('not');
    expect(conditionState('cold', { ...live, ambient: 30, coolantAtStart: 34 })).toBe('met');
    expect(conditionState('cold', { ...live, ambient: null, coolantAtStart: 20 })).toBe('met');
    expect(conditionState('cold', { ...live, coolantAtStart: null })).toBe('unknown');
  });
});

describe('progress history', () => {
  const day = 24 * 3600_000;

  it('keeps a reading only when something changed or a day has passed', () => {
    let h = recordSnapshot([], r(['Catalyst', 'Evaporative system']), 0);
    h = recordSnapshot(h, r(['Catalyst', 'Evaporative system']), 3600_000);
    expect(h).toHaveLength(1);
    h = recordSnapshot(h, r(['Evaporative system']), 2 * 3600_000);
    expect(h.map((s) => [s.ready, s.total])).toEqual([[3, 4], [2, 4]]);
    h = recordSnapshot(h, r(['Evaporative system']), 2 * 3600_000 + day);
    expect(h).toHaveLength(3);
    expect(finishedSince(h[2], h[0])).toEqual(['Catalyst']);
  });

  it('ignores a car that reports no tests', () => {
    expect(recordSnapshot([], { milOn: false, dtcCount: 0, diesel: false, monitors: [] }, 0)).toEqual([]);
  });
});
