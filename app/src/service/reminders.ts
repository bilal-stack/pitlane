// Service reminders as phone notifications. Pure: works out what to say and when; the hook in
// useServiceReminders.ts delivers it. Two kinds of moment:
//  - by date, known in advance, so scheduled with the phone (it fires even with the app closed);
//  - by distance, which only moves when a trip is recorded, so sent the moment the estimate
//    crosses the line.
// Each reminder has a key made of the item, its last service and the state ('soon' or 'due'), so
// it is sent once, and marking the item done starts afresh.
import { addMonths, dueStatus, SOON_DAYS, type Due, type ServiceItem } from './serviceMath';

/** Scheduled reminders arrive at this hour, local time. */
export const REMIND_HOUR = 9;
const DAY = 86_400_000;

export type RemindState = 'soon' | 'due';
export interface Reminder {
  key: string;
  itemId: string;
  state: RemindState;
  /** When it should arrive; for one sent now, now. */
  at: number;
  title: string;
  body: string;
}

/** Key -> when it was (or is scheduled to be) delivered. */
export type Sent = Record<string, number>;

export const reminderKey = (item: ServiceItem, state: RemindState) => `${item.id}|${item.lastDate ?? '-'}|${item.lastKm ?? '-'}|${state}`;

const atHour = (t: number) => {
  const d = new Date(t);
  d.setHours(REMIND_HOUR, 0, 0, 0);
  return d.getTime();
};

/** The two dates an item becomes due soon and due by time, at the reminder hour. */
export function dateMoments(item: ServiceItem): { state: RemindState; at: number }[] {
  if (item.everyMonths == null || item.lastDate == null) return [];
  const due = addMonths(item.lastDate, item.everyMonths);
  return [
    { state: 'soon', at: atHour(due - SOON_DAYS * DAY) },
    { state: 'due', at: atHour(due) },
  ];
}

const fmtKm = (km: number) => `${Math.round(Math.abs(km)).toLocaleString('en-GB')} km`;
const fmtDays = (d: number) => (Math.abs(d) === 1 ? '1 day' : `${Math.abs(d)} days`);

export function reminderTitle(name: string, state: RemindState, car?: string): string {
  return `${car ? `${car}: ` : ''}${name} ${state === 'due' ? 'is due' : 'is due soon'}`;
}

/** The sentence under the title, from how far the item has to go. */
export function reminderBody(due: Pick<Due, 'kmLeft' | 'daysLeft'>, dist: (km: number) => string = fmtKm): string {
  const parts: string[] = [];
  if (due.kmLeft != null) parts.push(due.kmLeft > 0 ? `${dist(due.kmLeft)} to go` : due.kmLeft < 0 ? `${dist(-due.kmLeft)} over` : 'due now by distance');
  if (due.daysLeft != null) parts.push(due.daysLeft > 0 ? `${fmtDays(due.daysLeft)} to go` : due.daysLeft < 0 ? `${fmtDays(due.daysLeft)} overdue` : 'due today');
  if (!parts.length) return 'Open Service to see it.';
  const s = parts.join(', or ');
  return `${s[0].toUpperCase()}${s.slice(1)}${parts.length > 1 ? ', whichever comes first.' : '.'}`;
}

/**
 * What to send now and what to schedule. `now`: items soon or due at this moment whose reminder
 * has not been sent. `later`: the date moments still ahead, skipping any no more urgent than the
 * item already is (a 'soon' after it is due would be backwards) and any already delivered.
 */
export interface PlanOptions {
  /** The car's name, when there are several. */
  car?: string;
  /** Writes a distance in the user's units; km by default. */
  dist?: (km: number) => string;
}

export function planReminders(items: ServiceItem[], odo: number | null, now: number, sent: Sent, { car, dist }: PlanOptions = {}): { now: Reminder[]; later: Reminder[] } {
  const out = { now: [] as Reminder[], later: [] as Reminder[] };
  for (const item of items) {
    const d = dueStatus(item, odo, now);
    const current: RemindState | null = d.state === 'due' ? 'due' : d.state === 'soon' ? 'soon' : null;
    if (current) {
      const key = reminderKey(item, current);
      // Sent already, unless only scheduled for later: the trip got there first, and the plan's
      // caller cancels the scheduled one when it schedules `later` afresh.
      const was = sent[key];
      if (was == null || was > now) out.now.push({ key, itemId: item.id, state: current, at: now, title: reminderTitle(item.name, current, car), body: reminderBody(d, dist) });
    }
    for (const m of dateMoments(item)) {
      if (m.at <= now || current === 'due' || (current === 'soon' && m.state === 'soon')) continue;
      const key = reminderKey(item, m.state);
      const was = sent[key];
      if (was != null && was <= now) continue;
      const daysLeft = m.state === 'due' ? 0 : SOON_DAYS;
      out.later.push({ key, itemId: item.id, state: m.state, at: m.at, title: reminderTitle(item.name, m.state, car), body: reminderBody({ kmLeft: null, daysLeft }) });
    }
  }
  return out;
}

/**
 * The record after a plan was delivered: what went out now, what was scheduled, and nothing for
 * items that no longer exist. A scheduled reminder counts as delivered once its time has passed.
 */
export function recordSent(sent: Sent, plan: { now: Reminder[]; later: Reminder[] }, items: ServiceItem[]): Sent {
  const ids = new Set(items.map((i) => i.id));
  const next: Sent = {};
  for (const [k, at] of Object.entries(sent)) if (ids.has(k.split('|')[0])) next[k] = at;
  for (const r of [...plan.now, ...plan.later]) next[r.key] = r.at;
  return next;
}

/** When reminders are switched off nothing scheduled will arrive, so forget what had not yet. */
export function forgetUnsent(sent: Sent, now: number): Sent {
  return Object.fromEntries(Object.entries(sent).filter(([, at]) => at <= now));
}
