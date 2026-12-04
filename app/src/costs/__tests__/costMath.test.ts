import {
  collectEntries, distanceIn, monthlyTotals, monthShort, periodRange, summariseCosts, type Expense,
} from '../costMath';

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();
const NOW = at(2026, 12, 4);

const fills = [
  { at: at(2026, 12, 1), total: 80, litres: 45 },
  { at: at(2026, 11, 10), total: null, litres: 40 },
  { at: at(2026, 3, 2), total: 70, litres: 40 },
];
const services = [
  { date: at(2026, 11, 20), cost: 250, name: 'Oil and filter' },
  { date: at(2025, 6, 1), cost: null, name: 'Air filter' },
];
const expenses: Expense[] = [
  { id: 'e1', at: at(2026, 12, 3), category: 'parking', amount: 12.5, note: '' },
  { id: 'e2', at: at(2026, 1, 15), category: 'insurance', amount: 600, note: 'Yearly' },
  { id: 'e3', at: at(2025, 1, 15), category: 'insurance', amount: 550, note: 'Yearly' },
];

describe('collecting what was spent', () => {
  it('takes priced fill-ups and services and every expense, newest first', () => {
    const e = collectEntries(fills, services, expenses);
    expect(e.map((x) => [x.category, x.amount])).toEqual([
      ['parking', 12.5], ['fuel', 80], ['service', 250], ['fuel', 70], ['insurance', 600], ['insurance', 550],
    ]);
    expect(e[0]).toMatchObject({ label: 'Parking', expenseId: 'e1' });
    expect(e[2]).toMatchObject({ label: 'Oil and filter' });
    expect(e[2].expenseId).toBeUndefined();
  });
});

describe('periods and totals', () => {
  const entries = collectEntries(fills, services, expenses);

  it('starts each period at the right local midnight', () => {
    expect(new Date(periodRange('month', NOW).from)).toEqual(new Date(2026, 11, 1));
    expect(new Date(periodRange('year', NOW).from)).toEqual(new Date(2026, 0, 1));
    expect(new Date(periodRange('12m', NOW).from)).toEqual(new Date(2026, 0, 1));
    expect(periodRange('all', NOW).from).toBe(0);
    // To the end of the month or year, not to this moment: an evening entry made this morning counts.
    expect(new Date(periodRange('month', NOW).to)).toEqual(new Date(2027, 0, 1));
    expect(new Date(periodRange('year', at(2026, 5, 1)).to)).toEqual(new Date(2027, 0, 1));
    expect(new Date(periodRange('12m', NOW).to)).toEqual(new Date(2027, 0, 1));
  });

  it('sums by category, biggest first, with shares', () => {
    const s = summariseCosts(entries, periodRange('year', NOW));
    expect(s.total).toBe(1012.5);
    expect(s.count).toBe(5);
    expect(s.byCategory.map((c) => [c.category, c.amount])).toEqual([['insurance', 600], ['service', 250], ['fuel', 150], ['parking', 12.5]]);
    expect(s.byCategory[0].share).toBeCloseTo(600 / 1012.5);
    expect(summariseCosts(entries, periodRange('month', NOW)).total).toBe(92.5);
    expect(summariseCosts([], periodRange('all', NOW))).toEqual({ total: 0, byCategory: [], count: 0 });
  });

  it('gives twelve months, oldest first, with empty ones at zero', () => {
    const m = monthlyTotals(entries, NOW);
    expect(m).toHaveLength(12);
    expect(m[0]).toEqual({ key: '2026-01', amount: 600 });
    expect(m[10]).toEqual({ key: '2026-11', amount: 250 });
    expect(m[11]).toEqual({ key: '2026-12', amount: 92.5 });
    expect(m[5].amount).toBe(0);
    expect(monthShort('2026-03')).toBe('Mar');
  });
});

describe('distance for a cost per km', () => {
  const range = periodRange('year', NOW);
  it('is the spread of odometer readings inside the period', () => {
    expect(distanceIn([{ at: at(2025, 12, 1), km: 10_000 }, { at: at(2026, 2, 1), km: 11_000 }, { at: at(2026, 11, 1), km: 19_500 }], range)).toBe(8_500);
  });
  it('needs two readings and a few hundred km between them', () => {
    expect(distanceIn([{ at: at(2026, 2, 1), km: 11_000 }], range)).toBeNull();
    expect(distanceIn([{ at: at(2026, 2, 1), km: 11_000 }, { at: at(2026, 3, 1), km: 11_200 }], range)).toBeNull();
  });
});
