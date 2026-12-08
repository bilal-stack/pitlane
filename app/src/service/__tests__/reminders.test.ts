import { dateMoments, forgetUnsent, planReminders, recordSent, reminderBody, reminderKey, REMIND_HOUR } from '../reminders';
import type { ServiceItem } from '../serviceMath';

const DAY = 86_400_000;
const noon = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).getTime();
const item = (p: Partial<ServiceItem> = {}): ServiceItem => ({ id: 'oil', name: 'Oil and filter', everyKm: 15000, everyMonths: 12, lastKm: 50000, lastDate: noon(2026, 1, 10), ...p });

describe('dates', () => {
  it('reminds 30 days ahead and on the day, at nine in the morning', () => {
    const m = dateMoments(item());
    expect(m.map((x) => x.state)).toEqual(['soon', 'due']);
    const due = new Date(m[1].at);
    expect([due.getFullYear(), due.getMonth() + 1, due.getDate(), due.getHours()]).toEqual([2027, 1, 10, REMIND_HOUR]);
    expect(Math.round((m[1].at - m[0].at) / DAY)).toBe(30);
    expect(dateMoments(item({ everyMonths: null }))).toEqual([]);
  });
});

describe('the plan', () => {
  const now = noon(2026, 6, 1);

  it('schedules the date reminders still ahead and sends nothing yet', () => {
    const p = planReminders([item()], 52000, now, {});
    expect(p.now).toEqual([]);
    expect(p.later.map((r) => [r.state, r.title])).toEqual([['soon', 'Oil and filter is due soon'], ['due', 'Oil and filter is due']]);
    expect(p.later[0].body).toBe('30 days to go.');
    expect(p.later[1].body).toBe('Due today.');
  });

  it('sends at once when a trip takes it past the line, and only once', () => {
    const p = planReminders([item()], 64300, now, {}, { car: 'Golf' });
    expect(p.now.map((r) => [r.state, r.title, r.body])).toEqual([['soon', 'Golf: Oil and filter is due soon', '700 km to go, or 223 days to go, whichever comes first.']]);
    // Its date 'soon' is now behind it: only the date 'due' stays scheduled.
    expect(p.later.map((r) => r.state)).toEqual(['due']);
    const sent = recordSent({}, p, [item()]);
    expect(planReminders([item()], 64400, now, sent).now).toEqual([]);
    // Over the line: the 'due' goes out, and nothing more is scheduled.
    const due = planReminders([item()], 65200, now, sent);
    expect(due.now.map((r) => [r.state, r.body])).toEqual([['due', '200 km over, or 223 days to go, whichever comes first.']]);
    expect(due.later).toEqual([]);
  });

  it('does not send a scheduled reminder again once its time has passed', () => {
    const p = planReminders([item()], null, now, {});
    const sent = recordSent({}, p, [item()]);
    const after = noon(2026, 12, 20);
    // By then the item is due soon by date, but the phone already showed it.
    expect(planReminders([item()], null, after, sent).now).toEqual([]);
    // Rescheduling before it fired keeps it.
    expect(planReminders([item()], null, now + DAY, sent).later).toHaveLength(2);
  });

  it('starts afresh when the service is marked done', () => {
    const before = item();
    const sent = recordSent({}, planReminders([before], 65200, now, {}), [before]);
    const done = item({ lastKm: 65200, lastDate: now });
    expect(reminderKey(done, 'soon')).not.toBe(reminderKey(before, 'soon'));
    const p = planReminders([done], 79500, now + 100 * DAY, sent);
    expect(p.now.map((r) => r.state)).toEqual(['soon']);
  });

  it('forgets removed items, and what was still to come when switched off', () => {
    const p = planReminders([item()], null, now, {});
    const sent = recordSent({ 'gone|-|-|due': 1 }, p, [item()]);
    expect(Object.keys(sent)).toHaveLength(2);
    expect(forgetUnsent(sent, now)).toEqual({});
  });

  it('says nothing about an item with nothing to go on', () => {
    expect(planReminders([item({ lastKm: null, lastDate: null })], 1000, now, {})).toEqual({ now: [], later: [] });
    expect(reminderBody({ kmLeft: 0, daysLeft: null })).toBe('Due now by distance.');
    expect(reminderBody({ kmLeft: null, daysLeft: -1 })).toBe('1 day overdue.');
    expect(reminderBody({ kmLeft: 1609.344, daysLeft: null }, (km) => `${Math.round(km / 1.609344)} mi`)).toBe('1000 mi to go.');
  });
});
