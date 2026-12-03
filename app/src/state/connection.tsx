import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DtcKind, Readiness } from '../obd/dtc';
import { Elm327, type InitStep, type SessionInfo } from '../obd/elm327';
import { ElmError } from '../obd/parse';
import { connectBle, connectClassic } from '../transport/bluetooth';
import { SimulatedElm } from '../transport/simulator';
import type { AdapterDevice, Transport } from '../transport/types';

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
  const transport = useRef<Transport | null>(null);
  const session = useRef<Elm327 | null>(null);

  const teardown = useCallback(async () => {
    session.current?.dispose();
    session.current = null;
    await transport.current?.close().catch(() => undefined);
    transport.current = null;
    setElm(null);
  }, []);

  const connect = useCallback(async (a: AdapterDevice) => {
    await teardown();
    setAdapter(a); setStatus('connecting'); setStep(null); setError(null); setInfo(null); setVin(null);
    try {
      const t = a.kind === 'demo' ? new SimulatedElm() : a.kind === 'ble' ? await connectBle(a.id, a.name) : await connectClassic(a.id, a.name);
      transport.current = t;
      const e = new Elm327(t);
      session.current = e;
      const i = await e.init(setStep);
      t.onClose(() => { setStatus('lost'); setElm(null); });
      setInfo(i);
      setVin(await e.readVin().catch(() => null));
      setElm(e);
      setStatus('connected');
      AsyncStorage.setItem(LAST_ADAPTER, JSON.stringify(a)).catch(() => undefined);
      return true;
    } catch (e) {
      setError(explain(e));
      setStatus('error');
      await transport.current?.close().catch(() => undefined);
      transport.current = null;
      return false;
    }
  }, [teardown]);

  const disconnect = useCallback(async () => {
    await teardown();
    setStatus('idle'); setStep(null); setInfo(null);
  }, [teardown]);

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

  // Scan once as soon as a session is ready, so Home has something to show.
  useEffect(() => { if (status === 'connected' && elm && !lastScan) scan(); }, [status, elm, lastScan, scan]);

  const value = useMemo<ConnectionState>(() => ({
    status, step, error, adapter, info, vin, lastScan, elm, connect, disconnect, scan, clearCodes,
  }), [status, step, error, adapter, info, vin, lastScan, elm, connect, disconnect, scan, clearCodes]);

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
