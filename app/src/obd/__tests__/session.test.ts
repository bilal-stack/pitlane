// The ELM327 session end to end, against the demo car and against scripted adapters.
// No Bluetooth and no device: the session only needs something that implements Transport.
import { Elm327 } from '../elm327';
import { ElmError } from '../parse';
import { SimulatedElm } from '../../transport/simulator';
import type { Transport } from '../../transport/types';

/** The demo car, answering at once, on a clock the test moves (0 s = idling at the start of its drive). */
function demoWithClock() {
  let ms = 0;
  const elm = new Elm327(new SimulatedElm({ latencyMs: 0, now: () => ms }));
  return { elm, at: (seconds: number) => { ms = seconds * 1000; } };
}
const demo = () => demoWithClock().elm;

/** An adapter that answers from a table; anything not in it gets "?". `null` never answers. */
function scripted(answers: Record<string, string | null>): Transport {
  const listeners = new Set<(chunk: string) => void>();
  return {
    label: 'scripted',
    async send(text) {
      const reply = answers[text.trim()];
      if (reply === null) return;
      setTimeout(() => listeners.forEach((l) => l((reply ?? '?') + '\r\r>')), 0);
    },
    onData(l) { listeners.add(l); return () => listeners.delete(l); },
    onClose() { return () => undefined; },
    async close() { listeners.clear(); },
  };
}

describe('ELM327 session', () => {
  it('connects in order and learns the adapter, protocol and supported sensors', async () => {
    const e = demo();
    const steps: string[] = [];
    const info = await e.init((s) => steps.push(s));
    expect(steps).toEqual(['reset', 'configure', 'search', 'sensors', 'done']);
    expect(info).toMatchObject({ version: 'ELM327 v1.5', voltage: 14.2, protocol: 'ISO 15765-4 CAN 11/500', kind: 'can11' });
    expect(info.supported).toEqual(expect.arrayContaining([0x0c, 0x0d, 0x05, 0x42]));
  });

  it('reads sensors, and gives null for one the car does not have', async () => {
    const { elm: idle, at } = demoWithClock();
    await idle.init();
    expect(await idle.readPid(0x0d)).toBe(0);
    expect(await idle.readPid(0x0c)).toBeGreaterThan(700);
    expect(await idle.readPid(0x0c)).toBeLessThan(850);
    expect(await idle.readPid(0x5e)).toBeNull();

    at(12); // 4 s into the 0-105 km/h pull
    expect(await idle.readPid(0x0d)).toBe(47);
  });

  it('reads the VIN from a multi-frame answer', async () => {
    const e = demo();
    await e.init();
    expect(await e.readVin()).toBe('WVWZZZAUZGW123456');
  });

  it('reads stored and pending codes, and clearing removes them', async () => {
    const e = demo();
    await e.init();
    expect(await e.readDtcs('stored')).toEqual(['P0171', 'P0420']);
    expect(await e.readDtcs('pending')).toEqual(['P0300']);
    expect(await e.readDtcs('permanent')).toEqual([]);
    expect(await e.clearDtcs()).toBe(true);
    expect(await e.readDtcs('stored')).toEqual([]);
  });

  it('reads readiness, freeze frame, on-board tests and engine computer details', async () => {
    const e = demo();
    await e.init();
    const r = await e.readReadiness();
    expect(r).toMatchObject({ milOn: false, dtcCount: 2, diesel: false });
    expect(r?.monitors.find((m) => m.name === 'Evaporative system')?.state).toBe('incomplete');
    expect(await e.readFreezeFrame(0x0c)).toBe(2140);
    // The demo's codes make the catalyst (MID 21) and cylinder 2 misfire (MID A3) tests fail.
    expect((await e.readMode06())?.filter((t) => !t.pass).map((t) => t.mid)).toEqual([0x21, 0xa3]);
    expect(await e.readEcuInfo()).toEqual({ ecuName: 'EngineControl (ECM)', calIds: ['03L906018JK'], cvns: ['4F2A910C'] });
  });

  it('times out on an adapter that stops answering, and keeps working afterwards', async () => {
    const e = new Elm327(scripted({ ATRV: null, ATI: 'ELM327 v2.1' }));
    await expect(e.command('ATRV', 50)).rejects.toBeInstanceOf(ElmError);
    await expect(e.command('ATI', 50)).resolves.toContain('ELM327 v2.1');
  });

  it('refuses to connect when the adapter cannot reach the car', async () => {
    const e = new Elm327(scripted({ ATZ: 'ELM327 v1.5', ATE0: 'OK', ATL0: 'OK', ATS1: 'OK', ATH1: 'OK', ATAT1: 'OK', ATSP0: 'OK', ATI: 'ELM327 v1.5', ATRV: '12.4V', '0100': 'SEARCHING...\rUNABLE TO CONNECT', ATDPN: 'A0' }));
    await expect(e.init()).rejects.toBeInstanceOf(ElmError);
  });
});
