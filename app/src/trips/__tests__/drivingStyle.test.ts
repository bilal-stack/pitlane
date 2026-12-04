import { Elm327 } from '../../obd/elm327';
import { SimulatedElm } from '../../transport/simulator';
import { averageScore, drivingStyle, harshEvents, scoreWord } from '../drivingStyle';
import { tripStats, type Sample } from '../tripMath';

const s = (sec: number, speed: number | null, rpm: number | null = 1500): Sample => ({ t: sec * 1000, speed, rpm, maf: null, fuelRate: null });
/** A trip from speeds one second apart. */
const trip = (speeds: (number | null)[], rpm: number | null = 1500) => speeds.map((v, i) => s(i, v, rpm));

describe('harsh starts and stops', () => {
  it('counts a run of hard readings once, at its strongest', () => {
    // +12 km/h a second is 3.3 m/s²; +15 is 4.2.
    const e = harshEvents(trip([0, 12, 27, 39, 45, 50]));
    expect(e).toEqual([{ kind: 'accel', at: 1000, peak: 4.2 }]);
  });

  it('tells starts from stops and ignores ordinary driving', () => {
    expect(harshEvents(trip([0, 8, 16, 24, 30, 30]))).toEqual([]);
    // -14 km/h a second is 3.9 m/s²; -10 is 2.8, which is firm but not harsh.
    const e = harshEvents(trip([60, 46, 32, 22, 12, 2]));
    expect(e.map((x) => [x.kind, x.peak])).toEqual([['brake', 3.9]]);
  });

  it('skips readings too close together or too far apart to judge', () => {
    const close = [s(0, 0), s(0.2, 5)];
    const far = [s(0, 0), s(5, 60)];
    expect(harshEvents(close)).toEqual([]);
    expect(harshEvents(far)).toEqual([]);
    expect(harshEvents([s(0, null), s(1, 30)])).toEqual([]);
  });
});

describe('the score', () => {
  const steady = trip(Array.from({ length: 200 }, (_, i) => (i < 10 ? i * 5 : 50)));

  it('is 100 for a smooth trip and says nothing', () => {
    const d = drivingStyle(steady, tripStats(steady, 'petrol', null));
    expect(d).toMatchObject({ score: 100, harshAccels: 0, harshBrakes: 0, tips: [] });
  });

  it('loses points per hard start and stop, and gives the biggest cost as the first tip', () => {
    const jerky = [...steady.slice(0, 100)];
    for (let k = 0; k < 3; k++) {
      // A hard stop from 50 and a hard start back up, each over two seconds.
      const t0 = jerky.length;
      jerky.push(s(t0, 30), s(t0 + 1, 10), s(t0 + 2, 25), s(t0 + 3, 45), s(t0 + 4, 50));
    }
    for (let i = 0; i < 60; i++) jerky.push(s(jerky.length, 50));
    const d = drivingStyle(jerky, tripStats(jerky, 'petrol', null));
    expect([d.harshAccels, d.harshBrakes]).toEqual([3, 3]);
    expect(d.score).toBe(100 - 12 - 15);
    expect(d.tips[0]).toMatch(/^3 hard stops/);
  });

  it('charges for idling past a tenth of the trip, and for high revs', () => {
    const idle = [...trip(Array(100).fill(0), 800), ...trip(Array(150).fill(50), 3500).map((x) => ({ ...x, t: x.t + 100_000 }))];
    const d = drivingStyle(idle, { distanceKm: 2, durationS: 250, idleS: 100 });
    expect(d.idleShare).toBe(0.4);
    expect(d.highRevShare).toBe(1);
    // Idling: (0.4 - 0.1) x 50 = 15. Revs: capped at 20. And 0 to 50 in a second is a hard start: 4.
    expect(d.score).toBe(61);
    expect(d.tips.map((t) => t.slice(0, 12))).toEqual(['Above 3000 r', 'Standing wit', '1 hard start']);
  });

  it('does not score a trip too short to judge, nor guess revs it never had', () => {
    const short = trip([0, 20, 30]);
    expect(drivingStyle(short, tripStats(short, 'petrol', null)).score).toBeNull();
    expect(drivingStyle(trip([10, 10, 10], null), { distanceKm: 5, durationS: 300, idleS: 0 }).highRevShare).toBeNull();
  });

  it('words the score and averages by distance', () => {
    expect([95, 80, 79, 60, 59].map(scoreWord)).toEqual(['Smooth', 'Smooth', 'Fair', 'Fair', 'Hard']);
    expect(averageScore([{ score: 100, km: 30 }, { score: 40, km: 10 }, { score: null, km: 50 }])).toBe(85);
    expect(averageScore([{ score: null, km: 5 }])).toBeNull();
  });
});

describe('against the demo car', () => {
  it('finds the hard pull and the firm stop of its drive', async () => {
    let ms = 0;
    const elm = new Elm327(new SimulatedElm({ latencyMs: 0, now: () => ms }));
    await elm.init();
    const samples: Sample[] = [];
    // Speed only: revs do not change the harsh events, and this keeps the test quick.
    for (ms = 0; ms <= 120_000; ms += 1000) samples.push({ t: ms, speed: await elm.readPid(0x0d), rpm: null, maf: null, fuelRate: null });
    const d = drivingStyle(samples, tripStats(samples, 'petrol', null));
    // 0-105 in 9 s is about 3.2 m/s²; 96-0 in 6 s about 4.4.
    // Two laps of its drive, each with one of each.
    expect([d.harshAccels, d.harshBrakes]).toEqual([2, 2]);
    expect(d.score).not.toBeNull();
  }, 15_000);
});
