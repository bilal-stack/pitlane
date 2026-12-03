import { appendPoint, seriesPath, seriesStats, windowOf, type Point } from '../series';

const pt = (t: number, rpm: number | null, speed: number | null = null): Point => ({ t, v: { 0x0c: rpm, 0x0d: speed } });

describe('graph buffer', () => {
  it('keeps only what the longest window needs, without changing the old array', () => {
    const before = [pt(0, 800), pt(1000, 900), pt(2000, 1000)];
    const after = appendPoint(before, pt(3000, 1100), 1500);
    expect(after.map((p) => p.t)).toEqual([2000, 3000]);
    expect(before).toHaveLength(3);
  });

  it('shows a window that ends at the newest point', () => {
    expect(windowOf([], 30_000)).toBeNull();
    const w = windowOf([pt(0, 1), pt(20_000, 2), pt(40_000, 3)], 30_000)!;
    expect(w).toMatchObject({ start: 10_000, end: 40_000 });
    expect(w.shown.map((p) => p.t)).toEqual([20_000, 40_000]);
  });

  it('draws each sensor on its own scale, skipping missing values', () => {
    const shown = [pt(0, 1000), pt(500, null), pt(1000, 3000)];
    // Lowest value at the bottom (height - 4), highest at the top (4).
    expect(seriesPath(shown, 0x0c, 0, 1000, 100, 50)).toBe('M0.0 46.0 L100.0 4.0');
    expect(seriesPath(shown, 0x0d, 0, 1000, 100, 50)).toBeNull();
  });

  it('draws a flat sensor along the bottom instead of dividing by zero', () => {
    expect(seriesPath([pt(0, 50), pt(1000, 50)], 0x0c, 0, 1000, 100, 50)).toBe('M0.0 46.0 L100.0 46.0');
  });

  it('gives min, average and max over the shown points', () => {
    expect(seriesStats([pt(0, 1000), pt(1, null), pt(2, 3000)], 0x0c)).toEqual({ min: 1000, avg: 2000, max: 3000 });
    expect(seriesStats([pt(0, 1000)], 0x0d)).toEqual({});
  });
});
