// When the Android trip service should run, and what its notification says. Pure.

export interface ServiceInput {
  /** The 'keep recording in the background' setting. */
  enabled: boolean;
  /** The phone can (the Android app, with the native module). */
  supported: boolean;
  connected: boolean;
  recording: { durationS: number; distanceKm: number } | null;
  autoTrips: boolean;
}

/**
 * Runs while a trip is recording, and while automatic trips wait for the car to move off (else
 * a trip could not start by itself with the screen off). Never without a connection.
 */
export const wantsService = (s: ServiceInput) => s.enabled && s.supported && s.connected && (s.recording != null || s.autoTrips);

/**
 * The notification. Its text changes only every tenth of a distance unit or minute, so the phone
 * is not asked to redraw it every second.
 */
export function serviceNote(s: ServiceInput, dist: (km: number) => string): { title: string; text: string } {
  if (!s.recording) return { title: 'Waiting for you to drive off', text: 'A trip starts by itself when the car moves.' };
  const min = Math.max(0, Math.floor(s.recording.durationS / 60));
  return { title: 'Recording a trip', text: `${dist(s.recording.distanceKm)} · ${min} min` };
}
