// What the home-screen widget shows. Pure: worked out here from the app's own data, handed to the
// native widget as JSON (modules/pitlane-widget). The widget only redraws when the app sends it
// something new, so it never says "in 25 days" or "today": dates are written out, and every line
// still reads true a week later.
import { overall, type BatteryTest } from '../battery/batteryMath';
import { addMonths, byUrgency, type ServiceItem } from '../service/serviceMath';

export type WidgetTone = 'ok' | 'warn' | 'bad' | 'muted';
export interface WidgetRow { label: string; value: string; tone: WidgetTone }
export interface WidgetData { title: string; rows: WidgetRow[] }

export interface WidgetInput {
  carName: string | null;
  items: ServiceItem[];
  odo: number | null;
  /** Newest first. */
  batteryTests: BatteryTest[];
  /** The current car's trips, in any order. */
  trips: { startedAt: number; distanceKm: number }[];
  now: number;
  dist: (km: number) => string;
}

const day = (t: number, now: number) =>
  new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(new Date(t).getFullYear() !== new Date(now).getFullYear() ? { year: 'numeric' } : {}) });
const clock = (t: number) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

function serviceRow(items: ServiceItem[], odo: number | null, now: number, dist: (km: number) => string): WidgetRow {
  const ranked = byUrgency(items, odo, now);
  const top = ranked[0];
  if (!top || top.due.state === 'unknown') return { label: 'Service', value: items.length ? 'Set when each job was last done' : 'No reminders set', tone: 'muted' };
  const { item, due } = top;
  const dueCount = ranked.filter((r) => r.due.state === 'due').length;
  if (dueCount > 1) return { label: 'Service', value: `${item.name} and ${dueCount - 1} more are due`, tone: 'bad' };
  if (due.state === 'due') return { label: 'Service', value: `${item.name} is due`, tone: 'bad' };
  const parts: string[] = [];
  if (due.kmLeft != null) parts.push(`in ${dist(due.kmLeft)}`);
  if (item.everyMonths != null && item.lastDate != null) parts.push(`by ${day(addMonths(item.lastDate, item.everyMonths), now)}`);
  return { label: 'Service', value: `${item.name} ${parts.join(' or ')}`, tone: due.state === 'soon' ? 'warn' : 'ok' };
}

function batteryRow(tests: BatteryTest[], now: number): WidgetRow {
  const t = tests[0];
  const o = t && overall(t);
  if (!t || !o) return { label: 'Battery', value: 'Not tested yet', tone: 'muted' };
  const word = o.tone === 'ok' ? 'Good' : o.tone === 'warn' ? 'Keep an eye on it' : 'Needs attention';
  const volts = t.rest ?? t.charging;
  return { label: 'Battery', value: `${word}${volts != null ? `, ${volts.toFixed(1)} V` : ''} (${day(t.at, now)})`, tone: o.tone };
}

export function widgetData(i: WidgetInput): WidgetData {
  const last = i.trips.reduce<WidgetInput['trips'][number] | undefined>((a, t) => (!a || t.startedAt > a.startedAt ? t : a), undefined);
  const month = new Date(i.now);
  const inMonth = i.trips.filter((t) => {
    const d = new Date(t.startedAt);
    return d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth();
  });
  const monthKm = inMonth.reduce((a, t) => a + t.distanceKm, 0);
  const monthName = month.toLocaleDateString('en-GB', { month: 'long' });
  return {
    title: i.carName ?? 'Pitlane',
    rows: [
      serviceRow(i.items, i.odo, i.now, i.dist),
      batteryRow(i.batteryTests, i.now),
      last
        ? { label: 'Last trip', value: `${i.dist(last.distanceKm)}, ${day(last.startedAt, i.now)} ${clock(last.startedAt)}`, tone: 'ok' }
        : { label: 'Last trip', value: 'None recorded yet', tone: 'muted' },
      { label: monthName, value: `${i.dist(monthKm)} in ${inMonth.length} trip${inMonth.length === 1 ? '' : 's'}`, tone: inMonth.length ? 'ok' : 'muted' },
    ],
  };
}
