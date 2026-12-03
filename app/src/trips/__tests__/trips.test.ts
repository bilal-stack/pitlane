import { downsample, formatDuration, fuelPerHour, samplesToCsv, tripStats, type Sample } from '../tripMath';
import { monthTotals, type Trip } from '../store';

const at = (sec: number, speed: number | null, extra: Partial<Sample> = {}): Sample =>
  ({ t: 1_700_000_000_000 + sec * 1000, speed, rpm: 1500, maf: null, fuelRate: null, ...extra });

describe('tripStats', () => {
  it('integrates distance from speed', () => {
    // 60 km/h steady for 60 s, one sample a second = 1 km
    const s = Array.from({ length: 61 }, (_, i) => at(i, 60));
    const r = tripStats(s, 'petrol', null);
    expect(r.distanceKm).toBeCloseTo(1, 5);
    expect(r.durationS).toBe(60);
    expect(r.movingS).toBe(60);
    expect(r.avgSpeed).toBeCloseTo(60, 5);
  });

  it('skips gaps instead of inventing distance across them', () => {
    const s = [at(0, 60), at(1, 60), at(120, 60), at(121, 60)];
    expect(tripStats(s, 'petrol', null).distanceKm).toBeCloseTo(2 / 60, 5);
  });

  it('counts idle time only with the engine running', () => {
    const s = [at(0, 0), at(5, 0), at(10, 0, { rpm: 0 })];
    const r = tripStats(s, 'petrol', null);
    expect(r.idleS).toBe(5);
    expect(r.movingS).toBe(0);
  });

  it('turns MAF into litres, and prefers the fuel rate PID', () => {
    // MAF 10 g/s petrol: 10*3600/(14.7*745) = 3.287 L/h
    expect(fuelPerHour(at(0, 0, { maf: 10 }), 'petrol')).toBeCloseTo(3.287, 3);
    expect(fuelPerHour(at(0, 0, { maf: 10, fuelRate: 2 }), 'petrol')).toBe(2);
    const s = Array.from({ length: 3601 }, (_, i) => at(i, 100, { fuelRate: 6 }));
    const r = tripStats(s, 'petrol', 2);
    expect(r.litres).toBeCloseTo(6, 3);
    expect(r.economy).toBeCloseTo(6, 3); // 6 L over 100 km
    expect(r.cost).toBeCloseTo(12, 3);
  });

  it('reports no fuel when the car gives no MAF or fuel rate', () => {
    const r = tripStats([at(0, 50), at(1, 50)], 'petrol', 2);
    expect(r.litres).toBeNull();
    expect(r.economy).toBeNull();
    expect(r.cost).toBeNull();
  });

  it('gives no economy for a very short trip', () => {
    const s = Array.from({ length: 11 }, (_, i) => at(i, 30, { fuelRate: 3 }));
    expect(tripStats(s, 'petrol', null).economy).toBeNull();
  });
});

describe('helpers', () => {
  it('downsamples keeping the ends', () => {
    const d = downsample(Array.from({ length: 1000 }, (_, i) => i), 5);
    expect(d).toEqual([0, 250, 500, 749, 999]);
    expect(downsample([1, 2], 5)).toEqual([1, 2]);
  });

  it('formats durations', () => {
    expect(formatDuration(1920)).toBe('32 min');
    expect(formatDuration(5400)).toBe('1 h 30');
    expect(formatDuration(7)).toBe('7 s');
  });

  it('writes a CSV with a header', () => {
    const csv = samplesToCsv([at(0, 50, { maf: 10 })], 'petrol').split('\n');
    expect(csv[0]).toBe('time,speed_kmh,rpm,maf_gs,fuel_lh');
    expect(csv[1].split(',')).toHaveLength(5);
  });

  it('totals the current month only', () => {
    const stats = (km: number, litres: number | null, cost: number | null) =>
      ({ durationS: 600, movingS: 600, idleS: 0, distanceKm: km, maxSpeed: 0, avgSpeed: 0, litres, economy: null, cost });
    const trip = (date: string, km: number, litres: number | null, cost: number | null) =>
      ({ id: date, startedAt: new Date(date).getTime(), stats: stats(km, litres, cost) } as unknown as Trip);
    const now = new Date('2026-12-15T12:00:00');
    const t = monthTotals([trip('2026-12-02T08:00:00', 20, 1.2, 2.2), trip('2026-12-10T08:00:00', 10, null, null), trip('2026-11-30T08:00:00', 99, 9, 9)], now);
    expect(t.count).toBe(2);
    expect(t.km).toBe(30);
    expect(t.economy).toBeCloseTo(6, 5); // 1.2 L over the 20 km that had fuel data
    expect(t.cost).toBeCloseTo(2.2, 5);
  });
});
