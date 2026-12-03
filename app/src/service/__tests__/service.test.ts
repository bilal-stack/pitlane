import { addMonths, byUrgency, dueStatus, estimateOdo, parseWhole, type ServiceItem } from '../serviceMath';

const DAY = 86_400_000;
const item = (p: Partial<ServiceItem>): ServiceItem => ({ id: 'x', name: 'Oil', everyKm: null, everyMonths: null, lastKm: null, lastDate: null, ...p });

it('estimates the odometer from the newest reading plus later trips', () => {
  const readings = [{ km: 50000, at: 100 }, { km: 52000, at: 300 }];
  const trips = [{ startedAt: 200, distanceKm: 40 }, { startedAt: 400, distanceKm: 12.5 }, { startedAt: 500, distanceKm: 7.5 }];
  expect(estimateOdo(readings, trips)).toBe(52020);
  expect(estimateOdo([], trips)).toBeNull();
});

it('adds months without spilling into the next month', () => {
  const d = new Date(addMonths(new Date(2026, 0, 31).getTime(), 1));
  expect([d.getMonth(), d.getDate()]).toEqual([1, 28]);
  const y = new Date(addMonths(new Date(2026, 10, 15).getTime(), 14));
  expect([y.getFullYear(), y.getMonth(), y.getDate()]).toEqual([2028, 0, 15]);
});

describe('due status', () => {
  const now = new Date(2026, 5, 1).getTime();
  it('is due by distance', () => {
    expect(dueStatus(item({ everyKm: 15000, lastKm: 40000 }), 55200, now)).toEqual({ state: 'due', kmLeft: -200, daysLeft: null });
  });
  it('is soon within 1000 km or 30 days, whichever first', () => {
    expect(dueStatus(item({ everyKm: 15000, lastKm: 40000 }), 54100, now).state).toBe('soon');
    expect(dueStatus(item({ everyMonths: 12, lastDate: new Date(2025, 5, 20).getTime() }), null, now).state).toBe('soon');
    expect(dueStatus(item({ everyKm: 15000, lastKm: 40000, everyMonths: 12, lastDate: new Date(2025, 4, 1).getTime() }), 41000, now).state).toBe('due');
  });
  it('is unknown with nothing to go on', () => {
    expect(dueStatus(item({ everyKm: 15000 }), 50000, now).state).toBe('unknown');
    expect(dueStatus(item({ everyKm: 15000, lastKm: 1 }), null, now).state).toBe('unknown');
  });
  it('sorts most urgent first', () => {
    const list = byUrgency([
      item({ id: 'ok', everyMonths: 12, lastDate: now - 10 * DAY }),
      item({ id: 'unknown' }),
      item({ id: 'due', everyKm: 100, lastKm: 0 }),
    ], 500, now);
    expect(list.map((x) => x.item.id)).toEqual(['due', 'ok', 'unknown']);
  });
});

it('reads typed whole numbers with any thousands separator', () => {
  expect(['15000', '15 000', '15,000', '15.000', "15'000"].map(parseWhole)).toEqual([15000, 15000, 15000, 15000, 15000]);
  expect(parseWhole('')).toBeNull();
  expect(parseWhole('12km')).toBeNull();
  expect(parseWhole('-5')).toBeNull();
});

it('reads typed dates and refuses impossible or future ones', () => {
  const { parseDate, formatDate } = jest.requireActual('../serviceMath') as typeof import('../serviceMath');
  const now = new Date(2026, 11, 2).getTime();
  const mar14 = new Date(2026, 2, 14, 12).getTime();
  expect(['2026-03-14', '14/03/2026', '14.03.2026', '14-03-2026', ' 14/3/2026 '].map((s) => parseDate(s, now))).toEqual(Array(5).fill(mar14));
  expect(parseDate('31/02/2026', now)).toBeNull();
  expect(parseDate('2027-01-01', now)).toBeNull();
  expect(parseDate('March 14', now)).toBeNull();
  expect(formatDate(mar14)).toBe('14/03/2026');
  // Today, typed in the morning, is still today.
  const morning = new Date(2026, 11, 2, 8).getTime();
  expect(parseDate('02/12/2026', morning)).toBe(new Date(2026, 11, 2, 12).getTime());
  expect(parseDate('03/12/2026', morning)).toBeNull();
  expect(parseDate(formatDate(mar14), now)).toBe(mar14);
});
