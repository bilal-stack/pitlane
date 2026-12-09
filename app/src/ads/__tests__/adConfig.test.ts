import { AD_SCREENS, bannerUnitId, TEST_BANNER_ID } from '../adConfig';

// No Node types in this project (see backup.test.ts), so the calls the scan needs are declared.
declare const require: (id: string) => any;
declare const __dirname: string;
const { readdirSync, readFileSync, statSync } = require('fs') as {
  readdirSync(p: string): string[]; readFileSync(p: string, enc: 'utf8'): string; statSync(p: string): { isDirectory(): boolean };
};
const { join, relative, sep } = require('path') as { join(...parts: string[]): string; relative(a: string, b: string): string; sep: string };

describe('the ad unit', () => {
  it('uses the real unit only when it is well formed', () => {
    expect(bannerUnitId('ca-app-pub-1234567890123456/1234567890')).toBe('ca-app-pub-1234567890123456/1234567890');
    expect(bannerUnitId(undefined)).toBe(TEST_BANNER_ID);
    expect(bannerUnitId('')).toBe(TEST_BANNER_ID);
    // An app id pasted in place of a unit id, and a typo.
    expect(bannerUnitId('ca-app-pub-1234567890123456~1234567890')).toBe(TEST_BANNER_ID);
    expect(bannerUnitId('ca-app-pub-123456789012345/1234567890')).toBe(TEST_BANNER_ID);
  });
});

describe('where banners go', () => {
  const src = join(__dirname, '..', '..');
  const screens: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p); else if (/\.tsx$/.test(name)) screens.push(p);
    }
  };
  walk(join(src, 'app'));
  const withBanner = screens.filter((p) => readFileSync(p, 'utf8').includes('<AdBanner')).map((p) => relative(src, p).split(sep).join('/'));

  it('appear on exactly the parked screens listed', () => {
    expect(withBanner.sort()).toEqual([...AD_SCREENS].sort());
  });

  it('never on a screen used while driving', () => {
    const driving = ['app/(tabs)/dashboard.tsx', 'app/live.tsx', 'app/graph.tsx', 'app/hud.tsx', 'app/perf.tsx', 'app/(tabs)/trips.tsx', 'app/logger.tsx'];
    for (const d of driving) expect(withBanner).not.toContain(d);
  });
});
