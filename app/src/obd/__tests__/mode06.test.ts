import { formatMode06, groupTests, midName, parseMode06, supportedMids } from '../mode06';

const rec = (mid: number, tid: number, uas: number, v: number, min: number, max: number) =>
  [mid, tid, uas, v >> 8, v & 0xff, min >> 8, min & 0xff, max >> 8, max & 0xff];

describe('mode 06', () => {
  it('scales values and limits by the unit id', () => {
    // O2 B1S1 rich-to-lean threshold: 0x0D2C counts * 0.122 mV = 411.4 mV, inside 0..0x1FFF.
    const [t] = parseMode06([0x46, ...rec(0x01, 0x01, 0x0a, 0x0d2c, 0, 0x1fff)]);
    expect(t.value).toBeCloseTo(411.384, 3);
    expect(t.unit).toBe('mV');
    expect(t.max).toBeCloseTo(999.302, 3);
    expect(t.pass).toBe(true);
  });

  it('reads several records in one answer, skips bitmask records and judges each', () => {
    const tests = parseMode06([0x46,
      ...rec(0x00, 0x00, 0x00, 0xffff, 0, 0),   // a bitmask echo, not a test
      ...rec(0x21, 0x80, 0x01, 0x0120, 0, 0x00ff), // catalyst: 288 over a max of 255 -> fails
      ...rec(0xa2, 0x0b, 0x24, 3, 0, 20),          // 3 misfires, allowed up to 20
    ]);
    expect(tests.map((t) => [t.mid, t.pass])).toEqual([[0x21, false], [0xa2, true]]);
    expect(tests[1].unit).toBe('counts');
  });

  it('reads signed ids as negative numbers, and judges on the signed raw values', () => {
    // 0x8C: signed V, 0.01 per bit. -1.00 V within -2.00..+2.00.
    const [t] = parseMode06([0x46, ...rec(0x31, 0x01, 0x8c, 0x10000 - 100, 0x10000 - 200, 200)]);
    expect(t.value).toBeCloseTo(-1, 6);
    expect(t.min).toBeCloseTo(-2, 6);
    expect(t.pass).toBe(true);
  });

  it('keeps an unknown unit id as raw counts and says so', () => {
    const [t] = parseMode06([0x46, ...rec(0x01, 0x05, 0x7a, 500, 0, 1000)]);
    expect([t.known, t.value, t.unit]).toEqual([false, 500, '']);
  });

  it('ignores a cut-off record and answers that are not mode 06', () => {
    expect(parseMode06([0x46, 0x01, 0x01, 0x0a, 0x00])).toEqual([]);
    expect(parseMode06([0x41, 0x00])).toEqual([]);
    expect(parseMode06(null)).toEqual([]);
  });

  it('decodes the supported-monitor bitmask', () => {
    // 01 and 21 set; the last bit says ask "0620" too.
    const r = supportedMids(0x00, [0x46, 0x00, 0x80, 0x00, 0x00, 0x01]);
    expect(r).toEqual({ mids: [0x01], more: true });
    expect(supportedMids(0x20, [0x46, 0x20, 0x80, 0x00, 0x00, 0x00])).toEqual({ mids: [0x21], more: false });
  });

  it('names monitors and groups tests in monitor order', () => {
    expect(midName(0x06)).toBe('O2 sensor, bank 2 sensor 2');
    expect(midName(0x42)).toBe('O2 sensor heater, bank 1 sensor 2');
    expect(midName(0xa4)).toBe('Misfire, cylinder 3');
    expect(midName(0xee)).toBe('Monitor EE');
    const g = groupTests(parseMode06([0x46, ...rec(0x21, 1, 1, 1, 0, 2), ...rec(0x01, 1, 1, 1, 0, 2), ...rec(0x21, 2, 1, 1, 0, 2)]));
    expect(g.map((x) => [x.mid, x.tests.length])).toEqual([[0x01, 1], [0x21, 2]]);
  });

  it('shows as many decimals as one raw step has', () => {
    expect([formatMode06(411.384, 0.122), formatMode06(38, 1), formatMode06(1.2345, 0.01), formatMode06(0.123456, 0.0000305), formatMode06(1200, 10)])
      .toEqual(['411.4', '38', '1.23', '0.1235', '1,200']);
  });
});
