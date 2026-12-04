import { AUTO_IDLE, autoStep, trimTail, type AutoAction, type AutoState } from '../autoTrips';

/** Runs readings one second apart; returns the actions with their times. */
function run(readings: [number, number | null, number | null][], recording: boolean) {
  let s: AutoState = AUTO_IDLE;
  const out: [number, AutoAction, number | undefined][] = [];
  for (const [sec, speed, rpm] of readings) {
    const r = autoStep(s, { at: sec * 1000, speed, rpm }, recording);
    s = r.state;
    if (r.action) out.push([sec, r.action, r.endAt]);
  }
  return out;
}
const seconds = (from: number, to: number, speed: number | null, rpm: number | null) =>
  Array.from({ length: to - from + 1 }, (_, i): [number, number | null, number | null] => [from + i, speed, rpm]);

describe('starting by itself', () => {
  it('starts once the car has kept moving for four seconds', () => {
    expect(run([...seconds(0, 3, 0, 800), ...seconds(4, 10, 25, 1800)], false)).toEqual([[8, 'start', undefined]]);
  });

  it('does not start for a roll across a car park, or the engine idling', () => {
    expect(run([...seconds(0, 2, 15, 1200), ...seconds(3, 5, 0, 800), ...seconds(6, 8, 15, 1200)], false)).toEqual([]);
    expect(run(seconds(0, 60, 5, 1000), false)).toEqual([]);
    expect(run(seconds(0, 60, null, null), false)).toEqual([]);
  });
});

describe('stopping by itself', () => {
  it('stops half a minute after the engine goes off, ending the trip when it went off', () => {
    const drive = [...seconds(0, 99, 50, 2000), ...seconds(100, 119, 0, 800), ...seconds(120, 160, 0, 0)];
    expect(run(drive, true)).toEqual([[150, 'stop', 120_000]]);
  });

  it('counts an adapter that stops answering as the engine off', () => {
    expect(run([...seconds(0, 9, 50, 2000), ...seconds(10, 45, null, null)], true)).toEqual([[40, 'stop', 10_000]]);
  });

  it('keeps recording through a stall restarted at once, and through traffic', () => {
    const stall = [...seconds(0, 9, 0, 0), ...seconds(10, 20, 0, 800), ...seconds(21, 60, 30, 1500)];
    expect(run(stall, true)).toEqual([]);
    // Ten minutes in a jam, creeping now and then.
    const jam = Array.from({ length: 600 }, (_, i): [number, number, number] => [i, i % 60 < 50 ? 0 : 5, 800]);
    expect(run(jam, true)).toEqual([]);
  });

  it('stops after a quarter of an hour parked with the engine running', () => {
    const r = run([...seconds(0, 9, 40, 1800), ...seconds(10, 10 + 15 * 60, 0, 800)], true);
    expect(r).toEqual([[910, 'stop', 10_000]]);
  });

  it('trims the wait off the end of the trip', () => {
    const samples = [{ t: 1 }, { t: 2 }, { t: 3 }, { t: 4 }];
    expect(trimTail(samples, 2)).toEqual([{ t: 1 }, { t: 2 }]);
    expect(trimTail(samples, undefined)).toEqual(samples);
  });
});
