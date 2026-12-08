import { useEffect } from 'react';
import { AppState } from 'react-native';
import { updateWidget, WIDGET_SUPPORTED } from '../../modules/pitlane-widget';
import { distanceUnit, toDistance } from '../obd/units';
import { useBatteryTests } from '../state/battery';
import { useGarage } from '../state/garage';
import { useService } from '../state/service';
import { useSettings } from '../state/settings';
import { useTrips } from '../state/trips';
import { widgetData } from './widgetData';

/**
 * Sends the home-screen widget its lines whenever what it shows changes, and when the app comes
 * back to the front (a new month, a date passed). Renders nothing; does nothing on the web.
 */
export function WidgetSync() {
  if (!WIDGET_SUPPORTED) return null;
  return <Sync />;
}

function Sync() {
  const { current } = useGarage();
  const { items, odo, ready } = useService();
  const { tests, ready: batteryReady } = useBatteryTests();
  const { trips } = useTrips();
  const { units } = useSettings();

  useEffect(() => {
    // Before the car's books have loaded the lists are empty, not known to be empty.
    if (!ready || !batteryReady) return;
    const send = () => updateWidget(widgetData({
      carName: current?.name ?? null,
      items, odo, batteryTests: tests,
      trips: trips.map((t) => ({ startedAt: t.startedAt, distanceKm: t.stats.distanceKm })),
      now: Date.now(),
      dist: (km) => `${Math.round(toDistance(km, units)).toLocaleString('en-GB')} ${distanceUnit(units)}`,
    }));
    send();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') send(); });
    return () => sub.remove();
  }, [current?.name, items, odo, tests, trips, units, ready, batteryReady]);

  return null;
}
