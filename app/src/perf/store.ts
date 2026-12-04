import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PerfRun } from './perfMath';

const KEY = 'perf:v1';
export const MAX_RUNS = 100;

export async function loadRuns(): Promise<PerfRun[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as PerfRun[]) : [];
  } catch {
    return [];
  }
}

/** Newest first; the oldest drop off past MAX_RUNS. Saving the same run twice keeps one. */
export async function saveRun(run: PerfRun): Promise<PerfRun[]> {
  const runs = [run, ...(await loadRuns()).filter((r) => !(r.at === run.at && r.mode === run.mode))].slice(0, MAX_RUNS);
  await AsyncStorage.setItem(KEY, JSON.stringify(runs)).catch(() => undefined);
  return runs;
}

export async function clearRuns(): Promise<void> {
  await AsyncStorage.removeItem(KEY).catch(() => undefined);
}

/** Runs of one kind: same mode and the same target (0-100 km/h and 0-60 mph are different). */
export function sameKind(a: PerfRun, mode: PerfRun['mode'], target: number): boolean {
  return a.mode === mode && Math.abs(a.target - target) < 0.5;
}
