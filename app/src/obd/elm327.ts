import type { Transport } from '../transport/types';
import { parseMode06, supportedMids, type Mode06Test } from './mode06';
import { parseCalIds, parseCvns, parseEcuName } from './mode09';
import { DTC_MODES, parseDtcs, parseReadiness, parseVin, type DtcKind } from './dtc';
import { ElmError, parseResponse, primary, PROTOCOL_NAMES, protocolKind, type ProtocolKind } from './parse';
import { decodePid, hex2, supportedFromBitmask } from './pids';

export type InitStep = 'reset' | 'configure' | 'search' | 'sensors' | 'done';

export interface SessionInfo {
  version: string;
  voltage: number | null;
  protocol: string;
  kind: ProtocolKind;
  supported: number[];
}

/**
 * One conversation with an ELM327. Commands are strictly one at a time: the adapter
 * answers with text ending in a '>' prompt, and sending before the prompt corrupts both.
 */
export class Elm327 {
  private buffer = '';
  private waiter: ((text: string) => void) | null = null;
  private chain: Promise<unknown> = Promise.resolve();
  private unsub: () => void;
  info: SessionInfo | null = null;

  constructor(private readonly transport: Transport) {
    this.unsub = transport.onData((chunk) => {
      this.buffer += chunk;
      const end = this.buffer.indexOf('>');
      if (end >= 0 && this.waiter) {
        const text = this.buffer.slice(0, end);
        this.buffer = this.buffer.slice(end + 1);
        const w = this.waiter;
        this.waiter = null;
        w(text);
      }
    });
  }

  /** Sends one command and resolves with the text before the prompt. */
  command(cmd: string, timeoutMs = 2500): Promise<string> {
    const run = () => new Promise<string>((resolve, reject) => {
      this.buffer = '';
      const timer = setTimeout(() => {
        this.waiter = null;
        reject(new ElmError('TIMEOUT', ''));
      }, timeoutMs);
      this.waiter = (text) => { clearTimeout(timer); resolve(text); };
      this.transport.send(cmd + '\r').catch((e) => { clearTimeout(timer); this.waiter = null; reject(e); });
    });
    const next = this.chain.then(run, run);
    this.chain = next.catch(() => undefined);
    return next;
  }

  async init(onStep: (s: InitStep) => void = () => {}): Promise<SessionInfo> {
    onStep('reset');
    await this.command('ATZ', 4000).catch(() => '');
    onStep('configure');
    for (const c of ['ATE0', 'ATL0', 'ATS1', 'ATH1', 'ATAT1', 'ATSP0']) await this.command(c);
    const version = (await this.command('ATI')).replace(/[\r\n>]/g, ' ').trim() || 'ELM327';
    const voltage = parseFloat((await this.command('ATRV').catch(() => '')).replace(/[^0-9.]/g, '')) || null;
    onStep('search');
    // The first request makes the adapter try each protocol ("SEARCHING...").
    await this.command('0100', 15000);
    const dpn = (await this.command('ATDPN')).replace(/[^0-9A-Z]/gi, '').toUpperCase();
    const kind = protocolKind(dpn);
    if (!kind) throw new ElmError('UNSUPPORTED PROTOCOL', dpn);
    this.info = { version, voltage, protocol: PROTOCOL_NAMES[dpn.replace(/^A/, '')] ?? dpn, kind, supported: [] };
    onStep('sensors');
    this.info.supported = await this.readSupported();
    onStep('done');
    return this.info;
  }

  private get kind(): ProtocolKind {
    if (!this.info) throw new Error('Session not initialised');
    return this.info.kind;
  }

  async request(cmd: string, timeoutMs?: number): Promise<number[] | null> {
    return primary(parseResponse(await this.command(cmd, timeoutMs), this.kind));
  }

  async readSupported(): Promise<number[]> {
    const all: number[] = [];
    for (let base = 0x00; base <= 0xa0; base += 0x20) {
      const payload = await this.request('01' + hex2(base)).catch(() => null);
      const { pids, more } = supportedFromBitmask(base, payload);
      all.push(...pids);
      if (!more) break;
    }
    return all;
  }

  /** One sensor value, or null when the car gave no usable answer. */
  async readPid(pid: number): Promise<number | null> {
    try {
      return decodePid(pid, await this.request('01' + hex2(pid)));
    } catch (e) {
      if (e instanceof ElmError && e.code === 'NO DATA') return null;
      throw e;
    }
  }

  /** Mode 02 frame 0: the value saved when the first stored fault was set. */
  async readFreezeFrame(pid: number): Promise<number | null> {
    try {
      const p = await this.request('02' + hex2(pid) + '00');
      if (!p || p[0] !== 0x42 || p[1] !== pid) return null;
      // Answer is "42 pid frame data..."; drop the frame byte and decode like mode 01.
      return decodePid(pid, [0x41, pid, ...p.slice(3)]);
    } catch {
      return null;
    }
  }

  async readDtcs(kind: DtcKind): Promise<string[]> {
    const { mode, reply } = DTC_MODES[kind];
    try {
      return parseDtcs(await this.request(mode, 6000), reply, this.kind);
    } catch (e) {
      if (e instanceof ElmError && (e.code === 'NO DATA' || e.code === '?')) return [];
      throw e;
    }
  }

  /** Mode 04. Returns true when the engine computer confirmed. */
  async clearDtcs(): Promise<boolean> {
    const payload = await this.request('04', 6000);
    return payload?.[0] === 0x44;
  }

  async readVin(): Promise<string | null> {
    return parseVin(await this.request('0902', 6000).catch(() => null));
  }

  async readReadiness() {
    return parseReadiness(await this.request('0101').catch(() => null));
  }

  /**
   * Mode 06 test results, or null on the older protocols, whose Mode 06 format is
   * manufacturer-specific. An empty list means the car reports no tests yet.
   */
  async readMode06(): Promise<Mode06Test[] | null> {
    if (this.kind === 'legacy') return null;
    const mids: number[] = [];
    for (let base = 0x00; base <= 0xe0; base += 0x20) {
      const r = supportedMids(base, await this.request('06' + hex2(base)).catch(() => null));
      mids.push(...r.mids);
      if (!r.more) break;
    }
    const tests: Mode06Test[] = [];
    for (const mid of mids) {
      const answer = await this.request('06' + hex2(mid), 4000).catch(() => null);
      tests.push(...parseMode06(answer).filter((t) => t.mid === mid));
    }
    return tests;
  }

  /** ECU name, calibration IDs and verification numbers; each null/empty when not reported. */
  async readEcuInfo(): Promise<{ ecuName: string | null; calIds: string[]; cvns: string[] }> {
    const ask = (pid: string) => this.request('09' + pid, 6000).catch(() => null);
    const kind = this.kind;
    return {
      ecuName: parseEcuName(await ask('0A'), kind),
      calIds: parseCalIds(await ask('04'), kind),
      cvns: parseCvns(await ask('06'), kind),
    };
  }

  /** Sends read-only commands for the adapter check; a command with no answer gives null. */
  async probe(cmds: string[]): Promise<Record<string, string | null>> {
    const out: Record<string, string | null> = {};
    for (const c of cmds) out[c] = await this.command(c, 1500).catch(() => null);
    return out;
  }

  async readVoltage(): Promise<number | null> {
    return parseFloat((await this.command('ATRV').catch(() => '')).replace(/[^0-9.]/g, '')) || null;
  }

  dispose() {
    this.unsub();
  }
}
