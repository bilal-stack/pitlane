import {
  BACKUP_FORMAT, BACKUP_KEYS, BACKUP_PREFIXES, backupFileName, contentsText, describeBackup, DEVICE_KEYS,
  isBackupKey, makeBackup, parseBackup, restorePlan,
} from '../backup';

// The project has no Node types (they clash with React Native's timer types), so the few Node
// calls the source scan needs are declared here.
declare const require: (id: string) => any;
declare const __dirname: string;
const { readdirSync, readFileSync, statSync } = require('fs') as {
  readdirSync(p: string): string[]; readFileSync(p: string, enc: 'utf8'): string; statSync(p: string): { isDirectory(): boolean };
};
const { join } = require('path') as { join(...parts: string[]): string };

const stored: [string, string | null][] = [
  ['settings:v1', '{"keepAwake":false}'],
  ['garage:v1', '{"vehicles":[{"id":"a"},{"id":"b"}],"currentId":"a"}'],
  ['trips:v1', '[{"id":1},{"id":2},{"id":3}]'],
  ['fuel:v1:a', '[{"id":"f1"},{"id":"f2"}]'],
  ['fuel:v1:b', '[{"id":"f3"}]'],
  ['battery:v1:a', '[{"id":"t1"}]'],
  ['costs:v1:a', '[{"id":"c1"},{"id":"c2"}]'],
  ['service:v1:a', '{"items":[],"records":[{"id":"r"}],"readings":[]}'],
  ['sensor-logs', '[{"id":"1"}]'],
  ['sensor-log:1', '[{"t":1,"v":[1]}]'],
  ['last-adapter', '{"id":"AA:BB"}'],
  ['onboarded', '1'],
  ['someone-else', 'x'],
  ['alerts:rules:v1', null],
];

describe('making a backup', () => {
  it('takes the user data and leaves out what belongs to the phone', () => {
    const b = makeBackup(stored, 1000);
    expect(b).toMatchObject({ app: 'pitlane', format: BACKUP_FORMAT, createdAt: 1000 });
    expect(Object.keys(b.entries).sort()).toEqual(['battery:v1:a', 'costs:v1:a', 'fuel:v1:a', 'fuel:v1:b', 'garage:v1', 'sensor-log:1', 'sensor-logs', 'service:v1:a', 'settings:v1', 'trips:v1']);
    expect(b.entries['trips:v1']).toBe(stored[2][1]);
  });

  it('is named by local date', () => {
    expect(backupFileName(new Date(2026, 11, 4, 23, 30).getTime())).toBe('pitlane-backup-2026-12-04.json');
  });
});

describe('reading a backup file', () => {
  const good = JSON.stringify(makeBackup(stored, 1000));

  it('reads back what was made', () => {
    const r = parseBackup(good);
    expect('backup' in r && r.backup.entries).toEqual(makeBackup(stored, 1000).entries);
  });

  it('refuses anything that is not a whole, readable backup from this app', () => {
    expect(parseBackup('hello')).toEqual({ error: 'This is not a Pitlane backup: the file could not be read.' });
    expect(parseBackup('{"app":"other","format":1,"entries":{}}')).toEqual({ error: 'This is not a Pitlane backup.' });
    expect(parseBackup('{"app":"pitlane","format":99,"entries":{"trips:v1":"[]"}}')).toMatchObject({ error: expect.stringMatching(/newer version/) });
    expect(parseBackup('{"app":"pitlane","format":1,"entries":{"trips:v1":"[broken"}}')).toEqual({ error: 'This backup is damaged and cannot be restored.' });
    expect(parseBackup('{"app":"pitlane","format":1,"entries":{"trips:v1":[]}}')).toEqual({ error: 'This backup is damaged and cannot be restored.' });
    expect(parseBackup('{"app":"pitlane","format":1,"entries":{"last-adapter":"{}"}}')).toEqual({ error: 'This backup has nothing in it to restore.' });
  });

  it('drops keys this app does not know rather than writing them', () => {
    const r = parseBackup('{"app":"pitlane","format":1,"createdAt":5,"entries":{"trips:v1":"[]","evil":"{}","last-adapter":"{}"}}');
    expect('backup' in r && Object.keys(r.backup.entries)).toEqual(['trips:v1']);
  });
});

describe('restoring', () => {
  it('writes the backup and removes user data it does not have, never phone keys', () => {
    const b = makeBackup([['trips:v1', '[]'], ['fuel:v1:a', '[]']], 1);
    const plan = restorePlan(['trips:v1', 'fuel:v1:old', 'codes:v1:old', 'last-adapter', 'onboarded', 'someone-else'], b);
    expect(plan.write).toEqual([['trips:v1', '[]'], ['fuel:v1:a', '[]']]);
    expect(plan.remove).toEqual(['fuel:v1:old', 'codes:v1:old']);
  });

  it('says what a backup holds before restoring it', () => {
    const c = describeBackup(makeBackup(stored, 1).entries);
    expect(c).toEqual({ cars: 2, trips: 3, fillUps: 3, serviceRecords: 1, logs: 1, alerts: 0, batteryTests: 1, expenses: 2, customSensors: 0 });
    expect(contentsText(c)).toBe('2 cars, 3 trips, 3 fill-ups, 1 service record, 1 data log, 2 expenses, 1 battery test');
    expect(contentsText(describeBackup({ 'settings:v1': '{}' }))).toBe('Settings only');
  });
});

/**
 * Every storage key in the app's source must be either backed up or deliberately left out.
 * Without this, a new feature's data would be silently missing from every backup.
 */
describe('every stored key is accounted for', () => {
  const root = join(__dirname, '..', '..');
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) { if (name !== '__tests__') walk(p); } else if (/\.tsx?$/.test(name)) files.push(p);
    }
  };
  walk(root);
  // Key-looking string literals beside AsyncStorage, and constants named like keys.
  const literals = new Set<string>();
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    if (!src.includes('AsyncStorage') || f.includes(join('backup', ''))) continue;
    for (const m of src.matchAll(/(?:const [A-Z_]*(?:KEY|KEYS|INDEX|TRIPS|PREFS|ONBOARDED|ADAPTER)[A-Z_]* = |['`(]\s*)(['`])([a-z][a-z-]*(?::[a-z0-9-]+)*:?)(?:\$\{[^}]*\})?\1/g)) {
      const key = m[2];
      if (/^[a-z]+(-[a-z]+)*(:[a-z0-9]+)*:?$/.test(key) && (key.includes(':') || key.includes('-') || key === 'onboarded')) literals.add(key);
    }
    // Per-car and per-log keys built from a template: `fuel:v1:${id}`.
    for (const m of src.matchAll(/`([a-z][a-z-]*(?::[a-z0-9-]+)*:)\$\{/g)) literals.add(m[1]);
  }

  it('finds the keys it should (the guard itself works)', () => {
    expect([...literals]).toEqual(expect.arrayContaining(['settings:v1', 'trips:v1', 'last-adapter', 'onboarded', 'sensor-logs', 'fuel:v1:', 'costs:v1:', 'battery:v1:', 'readiness:v1:', 'service:v1:', 'custom-sensors:v1:', 'codes:v1:', 'sensor-log:']));
  });

  it.each([...literals])('%s', (key) => {
    const known = isBackupKey(key) || (DEVICE_KEYS as readonly string[]).includes(key) || BACKUP_PREFIXES.includes(key as never) || (BACKUP_KEYS as readonly string[]).includes(key);
    expect(known).toBe(true);
  });
});
