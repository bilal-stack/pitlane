import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LOG_EVERY_MS, MAX_ROWS, roundFor, type LogColumn, type LogRow, type SensorLog } from '../logs/logMath';
import { deleteLog, loadIndex, loadLog, saveLog, type LogMeta } from '../logs/store';
import { PIDS } from '../obd/pids';
import { useConnection } from './connection';
import { useGarage } from './garage';

const KEEP_AWAKE_TAG = 'logger';

export interface LogRecording {
  startedAt: number;
  columns: LogColumn[];
  rowCount: number;
  last: (number | null)[];
  /** Rows a second over the last cycle. */
  rate: number;
}

/** Why the last recording stopped by itself, to tell the driver; null when they stopped it. */
export type EndReason = 'full' | 'lost' | null;

interface LoggerState {
  logs: LogMeta[];
  recording: LogRecording | null;
  endReason: EndReason;
  start(pids: number[]): void;
  stop(): Promise<SensorLog | null>;
  remove(id: string): Promise<void>;
  load(id: string): Promise<SensorLog | null>;
}

const Ctx = createContext<LoggerState | null>(null);

export function LoggerProvider({ children }: { children: ReactNode }) {
  const { elm, status } = useConnection();
  const { current } = useGarage();
  const [logs, setLogs] = useState<LogMeta[]>([]);
  const [recording, setRecording] = useState<LogRecording | null>(null);
  const [endReason, setEndReason] = useState<EndReason>(null);
  const running = useRef(false);
  const rows = useRef<LogRow[]>([]);
  const meta = useRef<{ startedAt: number; columns: LogColumn[]; vehicleId?: string } | null>(null);

  useEffect(() => { loadIndex().then(setLogs); }, []);

  const finish = useCallback(async (reason: EndReason) => {
    if (!running.current) return null;
    running.current = false;
    deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
    setRecording(null);
    setEndReason(reason);
    const r = rows.current, m = meta.current;
    rows.current = [];
    meta.current = null;
    if (!m || r.length < 2) return null;
    const log: SensorLog = { id: `${m.startedAt}`, startedAt: m.startedAt, endedAt: r[r.length - 1].t, vehicleId: m.vehicleId, columns: m.columns, rows: r };
    setLogs(await saveLog(log));
    return log;
  }, []);

  const start = useCallback((pids: number[]) => {
    if (!elm || running.current || !pids.length) return;
    const columns: LogColumn[] = pids.flatMap((pid) => {
      const d = PIDS.get(pid);
      return d ? [{ pid, short: d.short, unit: d.unit, decimals: d.decimals }] : [];
    });
    running.current = true;
    rows.current = [];
    const startedAt = Date.now();
    meta.current = { startedAt, columns, vehicleId: current?.id };
    setEndReason(null);
    setRecording({ startedAt, columns, rowCount: 0, last: columns.map(() => null), rate: 0 });
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    (async () => {
      while (running.current) {
        const begun = Date.now();
        const v: (number | null)[] = [];
        for (const c of columns) v.push(roundFor(c, await elm.readPid(c.pid).catch(() => null)));
        if (!running.current) break;
        const t = Date.now();
        rows.current.push({ t, v });
        const n = rows.current.length;
        setRecording({ startedAt, columns, rowCount: n, last: v, rate: 1000 / Math.max(LOG_EVERY_MS, t - begun) });
        if (n >= MAX_ROWS) { await finish('full'); break; }
        const wait = LOG_EVERY_MS - (Date.now() - begun);
        if (wait > 0) await new Promise((res) => setTimeout(res, wait));
      }
    })();
  }, [elm, current, finish]);

  // A dropped connection ends the log and keeps what was recorded.
  useEffect(() => {
    if (running.current && status !== 'connected') finish('lost');
  }, [status, finish]);

  const stop = useCallback(() => finish(null), [finish]);
  const remove = useCallback(async (id: string) => setLogs(await deleteLog(id)), []);

  const value = useMemo(() => ({ logs, recording, endReason, start, stop, remove, load: loadLog }),
    [logs, recording, endReason, start, stop, remove]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLogger(): LoggerState {
  const c = useContext(Ctx);
  if (!c) throw new Error('useLogger outside LoggerProvider');
  return c;
}
