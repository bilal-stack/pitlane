/**
 * When the link to the adapter drops on its own (engine cranked, adapter bumped, phone walked
 * out of range), the app tries to open it again by itself: a few times, waiting longer each
 * time, then gives up and leaves a button. Trying for ever would keep Bluetooth busy and drain
 * the battery after the driver has parked and walked away.
 */
export const RECONNECT_DELAYS_MS = [2000, 5000, 10000, 20000];

/** How long to wait before attempt `n` (1-based), or null once there are no attempts left. */
export function reconnectDelay(attempt: number): number | null {
  return attempt >= 1 && attempt <= RECONNECT_DELAYS_MS.length ? RECONNECT_DELAYS_MS[attempt - 1] : null;
}

/** The demo car cannot drop, and a session the driver ended themself must stay ended. */
export function shouldReconnect(kind: 'classic' | 'ble' | 'demo', endedByUser: boolean): boolean {
  return kind !== 'demo' && !endedByUser;
}
