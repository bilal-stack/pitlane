import type { PerfRun } from '../perfMath';
import { loadRuns, saveRun } from '../store';

// A memory stand-in for AsyncStorage, so the store's own logic is tested without a phone.
const mockMem = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockMem.get(k) ?? null,
    setItem: async (k: string, v: string) => { mockMem.set(k, v); },
    removeItem: async (k: string) => { mockMem.delete(k); },
  },
}));

const run = (at: number, time: number): PerfRun => ({ mode: 'accel', target: 100, time, distance: 120, endSpeed: 100, samples: 9, at, source: 'gps' });

it('keeps one copy of a run saved twice, newest first', async () => {
  mockMem.clear();
  await saveRun(run(1, 9.1));
  await saveRun(run(2, 8.7));
  await saveRun(run(2, 8.7));
  expect((await loadRuns()).map((r) => r.at)).toEqual([2, 1]);
});
