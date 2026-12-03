import { PIDS } from '../pids';
import { display, economyText, METRIC, toDistance, type Units } from '../units';

const IMPERIAL: Units = { distance: 'mi', temperature: 'F', pressure: 'psi', economy: 'mpg' };

describe('units', () => {
  it('leaves metric as the car sends it', () => {
    expect(display(PIDS.get(0x05)!, 88, METRIC)).toEqual({ text: '88', unit: '°C' });
    expect(display(PIDS.get(0x0d)!, 100, METRIC)).toEqual({ text: '100', unit: 'km/h' });
  });

  it('converts temperature, speed, distance and pressure', () => {
    expect(display(PIDS.get(0x05)!, 90, IMPERIAL)).toEqual({ text: '194', unit: '°F' });
    expect(display(PIDS.get(0x0d)!, 100, IMPERIAL)).toEqual({ text: '62', unit: 'mph' });
    expect(display(PIDS.get(0x31)!, 1609, IMPERIAL)).toEqual({ text: '1,000', unit: 'mi' });
    expect(display(PIDS.get(0x0b)!, 100, IMPERIAL)).toEqual({ text: '14.5', unit: 'psi' });
    expect(display(PIDS.get(0x0b)!, 100, { ...METRIC, pressure: 'bar' })).toEqual({ text: '1.00', unit: 'bar' });
    expect(toDistance(160.9344, IMPERIAL)).toBeCloseTo(100, 6);
  });

  it('keeps rpm and volts as they are', () => {
    expect(display(PIDS.get(0x0c)!, 2000, IMPERIAL)).toEqual({ text: '2,000', unit: 'rpm' });
  });

  it('shows economy as UK mpg', () => {
    expect(economyText(6, IMPERIAL)).toBe('47.1');
    expect(economyText(6, METRIC)).toBe('6.0');
    expect(economyText(null, METRIC)).toBe('—');
  });
});
