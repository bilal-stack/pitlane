/**
 * Service reminders. The app cannot read the odometer over OBD on most cars, so the
 * driver enters a reading now and then, and the trips recorded since add to it.
 * Distances are km, times are ms since epoch.
 */

export interface ServiceItem {
  id: string;
  name: string;
  everyKm: number | null;
  everyMonths: number | null;
  lastKm: number | null;
  lastDate: number | null;
}

export interface ServiceRecord {
  id: string;
  itemId: string | null;
  name: string;
  date: number;
  km: number | null;
  cost: number | null;
  note: string;
}

export interface OdoReading { km: number; at: number }

export type DueState = 'ok' | 'soon' | 'due' | 'unknown';
export interface Due { state: DueState; kmLeft: number | null; daysLeft: number | null }

/** Warn this far ahead. */
export const SOON_KM = 1000;
export const SOON_DAYS = 30;
const DAY = 86_400_000;

export const PRESETS: Omit<ServiceItem, 'id' | 'lastKm' | 'lastDate'>[] = [
  { name: 'Oil and filter', everyKm: 15000, everyMonths: 12 },
  { name: 'Air filter', everyKm: 30000, everyMonths: 24 },
  { name: 'Cabin filter', everyKm: 15000, everyMonths: 12 },
  { name: 'Brake fluid', everyKm: null, everyMonths: 24 },
  { name: 'Spark plugs', everyKm: 60000, everyMonths: 48 },
  { name: 'Tyre rotation', everyKm: 10000, everyMonths: null },
  { name: 'Coolant', everyKm: null, everyMonths: 48 },
  { name: 'Timing belt', everyKm: 120000, everyMonths: 72 },
];

/**
 * Today's odometer: the newest reading plus the distance of trips that started after it.
 * Null with no reading at all.
 */
export function estimateOdo(readings: OdoReading[], trips: { startedAt: number; distanceKm: number }[]): number | null {
  if (!readings.length) return null;
  const last = readings.reduce((a, b) => (b.at > a.at ? b : a));
  return last.km + trips.filter((t) => t.startedAt > last.at).reduce((n, t) => n + t.distanceKm, 0);
}

/** Adds whole calendar months, clamping to the month's last day (31 Jan + 1 = 28/29 Feb). */
export function addMonths(at: number, months: number): number {
  const d = new Date(at);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return d.getTime();
}

/** How close an item is to due, by whichever comes first: distance or time. */
export function dueStatus(item: ServiceItem, odo: number | null, now: number): Due {
  const kmLeft = item.everyKm != null && item.lastKm != null && odo != null ? item.lastKm + item.everyKm - odo : null;
  const daysLeft = item.everyMonths != null && item.lastDate != null ? Math.floor((addMonths(item.lastDate, item.everyMonths) - now) / DAY) : null;
  if (kmLeft == null && daysLeft == null) return { state: 'unknown', kmLeft, daysLeft };
  const due = (kmLeft != null && kmLeft <= 0) || (daysLeft != null && daysLeft <= 0);
  const soon = (kmLeft != null && kmLeft <= SOON_KM) || (daysLeft != null && daysLeft <= SOON_DAYS);
  return { state: due ? 'due' : soon ? 'soon' : 'ok', kmLeft, daysLeft };
}

/** Most urgent first; items with nothing to go on last. */
export function byUrgency(items: ServiceItem[], odo: number | null, now: number): { item: ServiceItem; due: Due }[] {
  const rank: Record<DueState, number> = { due: 0, soon: 1, ok: 2, unknown: 3 };
  return items
    .map((item) => ({ item, due: dueStatus(item, odo, now) }))
    .sort((a, b) => rank[a.due.state] - rank[b.due.state] || (a.due.daysLeft ?? 1e9) - (b.due.daysLeft ?? 1e9));
}

/**
 * Reads a whole number typed by a person: "15 000", "15,000", "15.000" and "15'000" are
 * all fifteen thousand (a distance never has decimals). Null for anything else.
 */
export function parseWhole(text: string): number | null {
  const t = text.trim().replace(/[\s,.'’]/g, '');
  if (!/^\d{1,9}$/.test(t)) return null;
  return parseInt(t, 10);
}

/**
 * Reads a typed date: 2026-03-14, 14/03/2026, 14.03.2026 or 14-03-2026 (day first, as
 * written outside the US). Null for anything that is not a real calendar date or is
 * in the future. Returns local noon, so a time-zone change cannot move it a day.
 */
export function parseDate(text: string, now = Date.now()): number | null {
  const t = text.trim();
  let y: number, m: number, d: number;
  let r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (r) [y, m, d] = [+r[1], +r[2], +r[3]];
  else if ((r = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(t))) [d, m, y] = [+r[1], +r[2], +r[3]];
  else return null;
  const date = new Date(y, m - 1, d, 12);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  // Today is never 'in the future', whatever the time: compare with the end of today.
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);
  return date.getTime() > endOfToday.getTime() ? null : date.getTime();
}

/** The form's way of writing a date back: 14/03/2026. */
export function formatDate(at: number): string {
  const d = new Date(at);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}
