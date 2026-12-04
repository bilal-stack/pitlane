import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { demoCar } from '../transport/simulator';
import { addFix, gpsStatus, type GpsFix, type GpsStatus } from './gps';

export interface GpsState {
  fixes: GpsFix[];
  status: GpsStatus;
  /** Set when the location permission was refused or GPS could not start. */
  problem: string | null;
}

const OFF: GpsState = { fixes: [], status: { kind: 'off' }, problem: null };

/**
 * The phone's GPS speed while `on`, asking for the location permission the first time. With the
 * demo car it is a pretend GPS that follows the demo's true speed once a second, like a phone.
 * Nothing is stored: fixes live only while the screen is open.
 */
export function useGps(on: boolean, demo: boolean): GpsState {
  const [state, setState] = useState<GpsState>(OFF);

  useEffect(() => {
    if (!on) return;
    let live = true;
    const push = (fix: GpsFix) => {
      if (!live) return;
      setState((s) => {
        const fixes = addFix(s.fixes, fix);
        return { fixes, status: gpsStatus(fixes, fix.t), problem: null };
      });
    };

    if (demo) {
      const id = setInterval(() => {
        const car = demoCar();
        if (car) push({ t: Date.now(), speed: car.trueSpeed(), accuracy: 4 });
      }, 1000);
      return () => { live = false; clearInterval(id); setState(OFF); };
    }

    let sub: Location.LocationSubscription | null = null;
    (async () => {
      const perm = await Location.requestForegroundPermissionsAsync().catch(() => null);
      if (!live) return;
      if (!perm?.granted) {
        setState({ ...OFF, problem: 'Location permission was not given, so the car’s own speed is used. Allow it in the phone’s app settings to use GPS.' });
        return;
      }
      try {
        sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 100, distanceInterval: 0 },
          (l) => push({
            t: l.timestamp,
            // Android gives -1 or null when it has no speed yet.
            speed: l.coords.speed != null && l.coords.speed >= 0 ? l.coords.speed * 3.6 : null,
            accuracy: l.coords.accuracy ?? null,
          }),
        );
        if (!live) sub.remove();
      } catch {
        if (live) setState({ ...OFF, problem: 'GPS could not be started. Is location turned on in the phone’s quick settings?' });
      }
    })();
    return () => { live = false; sub?.remove(); setState(OFF); };
  }, [on, demo]);

  return on ? state : OFF;
}
