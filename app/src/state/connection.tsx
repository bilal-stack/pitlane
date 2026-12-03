import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DtcKind, Readiness } from '../obd/dtc';
import { Elm327, type InitStep, type SessionInfo } from '../obd/elm327';
import { ElmError } from '../obd/parse';
import { connectBle, connectClassic } from '../transport/bluetooth';
import { SimulatedElm } from '../transport/simulator';
import type { AdapterDevice, Transport } from '../transport/types';
import { RECONNECT_DELAYS_MS, reconnectDelay, shouldReconnect } from './reconnect';

export interface Reconnecting { attempt: number; of: number }

export type Status = 'idle' | 'connecting' | 'connected' | 'lost' | 'error';

export interface ScanResult {
  at: number;
  codes: Record<DtcKind, string[]>;
  readiness: Readiness | null;
}

interface ConnectionState {
  status: Status;
  step: InitStep | null;
  error: string | null;
  adapter: AdapterDevice | null;
  info: SessionInfo | null;
  vin: string | null;
  lastScan: ScanResult | null;
  /** Session to send commands on; null unless connected. */
  elm: Elm327 | null;
  /** Set while the app is trying to reopen a link that dropped on its own. */
  reconnecting: Reconnecting | null;
  connect(adapter: AdapterDevice): Promise<boolean>;
  disconnect(): Promise<void>;
  scan(): Promise<ScanResult | null>;
  clearCodes(): Promise<boolean>;
}

const Ctx = createContext<ConnectionState | null>(null);
const LAST_ADAPTER = 'last-adapter';

export const DEMO_ADAPTER: AdapterDevice = { id: 'demo', name: 'Demo car', kind: 'demo', likelyObd: true };

/** Turns adapter and Bluetooth failures into a sentence a driver can act on. */
export function explain(e: unknown): string {
  if (e instanceof ElmError) {
    switch (e.code) {
      case 'UNABLE TO CONNECT': return 'The adapter could not talk to the car. Is the ignition on?';
      case 'TIMEOUT': return 'The adapter stopped answering. Check it is plugged in, then try again.';
      case 'UNSUPPORTED PROTOCOL': return 'This car uses a protocol the app does not support yet.';
      default: return `The adapter reported "${e.code}".`;
    }
  }
  const msg = e instanceof Error ? e.message : String(e);
  if (/socket|read failed|connect/i.test(msg)) return 'Could not open a Bluetooth connection. Is the adapter paired and close by?';
  return msg;
}

export function ConnectionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('idle');
  const [step, setStep] = useState<InitStep | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adapter, setAdapter] = useState<AdapterDevice | null>(null);
  const [info, setInfo] = useState<SessionInfo | null>(null);
  const [vin, setVin] = useState<string | null>(null);
  const [lastScan, setLastScan] = useState<ScanResult | null>(null);
  const [elm, setElm] = useState<Elm327 | null>(null);
  const [reconnecting, setReconnecting] = useState<Reconnecting | null>(null);
  const transport = useRef<Transport | null>(null);
  const session = useRef<Elm327 | null>(null);
  // Bumped by every connect and disconnect, so a retry scheduled for an older session stops.
  const generation = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleRetry = useRef<(a: AdapterDevice, attempt: number, gen: number) => void>(() => undefined);

  const stopRetrying = useCallback(() => {
    if (retryTimer.current) clearTimeout(retryTimer.current);
    retryTimer.current = null;
    setReconnecting(null);
  }, []);

  const teardown = useCallback(async () => {
    session.current?.dispose();
    session.current = null;
    await transport.current?.close().catch(() => undefined);
    transport.current = null;
    setElm(null);
  }, []);

  /** Opens a session. `quiet` is an automatic retry: the screen keeps showing "lost", not the setup steps. */
  const open = useCallback(async (a: AdapterDevice, gen: number, quiet: boolean) => {
    await teardown();
    if (gen !== generation.current) return false;
    setAdapter(a);
    if (!quiet) { setStatus('connecting'); setStep(null); setError(null); setInfo(null); setVin(null); }
    let t: Transport | null = null;
    try {
      t = a.kind === 'demo' ? new SimulatedElm() : a.kind === 'ble' ? await connectBle(a.id, a.name) : await connectClassic(a.id, a.name);
      if (gen !== generation.current) { await t.close().catch(() => undefined); return false; }
      transport.current = t;
      const e = new Elm327(t);
      session.current = e;
      const i = await e.init(quiet ? () => undefined : setStep);
      const v = await e.readVin().catch(() => null);
      if (gen !== generation.current) { e.dispose(); await t.close().catch(() => undefined); return false; }
      t.onClose(() => {
        if (gen !== generation.current) return;
        setStatus('lost');
        setElm(null);
        if (shouldReconnect(a.kind, false)) scheduleRetry.current(a, 1, gen);
      });
      setInfo(i);
      setVin(v);
      setError(null);
      setElm(e);
      setStatus('connected');
      setReconnecting(null);
      AsyncStorage.setItem(LAST_ADAPTER, JSON.stringify(a)).catch(() => undefined);
      return true;
    } catch (e) {
      if (gen !== generation.current) return false;
      session.current?.dispose();
      session.current = null;
      await t?.close().catch(() => undefined);
      transport.current = null;
      if (quiet) setStatus('lost');
      else { setError(explain(e)); setStatus('error'); }
      return false;
    }
  }, [teardown]);

  // Set after render (not during it): the retry is only ever called later, from a timer or a dropped link.
  useEffect(() => {
    scheduleRetry.current = (a, attempt, gen) => {
      const delay = reconnectDelay(attempt);
      if (delay == null || gen !== generation.current) { setReconnecting(null); return; }
      setReconnecting({ attempt, of: RECONNECT_DELAYS_MS.length });
      retryTimer.current = setTimeout(async () => {
        retryTimer.current = null;
        if (gen !== generation.current) return;
        const ok = await open(a, gen, true);
        if (!ok && gen === generation.current) scheduleRetry.current(a, attempt + 1, gen);
      }, delay);
    };
  }, [open]);

  const connect = useCallback(async (a: AdapterDevice) => {
    stopRetrying();
    const gen = ++generation.current;
    return open(a, gen, false);
  }, [open, stopRetrying]);

  const disconnect = useCallback(async () => {
    stopRetrying();
    generation.current++;
    await teardown();
    setStatus('idle'); setStep(null); setInfo(null);
  }, [teardown, stopRetrying]);

  const scan = useCallback(async () => {
    if (!elm) return null;
    try {
      const stored = await elm.readDtcs('stored');
      const pending = await elm.readDtcs('pending');
      const permanent = await elm.readDtcs('permanent');
      const readiness = await elm.readReadiness();
      const r: ScanResult = { at: Date.now(), codes: { stored, pending, permanent }, readiness };
      setLastScan(r);
      return r;
    } catch (e) {
      setError(explain(e));
      return null;
    }
  }, [elm]);

  const clearCodes = useCallback(async () => {
    if (!elm) return false;
    const ok = await elm.clearDtcs().catch(() => false);
    await scan();
    return ok;
  }, [elm, scan]);

  // Stop any pending retry when the app closes.
  useEffect(() => () => { if (retryTimer.current) clearTimeout(retryTimer.current); }, []);

  // Scan once as soon as a session is ready, so Home has something to show.
  useEffect(() => { if (status === 'connected' && elm && !lastScan) scan(); }, [status, elm, lastScan, scan]);

  const value = useMemo<ConnectionState>(() => ({
    status, step, error, adapter, info, vin, lastScan, elm, reconnecting, connect, disconnect, scan, clearCodes,
  }), [status, step, error, adapter, info, vin, lastScan, elm, reconnecting, connect, disconnect, scan, clearCodes]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useConnection(): ConnectionState {
  const c = useContext(Ctx);
  if (!c) throw new Error('useConnection outside ConnectionProvider');
  return c;
}

export async function lastAdapter(): Promise<AdapterDevice | null> {
  try { return JSON.parse((await AsyncStorage.getItem(LAST_ADAPTER)) ?? 'null'); } catch { return null; }
}
