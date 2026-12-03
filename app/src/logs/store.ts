import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LogColumn, SensorLog } from './logMath';

/** What the list shows; the rows stay in their own key until a log is opened or exported. */
export interface LogMeta {
  id: string;
  startedAt: number;
  endedAt: number;
  vehicleId?: string;
  columns: LogColumn[];
  rowCount: number;
}

const INDEX = 'sensor-logs';
const rowsKey = (id: string) => `sensor-log:${id}`;
/** Older logs are dropped beyond this, so the phone's storage cannot fill up unnoticed. */
export const KEEP_LOGS = 20;

export async function loadIndex(): Promise<LogMeta[]> {
  try { return JSON.parse((await AsyncStorage.getItem(INDEX)) ?? '[]'); } catch { return []; }
}

export async function loadLog(id: string): Promise<SensorLog | null> {
  const meta = (await loadIndex()).find((m) => m.id === id);
  if (!meta) return null;
  try {
    const rows = JSON.parse((await AsyncStorage.getItem(rowsKey(id))) ?? 'null');
    return rows ? { id, startedAt: meta.startedAt, endedAt: meta.endedAt, vehicleId: meta.vehicleId, columns: meta.columns, rows } : null;
  } catch {
    return null;
  }
}

/** Saves a log, newest first, and drops the oldest beyond KEEP_LOGS. Returns the new index. */
export async function saveLog(log: SensorLog): Promise<LogMeta[]> {
  const meta: LogMeta = { id: log.id, startedAt: log.startedAt, endedAt: log.endedAt, vehicleId: log.vehicleId, columns: log.columns, rowCount: log.rows.length };
  await AsyncStorage.setItem(rowsKey(log.id), JSON.stringify(log.rows));
  const all = [meta, ...(await loadIndex()).filter((m) => m.id !== log.id)];
  const kept = all.slice(0, KEEP_LOGS);
  await AsyncStorage.setItem(INDEX, JSON.stringify(kept));
  await Promise.all(all.slice(KEEP_LOGS).map((m) => AsyncStorage.removeItem(rowsKey(m.id))));
  return kept;
}

export async function deleteLog(id: string): Promise<LogMeta[]> {
  const kept = (await loadIndex()).filter((m) => m.id !== id);
  await AsyncStorage.setItem(INDEX, JSON.stringify(kept));
  await AsyncStorage.removeItem(rowsKey(id));
  return kept;
}
