import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { cancelScheduled, mayNotify, notify, onNotificationTap } from '../notify/notify';
import { distanceUnit, toDistance } from '../obd/units';
import { useGarage } from '../state/garage';
import { useService } from '../state/service';
import { useSettings } from '../state/settings';
import { forgetUnsent, planReminders, recordSent, type Sent } from './reminders';

const KEY = 'service-reminders:v1';
/** Per car: which reminders this phone has shown or scheduled. */
type Store = Record<string, Sent>;
const idFor = (car: string, key: string) => `svc-${car}-${key.replace(/[^a-zA-Z0-9]/g, '_')}`;

/**
 * Delivers the current car's service reminders as notifications: whatever is due now at once,
 * and the date reminders still ahead scheduled with the phone. Runs again when the book or the
 * odometer estimate changes (a trip recorded, a job marked done) and when the app comes back.
 * Renders nothing.
 */
export function ServiceReminders() {
  const { items, odo, ready } = useService();
  const { current, vehicles } = useGarage();
  const { serviceReminders, units } = useSettings();
  const car = current?.id ?? 'default';
  const carName = vehicles.length > 1 ? current?.name : undefined;
  const queue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => onNotificationTap((url) => router.push(url as Href)), []);

  useEffect(() => {
    if (!ready) return;
    const run = async () => {
      const store: Store = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}');
      const sent = store[car] ?? {};
      const prefix = `svc-${car}-`;
      const now = Date.now();
      if (!serviceReminders || !(await mayNotify())) {
        await cancelScheduled(prefix);
        store[car] = forgetUnsent(sent, now);
      } else {
        const dist = (km: number) => `${Math.round(toDistance(km, units)).toLocaleString('en-US')} ${distanceUnit(units)}`;
        const plan = planReminders(items, odo, now, sent, { car: carName, dist });
        await cancelScheduled(prefix);
        for (const r of [...plan.now, ...plan.later]) {
          await notify({ id: idFor(car, r.key), title: r.title, body: r.body, url: '/service', at: r.at > now ? r.at : undefined });
        }
        store[car] = recordSent(sent, plan, items);
      }
      await AsyncStorage.setItem(KEY, JSON.stringify(store));
    };
    const go = () => { queue.current = queue.current.then(run).catch(() => undefined); };
    go();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') go(); });
    return () => sub.remove();
  }, [ready, items, odo, car, carName, serviceReminders, units]);

  return null;
}
