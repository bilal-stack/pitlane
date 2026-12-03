import { PIDS } from '../pids';
import { display, economyText, fromUnits, METRIC, toDistance, toUnits, type Units } from '../units';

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

describe('converting a sensor both ways', () => {
  const IMPERIAL: Units = { distance: 'mi', temperature: 'F', pressure: 'psi', economy: 'mpg' };
  const BAR: Units = { ...METRIC, pressure: 'bar' };
  const pid = (n: number) => PIDS.get(n)!;

  it('matches what the screen shows', () => {
    expect(toUnits(pid(0x05), 100, IMPERIAL)).toBe(212);
    expect(toUnits(pid(0x0d), 160.9344, IMPERIAL)).toBeCloseTo(100);
    expect(toUnits(pid(0x0b), 250, BAR)).toBe(2.5);
    expect(toUnits(pid(0x0c), 3000, IMPERIAL)).toBe(3000);
  });

  it('turns a typed number back into what the car sends', () => {
    for (const [p, u] of [[0x05, IMPERIAL], [0x0d, IMPERIAL], [0x0b, IMPERIAL], [0x0b, BAR], [0x31, IMPERIAL], [0x42, IMPERIAL]] as const) {
      expect(fromUnits(pid(p), toUnits(pid(p), 87.5, u), u)).toBeCloseTo(87.5, 6);
    }
    expect(fromUnits(pid(0x05), 221, IMPERIAL)).toBeCloseTo(105);
  });
});
