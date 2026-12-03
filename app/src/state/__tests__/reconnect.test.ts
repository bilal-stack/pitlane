import { RECONNECT_DELAYS_MS, reconnectDelay, shouldReconnect } from '../reconnect';

describe('reconnect', () => {
  it('waits longer before each attempt, then stops', () => {
    const delays = RECONNECT_DELAYS_MS.map((_, i) => reconnectDelay(i + 1)!);
    expect(delays).toEqual([...delays].sort((a, b) => a - b));
    expect(reconnectDelay(0)).toBeNull();
    expect(reconnectDelay(RECONNECT_DELAYS_MS.length + 1)).toBeNull();
  });

  it('never reconnects the demo car or a session the driver ended', () => {
    expect(shouldReconnect('classic', false)).toBe(true);
    expect(shouldReconnect('ble', false)).toBe(true);
    expect(shouldReconnect('demo', false)).toBe(false);
    expect(shouldReconnect('classic', true)).toBe(false);
  });
});
