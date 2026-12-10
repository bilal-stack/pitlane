// Backup and restore: every piece of the user's data in one file, to move to a new phone or keep
// somewhere safe. No React and no storage here: the screens read and write the keys.

export const BACKUP_APP = 'pitlane';
/** Raise when the file's shape changes in a way an older app could not read. */
export const BACKUP_FORMAT = 1;

/** Stored under exactly these keys. */
export const BACKUP_KEYS = [
  'settings:v1', 'garage:v1', 'trips:v1', 'trip-prefs:v1', 'perf:v1',
  'alerts:rules:v1', 'alerts:events:v1', 'sensor-logs',
] as const;

/** Stored per car or per log, under a key starting with one of these. */
export const BACKUP_PREFIXES = ['service:v1:', 'codes:v1:', 'fuel:v1:', 'costs:v1:', 'battery:v1:', 'readiness:v1:', 'sensor-log:', 'custom-sensors:v1:'] as const;

/**
 * Kept out on purpose: they belong to the phone, not to the user's data. The paired adapter's
 * Bluetooth address means nothing on another phone, onboarding is shown once per install, and
 * which service reminders this phone has shown or scheduled says nothing about another phone.
 * A purchase is restored from Google Play, never from a file (a file could be edited).
 */
export const DEVICE_KEYS = ['last-adapter', 'onboarded', 'service-reminders:v1', 'purchases:v1'] as const;

export const isBackupKey = (key: string) =>
  (BACKUP_KEYS as readonly string[]).includes(key) || BACKUP_PREFIXES.some((p) => key.startsWith(p));

export interface Backup {
  app: typeof BACKUP_APP;
  format: number;
  createdAt: number;
  /** Each stored value exactly as stored (a JSON string), by key. */
  entries: Record<string, string>;
}

/** The backup of everything stored, given every key and value in storage. */
export function makeBackup(stored: readonly (readonly [string, string | null])[], createdAt: number): Backup {
  const entries: Record<string, string> = {};
  for (const [k, v] of stored) if (v != null && isBackupKey(k)) entries[k] = v;
  return { app: BACKUP_APP, format: BACKUP_FORMAT, createdAt, entries };
}

export const backupFileName = (at: number) => {
  const d = new Date(at), p = (n: number) => String(n).padStart(2, '0');
  return `pitlane-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
};

/**
 * Reads a backup file and checks it before anything is replaced. Keys this app does not know
 * are dropped, and every value must itself be JSON, so a damaged or edited file is refused
 * whole rather than restored in part.
 */
export function parseBackup(text: string): { backup: Backup } | { error: string } {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return { error: 'This is not a Pitlane backup: the file could not be read.' }; }
  const b = data as Partial<Backup> | null;
  if (!b || typeof b !== 'object' || b.app !== BACKUP_APP || typeof b.entries !== 'object' || b.entries == null) {
    return { error: 'This is not a Pitlane backup.' };
  }
  if (typeof b.format !== 'number' || b.format > BACKUP_FORMAT) {
    return { error: 'This backup was made by a newer version of the app. Update the app, then try again.' };
  }
  const entries: Record<string, string> = {};
  for (const [k, v] of Object.entries(b.entries)) {
    if (!isBackupKey(k)) continue;
    if (typeof v !== 'string') return { error: 'This backup is damaged and cannot be restored.' };
    try { JSON.parse(v); } catch { return { error: 'This backup is damaged and cannot be restored.' }; }
    entries[k] = v;
  }
  if (!Object.keys(entries).length) return { error: 'This backup has nothing in it to restore.' };
  return { backup: { app: BACKUP_APP, format: b.format, createdAt: typeof b.createdAt === 'number' ? b.createdAt : 0, entries } };
}

/**
 * Restoring replaces the user's data with the backup's: everything in the backup is written,
 * and the user's data the backup does not have is removed, so nothing old is left mixed in.
 * Keys that belong to the phone are never touched.
 */
export function restorePlan(currentKeys: readonly string[], backup: Backup): { write: [string, string][]; remove: string[] } {
  return {
    write: Object.entries(backup.entries),
    remove: currentKeys.filter((k) => isBackupKey(k) && !(k in backup.entries)),
  };
}

export interface BackupContents {
  cars: number;
  trips: number;
  fillUps: number;
  serviceRecords: number;
  logs: number;
  alerts: number;
  batteryTests: number;
  expenses: number;
  customSensors: number;
}

const count = (raw: string | undefined, pick: (v: unknown) => unknown[] | undefined = (v) => (Array.isArray(v) ? v : undefined)) => {
  if (!raw) return 0;
  try { return pick(JSON.parse(raw))?.length ?? 0; } catch { return 0; }
};

/** What a backup holds, for the confirmation before restoring it. */
export function describeBackup(entries: Readonly<Record<string, string>>): BackupContents {
  const sum = (prefix: string, pick?: (v: unknown) => unknown[] | undefined) =>
    Object.entries(entries).filter(([k]) => k.startsWith(prefix)).reduce((a, [, v]) => a + count(v, pick), 0);
  return {
    cars: count(entries['garage:v1'], (v) => (v as { vehicles?: unknown[] })?.vehicles ?? (Array.isArray(v) ? v : undefined)),
    trips: count(entries['trips:v1']),
    fillUps: sum('fuel:v1:'),
    serviceRecords: sum('service:v1:', (v) => (v as { records?: unknown[] })?.records),
    logs: count(entries['sensor-logs']),
    alerts: count(entries['alerts:rules:v1']),
    batteryTests: sum('battery:v1:'),
    expenses: sum('costs:v1:'),
    customSensors: sum('custom-sensors:v1:'),
  };
}

/** "2 cars, 14 trips, 6 fill-ups", leaving out what is not there. */
export function contentsText(c: BackupContents): string {
  const parts: [number, string, string][] = [
    [c.cars, 'car', 'cars'], [c.trips, 'trip', 'trips'], [c.fillUps, 'fill-up', 'fill-ups'],
    [c.serviceRecords, 'service record', 'service records'], [c.logs, 'data log', 'data logs'], [c.alerts, 'alert', 'alerts'],
    [c.expenses, 'expense', 'expenses'], [c.batteryTests, 'battery test', 'battery tests'],
    [c.customSensors, 'custom sensor', 'custom sensors'],
  ];
  const said = parts.filter(([n]) => n > 0).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
  return said.length ? said.join(', ') : 'Settings only';
}
