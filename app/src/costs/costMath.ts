// Running costs: what a car costs to keep, from the fuel log, the service log and the other
// expenses the driver notes. No React and no storage, so it tests without a car.
// Amounts are in the one currency the app uses for fuel prices.

export const EXPENSE_CATEGORIES = ['insurance', 'tax', 'repair', 'tyres', 'parking', 'tolls', 'wash', 'other'] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
/** Fuel and service come from their own logs; the rest are expenses noted here. */
export type CostCategory = 'fuel' | 'service' | ExpenseCategory;

export const CATEGORY_NAMES: Record<CostCategory, string> = {
  fuel: 'Fuel', service: 'Service', insurance: 'Insurance', tax: 'Road tax', repair: 'Repairs',
  tyres: 'Tyres', parking: 'Parking', tolls: 'Tolls', wash: 'Washing', other: 'Other',
};

export interface Expense {
  id: string;
  at: number;
  category: ExpenseCategory;
  amount: number;
  note: string;
}

export const MAX_EXPENSES = 500;

/** One amount spent, from whichever log it came from. */
export interface CostEntry {
  at: number;
  category: CostCategory;
  amount: number;
  label: string;
  /** Set for expenses noted here, which can be changed from the costs screen. */
  expenseId?: string;
}

/** Every amount spent on the car, newest first. Fill-ups and services with no price are left out. */
export function collectEntries(
  fills: readonly { at: number; total: number | null; litres: number }[],
  services: readonly { date: number; cost: number | null; name: string }[],
  expenses: readonly Expense[],
): CostEntry[] {
  const out: CostEntry[] = [];
  for (const f of fills) if (f.total != null && f.total > 0) out.push({ at: f.at, category: 'fuel', amount: f.total, label: `${f.litres} L` });
  for (const s of services) if (s.cost != null && s.cost > 0) out.push({ at: s.date, category: 'service', amount: s.cost, label: s.name });
  for (const e of expenses) out.push({ at: e.at, category: e.category, amount: e.amount, label: e.note || CATEGORY_NAMES[e.category], expenseId: e.id });
  return out.sort((a, b) => b.at - a.at);
}

export type Period = 'month' | 'year' | '12m' | 'all';
export const PERIODS: Period[] = ['month', 'year', '12m', 'all'];
export const PERIOD_NAMES: Record<Period, string> = { month: 'This month', year: 'This year', '12m': '12 months', all: 'All' };

/**
 * From (inclusive) and to (exclusive), local time. Every period runs to the end of the current
 * month or year, so something noted for later today still counts. 'all' starts at 0.
 */
export function periodRange(period: Period, now: number): { from: number; to: number } {
  const d = new Date(now);
  const to = period === 'year' ? new Date(d.getFullYear() + 1, 0, 1).getTime() : new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
  if (period === 'month') return { from: new Date(d.getFullYear(), d.getMonth(), 1).getTime(), to };
  if (period === 'year') return { from: new Date(d.getFullYear(), 0, 1).getTime(), to };
  if (period === '12m') return { from: new Date(d.getFullYear(), d.getMonth() - 11, 1).getTime(), to };
  return { from: 0, to };
}

export interface CostSummary {
  total: number;
  /** Biggest first, each with its share of the total. */
  byCategory: { category: CostCategory; amount: number; share: number }[];
  count: number;
}

export function summariseCosts(entries: readonly CostEntry[], range: { from: number; to: number }): CostSummary {
  const sums = new Map<CostCategory, number>();
  let total = 0, count = 0;
  for (const e of entries) {
    if (e.at < range.from || e.at >= range.to) continue;
    sums.set(e.category, (sums.get(e.category) ?? 0) + e.amount);
    total += e.amount;
    count++;
  }
  const byCategory = [...sums].map(([category, amount]) => ({ category, amount, share: total > 0 ? amount / total : 0 }))
    .sort((a, b) => b.amount - a.amount);
  return { total, byCategory, count };
}

/** Totals for each of the last `months` calendar months, oldest first, keyed "2026-03". */
export function monthlyTotals(entries: readonly CostEntry[], now: number, months = 12): { key: string; amount: number }[] {
  const d = new Date(now);
  const out: { key: string; amount: number }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const m = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push({ key: `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`, amount: 0 });
  }
  const index = new Map(out.map((m, i) => [m.key, i]));
  for (const e of entries) {
    const t = new Date(e.at);
    const i = index.get(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`);
    if (i != null) out[i].amount += e.amount;
  }
  return out;
}

/** Below this, a cost per km would be one bill divided by a short drive. */
export const MIN_COST_KM = 300;

/**
 * Distance driven in the period, from the odometer readings the app has (fill-ups, services,
 * dashboard readings): the highest minus the lowest inside it. Null with fewer than two, or less
 * than MIN_COST_KM between them.
 */
export function distanceIn(readings: readonly { at: number; km: number }[], range: { from: number; to: number }): number | null {
  const inside = readings.filter((r) => r.at >= range.from && r.at < range.to).map((r) => r.km);
  if (inside.length < 2) return null;
  const km = Math.max(...inside) - Math.min(...inside);
  return km >= MIN_COST_KM ? km : null;
}

/** "Mar", "Apr"… from a "2026-03" key, for the chart. */
export const monthShort = (key: string) =>
  ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(key.slice(5)) - 1];
