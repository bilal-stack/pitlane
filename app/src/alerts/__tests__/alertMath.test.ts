import { Elm327 } from '../../obd/elm327';
import { PIDS } from '../../obd/pids';
import { METRIC, type Units } from '../../obd/units';
import { SimulatedElm } from '../../transport/simulator';
import {
  closeAll, describeRule, durationText, eventText, HOLD_MS, IDLE, limitText, margin, MAX_EVENTS, parseLimit, PRESETS,
  stepAll, stepRule, watchedPids, type AlertEvent, type AlertRule, type RuleState,
} from '../alertMath';

const hot: AlertRule = { id: 'hot', pid: 0x05, op: 'above', value: 105, enabled: true };
const lowV: AlertRule = { id: 'lowV', pid: 0x42, op: 'below', value: 12, enabled: true };
const IMPERIAL: Units = { distance: 'mi', temperature: 'F', pressure: 'psi', economy: 'mpg' };

/** Feeds a rule readings one second apart and returns the events in order. */
function run(rule: AlertRule, readings: (number | null)[]) {
  let s: RuleState = IDLE;
  return readings.map((v, i) => {
    const r = stepRule(rule, s, v, i * 1000);
    s = r.state;
    return r.event;
  });
}

describe('one rule', () => {
  it('goes off only once the reading has stayed past the limit for three seconds', () => {
    expect(HOLD_MS).toBe(3000);
    expect(run(hot, [100, 106, 107, 108, 109, 110])).toEqual([null, null, null, null, 'fired', null]);
  });

  it('ignores a single spike, and a gap starts the count again', () => {
    expect(run(hot, [106, 100, 106, 107, 108])).toEqual([null, null, null, null, null]);
    expect(run(hot, [106, 107, null, 108, 109, 110, 111])).toEqual([null, null, null, null, null, null, 'fired']);
  });

  it('clears only once the reading is back past the margin, so it does not flicker', () => {
    expect(margin(hot)).toBeCloseTo(2.1);
    expect(run(hot, [106, 106, 106, 106, 104, 103.5, 102.8])).toEqual([null, null, null, 'fired', null, null, 'cleared']);
  });

  it('stays on through a missing reading', () => {
    expect(run(hot, [106, 106, 106, 106, null, null, 100])).toEqual([null, null, null, 'fired', null, null, 'cleared']);
  });

  it('works downwards too, with a margin at least one step of what the sensor shows', () => {
    expect(run(lowV, [12.4, 11.8, 11.7, 11.7, 11.6, 12.1, 12.3])).toEqual([null, null, null, null, 'fired', null, 'cleared']);
    expect(margin({ ...hot, pid: 0x2f, op: 'below', value: 0 })).toBe(1);
  });
});

describe('a cycle of all rules and the log', () => {
  function cycles(rules: AlertRule[], readings: Record<number, number | null>[]) {
    let states: Record<string, RuleState> = {};
    let events: AlertEvent[] = [];
    const fired: string[][] = [];
    readings.forEach((values, i) => {
      const r = stepAll(rules, states, events, values, i * 1000, 'car1');
      states = r.states;
      events = r.events;
      fired.push(r.fired.map((f) => f.id));
    });
    return { events, fired, states };
  }

  it('logs when it went off, the worst reading and when it cleared', () => {
    const { events, fired } = cycles([hot, lowV], [
      { 0x05: 106, 0x42: 13.8 }, { 0x05: 107, 0x42: 13.8 }, { 0x05: 109, 0x42: 13.8 },
      { 0x05: 108, 0x42: 13.8 }, { 0x05: 112, 0x42: 13.8 }, { 0x05: 101, 0x42: 13.8 },
    ]);
    expect(fired).toEqual([[], [], [], ['hot'], [], []]);
    expect(events).toEqual([{ id: '3000-hot', ruleId: 'hot', pid: 0x05, op: 'above', limit: 105, at: 3000, peak: 112, clearedAt: 5000, vehicleId: 'car1' }]);
  });

  it('skips rules that are switched off, and ends an alert whose rule is switched off', () => {
    const on = cycles([hot], [{ 0x05: 110 }, { 0x05: 110 }, { 0x05: 110 }, { 0x05: 110 }]);
    expect(on.events[0].clearedAt).toBeNull();
    const r = stepAll([{ ...hot, enabled: false }], on.states, on.events, { 0x05: 110 }, 9000);
    expect(r.events[0].clearedAt).toBe(9000);
    expect(r.states).toEqual({});
  });

  it('keeps the newest entries only', () => {
    const many = Array.from({ length: MAX_EVENTS }, (_, i): AlertEvent => ({ id: `${i}`, ruleId: 'x', pid: 5, op: 'above', limit: 1, at: i, peak: 2, clearedAt: i + 1 }));
    const r = stepAll([hot], { hot: { since: 0, firing: false } }, many, { 0x05: 110 }, HOLD_MS);
    expect(r.events).toHaveLength(MAX_EVENTS);
    expect(r.events[0].ruleId).toBe('hot');
  });

  it('closes open alerts on disconnect, and reads each sensor once', () => {
    const open: AlertEvent = { id: 'a', ruleId: 'hot', pid: 5, op: 'above', limit: 105, at: 1, peak: 106, clearedAt: null };
    expect(closeAll([open], 50)[0].clearedAt).toBe(50);
    expect(watchedPids([hot, { ...hot, id: 'h2', value: 110 }, lowV, { ...lowV, id: 'off', pid: 0x0c, enabled: false }])).toEqual([0x05, 0x42]);
  });
});

describe('words and numbers on screen', () => {
  it('describes a rule and its limit in the chosen units', () => {
    expect(describeRule(hot, METRIC)).toBe('Coolant above 105 °C');
    expect(describeRule(hot, IMPERIAL)).toBe('Coolant above 221 °F');
    expect(describeRule(lowV, METRIC)).toBe('Battery below 12.00 V');
    expect(limitText(PIDS.get(0x05)!, 105, IMPERIAL)).toBe('221');
    expect(limitText(PIDS.get(0x42)!, 12, METRIC)).toBe('12');
  });

  it('reads a typed limit, with a decimal comma, and refuses one the car cannot report', () => {
    expect(parseLimit(PIDS.get(0x42)!, '12,5', METRIC)).toEqual({ value: 12.5 });
    const f = parseLimit(PIDS.get(0x05)!, '221', IMPERIAL);
    expect('value' in f && f.value).toBeCloseTo(105);
    expect(parseLimit(PIDS.get(0x05)!, 'hot', METRIC)).toEqual({ error: 'Type a number, such as 105.' });
    expect(parseLimit(PIDS.get(0x05)!, '300', METRIC)).toEqual({ error: 'The car reports this between -40 and 130 °C.' });
  });

  it('words an alert for the banner', () => {
    const e: AlertEvent = { id: 'a', ruleId: 'hot', pid: 0x05, op: 'above', limit: 105, at: 0, peak: 112, clearedAt: null };
    expect(eventText(e, METRIC)).toEqual({ title: 'Coolant above 105 °C', detail: 'Reached 112 °C' });
    expect(eventText({ ...e, pid: 0x42, op: 'below', limit: 12, peak: 11.42 }, METRIC)).toEqual({ title: 'Battery below 12.00 V', detail: 'Fell to 11.42 V' });
  });

  it('says how long it lasted', () => {
    const e = (s: number | null): AlertEvent => ({ id: '', ruleId: '', pid: 5, op: 'above', limit: 1, at: 0, peak: 1, clearedAt: s == null ? null : s * 1000 });
    expect([e(null), e(0.2), e(35), e(240), e(3900)].map(durationText)).toEqual(['still on', '1 s', '35 s', '4 min', '1 h 5 min']);
  });

  it('has presets only for real sensors, each inside what the car can report', () => {
    for (const p of PRESETS) {
      const def = PIDS.get(p.pid)!;
      expect(def).toBeDefined();
      expect(p.value).toBeGreaterThanOrEqual(def.min);
      expect(p.value).toBeLessThanOrEqual(def.max);
    }
  });
});

describe('against the demo car', () => {
  it('goes off as the engine warms past the limit, read through the real session', async () => {
    let ms = 0;
    const elm = new Elm327(new SimulatedElm({ latencyMs: 0, now: () => ms }));
    await elm.init();
    // The demo engine starts at 40 °C and warms half a degree a second.
    const warm: AlertRule = { id: 'warm', pid: 0x05, op: 'above', value: 60, enabled: true };
    let states: Record<string, RuleState> = {};
    let events: AlertEvent[] = [];
    let firedAt: number | null = null;
    for (let s = 0; s <= 60 && firedAt == null; s++) {
      ms = s * 1000;
      const r = stepAll([warm], states, events, { 0x05: await elm.readPid(0x05) }, ms);
      states = r.states;
      events = r.events;
      if (r.fired.length) firedAt = s;
    }
    // Past 60 °C from about 41 s, and held for three seconds.
    expect(firedAt).toBe(44);
    expect(events[0]).toMatchObject({ ruleId: 'warm', peak: 62, clearedAt: null });
  });
});
