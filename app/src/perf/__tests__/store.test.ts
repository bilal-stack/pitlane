// A memory stand-in for AsyncStorage, so the store's own logic is tested without a phone.
const mem = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => { mem.set(k, v); },
    removeItem: async (k: string) => { mem.delete(k); },
  },
}));

import type { PerfRun } from '../perfMath';
import { loadRuns, saveRun } from '../store';

const run = (at: number, time: number): PerfRun => ({ mode: 'accel', target: 100, time, distance: 120, endSpeed: 100, samples: 9, at, source: 'gps' });

it('keeps one copy of a run saved twice, newest first', async () => {
  mem.clear();
  await saveRun(run(1, 9.1));
  await saveRun(run(2, 8.7));
  await saveRun(run(2, 8.7));
  expect((await loadRuns()).map((r) => r.at)).toEqual([2, 1]);
});
