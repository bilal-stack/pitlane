import type { BatteryTest } from '../../battery/batteryMath';
import type { ServiceItem } from '../../service/serviceMath';
import { widgetData, type WidgetInput } from '../widgetData';

const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const dist = (km: number) => `${Math.round(km).toLocaleString('en-GB')} km`;
const oil: ServiceItem = { id: 'oil', name: 'Oil and filter', everyKm: 15000, everyMonths: 12, lastKm: 50000, lastDate: at(2026, 3, 14) };
const test: BatteryTest = { id: 'b', at: at(2026, 12, 3), rest: 12.62, crank: 10.4, charging: 14.1, load: 13.9 };
const base: WidgetInput = { carName: 'Golf', items: [], odo: null, batteryTests: [], trips: [], now: at(2026, 12, 8), dist };

describe('the widget', () => {
  it('says plainly when there is nothing yet', () => {
    const w = widgetData({ ...base, carName: null });
    expect(w.title).toBe('Pitlane');
    expect(w.rows.map((r) => [r.label, r.value, r.tone])).toEqual([
      ['Service', 'No reminders set', 'muted'],
      ['Battery', 'Not tested yet', 'muted'],
      ['Last trip', 'None recorded yet', 'muted'],
      ['December', '0 km in 0 trips', 'muted'],
    ]);
  });

  it('writes dates out, so a line stays true until the app updates it', () => {
    const w = widgetData({
      ...base, items: [oil], odo: 64300, batteryTests: [test],
      trips: [{ startedAt: at(2026, 12, 2), distanceKm: 30 }, { startedAt: at(2026, 12, 7, 18, 5), distanceKm: 14.2 }, { startedAt: at(2026, 11, 30), distanceKm: 99 }],
    });
    expect(w.rows.map((r) => [r.value, r.tone])).toEqual([
      ['Oil and filter in 700 km or by 14 Mar 2027', 'warn'],
      ['Good, 12.6 V (3 Dec)', 'ok'],
      ['14 km, 7 Dec 18:05', 'ok'],
      ['44 km in 2 trips', 'ok'],
    ]);
  });

  it('puts the most urgent job first, and says when it is due', () => {
    const tyres: ServiceItem = { id: 't', name: 'Tyre rotation', everyKm: 10000, everyMonths: null, lastKm: 60000, lastDate: null };
    const freshOil = { ...oil, lastKm: 68000 };
    expect(widgetData({ ...base, items: [freshOil, tyres], odo: 70500 }).rows[0]).toEqual({ label: 'Service', value: 'Tyre rotation is due', tone: 'bad' });
    expect(widgetData({ ...base, items: [oil, tyres], odo: 70500 }).rows[0].value).toMatch(/ and 1 more are due$/);
    expect(widgetData({ ...base, items: [{ ...oil, lastKm: null, lastDate: null }] }).rows[0].value).toBe('Set when each job was last done');
  });

  it('flags a weak battery', () => {
    expect(widgetData({ ...base, batteryTests: [{ ...test, crank: 9.0 }] }).rows[1]).toMatchObject({ value: 'Needs attention, 12.6 V (3 Dec)', tone: 'bad' });
  });
});
