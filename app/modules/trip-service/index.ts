// Pitlane's own Android module: a foreground service that keeps trip recording going with the
// screen off. Absent on the web and in tests, where every call does nothing.
import { requireOptionalNativeModule } from 'expo';

interface Native {
  start(title: string, text: string): boolean;
  stop(): void;
  isRunning(): boolean;
}

const native = requireOptionalNativeModule<Native>('TripService');

/** True where the app can keep recording in the background (the Android app). */
export const BACKGROUND_SUPPORTED = native != null;

/** Starts or updates the service's notification. False if it could not start. */
export function startTripService(title: string, text: string): boolean {
  try { return native?.start(title, text) ?? false; } catch { return false; }
}

export function stopTripService(): void {
  try { native?.stop(); } catch { /* not running */ }
}

export const tripServiceRunning = (): boolean => { try { return native?.isRunning() ?? false; } catch { return false; } };
