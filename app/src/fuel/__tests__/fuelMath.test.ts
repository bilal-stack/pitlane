import { byOdo, checkEstimate, checkOrder, fillTime, parseLitres, pricePerLitre, segments, summarise, type FillUp } from '../fuelMath';

const DAY = 86_400_000;
const T0 = new Date(2026, 10, 1, 12).getTime(); // 1 Nov 2026, local noon

let n = 0;
const fill = (day: number, odoKm: number, litres: number, extra: Partial<FillUp> = {}): FillUp =>
  ({ id: `f${n++}`, at: T0 + day * DAY, odoKm, litres, total: litres * 1.8, full: true, missed: false, ...extra });

describe('consumption between full tanks', () => {
  it('needs two full tanks, and counts the fuel put in at the second', () => {
    expect(segments([fill(0, 10_000, 40)])).toEqual([]);
    const [s] = segments([fill(0, 10_000, 40), fill(7, 10_600, 36)]);
    expect(s).toMatchObject({ km: 600, litres: 36, lPer100: 6 });
    expect(s.cost).toBeCloseTo(64.8);
  });

  it('adds partial fills to the next full tank', () => {
    const segs = segments([fill(0, 10_000, 40), fill(3, 10_300, 15, { full: false }), fill(7, 10_800, 33)]);
    expect(segs).toHaveLength(1);
    expect(segs[0]).toMatchObject({ km: 800, litres: 48, lPer100: 6 });
  });

  it('skips a stretch with a missed fill-up and starts again after it', () => {
    const segs = segments([fill(0, 10_000, 40), fill(7, 11_200, 30, { missed: true }), fill(14, 11_700, 35)]);
    expect(segs.map((s) => [s.fromKm, s.toKm])).toEqual([[11_200, 11_700]]);
    expect(segs[0].lPer100).toBeCloseTo(7);
  });

  it('works in odometer order whatever order they were entered, and ignores a fill with no distance', () => {
    const a = fill(0, 10_000, 40), b = fill(7, 10_500, 30), c = fill(8, 10_500, 2);
    expect(byOdo([c, b, a]).map((f) => f.id)).toEqual([a.id, b.id, c.id]);
    expect(segments([b, a, c]).map((s) => s.toKm)).toEqual([10_500]);
  });

  it('leaves the cost of a stretch blank when one of its fills has no price', () => {
    const segs = segments([fill(0, 10_000, 40), fill(3, 10_300, 15, { full: false, total: null }), fill(7, 10_800, 33)]);
    expect(segs[0].cost).toBeNull();
  });
});

describe('the summary', () => {
  it('averages by distance, not by stretch, and finds the best and worst', () => {
    const fills = [fill(0, 10_000, 40), fill(10, 11_000, 50), fill(12, 11_100, 10)];
    const s = summarise(fills, new Date(T0 + 12 * DAY));
    // 60 litres over 1100 km, not the mean of 5 and 10.
    expect(s.avgLPer100).toBeCloseTo(5.4545, 3);
    expect(s.best?.lPer100).toBe(5);
    expect(s.worst?.lPer100).toBe(10);
    expect(s.last?.toKm).toBe(11_100);
    expect(s.measuredKm).toBe(1100);
  });

  it('adds up money, this month only where asked, and gives the newest price', () => {
    const fills = [fill(-5, 9_500, 30, { total: 60 }), fill(0, 10_000, 40, { total: 70 }), fill(7, 10_500, 30, { total: 57 })];
    const s = summarise(fills, new Date(T0 + 7 * DAY));
    expect(s.spentTotal).toBe(187);
    expect(s.spentThisMonth).toBe(127);
    expect(s.litresTotal).toBe(100);
    expect(s.lastPrice).toBeCloseTo(1.9);
    // 70 + 57 over 1000 km
    expect(s.costPerKm).toBeCloseTo(0.127);
  });

  it('says nothing about consumption without two full tanks', () => {
    const s = summarise([fill(0, 10_000, 40, { total: null })]);
    expect(s).toMatchObject({ avgLPer100: null, last: null, best: null, worst: null, costPerKm: null, lastPrice: null, spentTotal: 0 });
  });
});

describe('typing a fill-up', () => {
  it('refuses an odometer reading that does not fit the dates', () => {
    const others = [fill(0, 10_000, 40), fill(10, 11_000, 40)];
    expect(checkOrder({ id: 'new', at: T0 + 5 * DAY, odoKm: 10_500 }, others)).toBeNull();
    expect(checkOrder({ id: 'new', at: T0 + 5 * DAY, odoKm: 9_000 }, others)).toMatch(/earlier fill-up/);
    expect(checkOrder({ id: 'new', at: T0 + 5 * DAY, odoKm: 11_500 }, others)).toMatch(/later fill-up/);
    // Editing one does not compare it with itself.
    expect(checkOrder({ id: others[1].id, at: T0 + 10 * DAY, odoKm: 11_200 }, others)).toBeNull();
  });

  it('times a fill-up so two on one day keep their order, and an edit keeps its time', () => {
    const noon = T0, morning = T0 - 3 * 3_600_000, evening = T0 + 6 * 3_600_000;
    expect(fillTime(noon, null, evening)).toBe(evening);
    expect(fillTime(noon - DAY, null, evening)).toBe(noon - DAY);
    expect(fillTime(noon, morning, evening)).toBe(morning);
    expect(fillTime(noon - DAY, morning, evening)).toBe(noon - DAY);
  });

  it('reads litres with a point or a comma, within a tank', () => {
    expect(['42.5', '42,5', ' 40 ', '0', '251', 'lots', '1.2345'].map(parseLitres)).toEqual([42.5, 42.5, 40, null, null, null, null]);
    expect(pricePerLitre({ litres: 40, total: 72 })).toBe(1.8);
    expect(pricePerLitre({ litres: 40, total: null })).toBeNull();
  });
});

describe('checking the trip estimates against the pump', () => {
  const fills = [fill(0, 10_000, 40), fill(10, 11_000, 60)];

  it('compares the trips inside a measured stretch with what the pump says', () => {
    const trips = [
      { startedAt: T0 + 1 * DAY, distanceKm: 200, litres: 11 },
      { startedAt: T0 + 4 * DAY, distanceKm: 300, litres: 22 },
      // Outside the stretch: not counted.
      { startedAt: T0 + 20 * DAY, distanceKm: 500, litres: 99 },
    ];
    const c = checkEstimate(fills, trips)!;
    expect(c.realLPer100).toBe(6);
    expect(c.estimatedLPer100).toBeCloseTo(6.6);
    expect(c.offPct).toBe(10);
    expect(c.tripKm).toBe(500);
  });

  it('says nothing with too little recorded driving, or trips with no fuel figure', () => {
    expect(checkEstimate(fills, [{ startedAt: T0 + DAY, distanceKm: 30, litres: 2 }])).toBeNull();
    expect(checkEstimate(fills, [{ startedAt: T0 + DAY, distanceKm: 300, litres: null }])).toBeNull();
    expect(checkEstimate([fills[0]], [{ startedAt: T0 + DAY, distanceKm: 300, litres: 20 }])).toBeNull();
  });
});
