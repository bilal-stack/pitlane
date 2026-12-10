import { hex2 } from '../obd/pids';
import type { Transport } from './types';

/** How long the demo car's starter turns before the engine fires. */
export const DEMO_CRANK_MS = 1200;

let active: SimulatedElm | null = null;

/** The demo car while it is connected, for the screens' demo-only controls; null otherwise. */
export const demoCar = (): SimulatedElm | null => active;

// PIDs this pretend car answers; 0x20 and 0x40 announce the next range.
const SUPPORTED = [0x01, 0x04, 0x05, 0x06, 0x07, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x10, 0x11, 0x14, 0x15,
  0x1f, 0x20, 0x21, 0x2f, 0x30, 0x31, 0x33, 0x40, 0x42, 0x46, 0x4d, 0x4e];

function mask(base: number): number[] {
  const out = [0, 0, 0, 0];
  for (const p of SUPPORTED) {
    const i = p - base - 1;
    if (i >= 0 && i < 32) out[i >> 3] |= 0x80 >> (i & 7);
  }
  return out;
}

/**
 * A pretend ELM327 on a pretend 2016 VW Golf (CAN 11-bit, headers on). Used for the
 * demo mode, the web preview and the tests, so the whole app works without a car.
 * Values follow a looping drive: idle, pull away, cruise, brake.
 */
export class SimulatedElm implements Transport {
  readonly label = 'Demo car';
  private listeners = new Set<(chunk: string) => void>();
  private closers = new Set<() => void>();
  private readonly start: number;
  private stored = ['0171', '0420'];
  private pending = ['0300'];
  private headers = true;
  /** The request address set with ATSH; '' is the standard broadcast (7DF). */
  private header = '';
  /** When the drive loop began: the engine starting again starts it over, from idle. */
  private loopStart: number;
  /** Engine off since, or the starter pressed at; null while it runs. */
  private offAt: number | null = null;
  private crankAt: number | null = null;
  /** When the codes were last cleared through the app; before that, long ago. */
  private clearedAt: number | null = null;

  constructor(private readonly opts: { latencyMs?: number; now?: () => number } = {}) {
    // From the same clock as now(), so a test with its own clock drives the car through the loop.
    this.start = this.now();
    this.loopStart = this.start;
    active = this;
  }

  /** Engine state, for the demo controls. */
  engine(): 'off' | 'cranking' | 'running' {
    if (this.crankAt != null) {
      if (this.now() - this.crankAt < DEMO_CRANK_MS) return 'cranking';
      this.crankAt = null;
      this.loopStart = this.now();
    }
    return this.offAt != null ? 'off' : 'running';
  }

  /** Demo only: the car's true speed, unrounded, for the demo GPS. */
  trueSpeed(): number {
    return this.drive().speed;
  }

  /** Demo only: turn the engine off (ignition stays on), or start it with the starter. */
  setEngine(on: boolean) {
    if (on && this.offAt != null) { this.offAt = null; this.crankAt = this.now(); }
    if (!on) { this.offAt = this.now(); this.crankAt = null; }
  }

  /** Distance, warm-ups and minutes since the codes were cleared: a month of driving, or since the app cleared them. */
  private sinceClear() {
    if (this.clearedAt == null) return { km: 1240, warmups: 52, minutes: 1880 };
    const minutes = Math.floor((this.now() - this.clearedAt) / 60_000);
    return { km: Math.round(minutes * 0.8), warmups: 0, minutes };
  }

  /** The voltage at the port: charging, a resting battery, or the starter's dip. */
  private volts(): number {
    const e = this.engine();
    if (e === 'off') return 12.6;
    if (e === 'cranking') {
      const ms = this.now() - (this.crankAt ?? 0);
      // The first heave of the starter pulls hardest, then it settles while the engine turns.
      return ms < 150 ? 12.5 - (ms / 150) * 2.1 : 10.6 + Math.sin(ms / 60) * 0.15;
    }
    return 14.2;
  }

  private now() { return this.opts.now ? this.opts.now() : Date.now(); }

  /** Speed and RPM from a 60-second loop. */
  private drive() {
    const e = this.engine();
    if (e !== 'running') return { t: 0, speed: 0, rpm: e === 'cranking' ? 240 : 0, load: 0 };
    const t = ((this.now() - this.loopStart) / 1000) % 60;
    let speed: number;
    if (t < 8) speed = 0;
    // A hard pull to just past 100 (0-100 in about 8.6 s), a cruise, then a firm stop.
    else if (t < 17) speed = ((t - 8) / 9) * 105;
    else if (t < 20) speed = 105 - (t - 17) * 3;
    else if (t < 45) speed = 96 + Math.sin(((t - 20) / 25) * Math.PI * 4) * 4;
    else speed = Math.max(0, 96 - ((t - 45) / 6) * 96);
    const gear = speed < 15 ? 1 : speed < 30 ? 2 : speed < 45 ? 3 : speed < 60 ? 4 : 5;
    const rpm = speed < 1 ? 780 + Math.sin(t * 3) * 15 : 900 + (speed / [0, 10, 18, 27, 36, 45][gear]) * 1000;
    const load = speed < 1 ? 22 : t < 20 ? 65 : t < 45 ? 38 : 12;
    return { t, speed, rpm, load };
  }

  private pidData(pid: number): number[] | null {
    const d = this.drive();
    const warm = Math.min(88, 40 + (this.now() - this.start) / 2000);
    switch (pid) {
      case 0x00: case 0x20: case 0x40: return mask(pid);
      // MIL off, 2 codes, evap incomplete; once cleared, no codes and every self-test starts over.
      case 0x01: return this.clearedAt == null ? [0x02, 0x07, 0xe5, 0x04] : [0x00, 0x07, 0xe5, 0xe5];
      case 0x04: return [Math.round((d.load * 255) / 100)];
      case 0x05: return [Math.round(warm + 40)];
      case 0x06: return [128 + Math.round(Math.sin(d.t) * 3)];
      case 0x07: return [131];
      case 0x0b: return [Math.round(30 + d.load * 0.8)];
      case 0x0c: { const v = Math.round(d.rpm * 4); return [v >> 8, v & 0xff]; }
      case 0x0d: return [Math.round(d.speed)];
      case 0x0e: return [Math.round((8 + d.load / 10 + 64) * 2)];
      case 0x0f: return [71];
      case 0x10: { const v = Math.round((2.5 + d.rpm * d.load / 9000) * 100); return [v >> 8, v & 0xff]; }
      case 0x11: return [Math.round(((12 + d.load * 0.5) * 255) / 100)];
      case 0x14: return [Math.round(((Math.sin(d.t * 4) + 1) / 2) * 0.8 * 200 + 10), 0xff];
      case 0x15: return [140, 0xff];
      case 0x1f: { const v = Math.round((this.now() - this.start) / 1000); return [v >> 8, v & 0xff]; }
      case 0x21: return [0, 0];
      case 0x2f: return [158];
      case 0x30: return [this.sinceClear().warmups];
      case 0x31: { const v = this.sinceClear().km; return [v >> 8, v & 0xff]; }
      case 0x33: return [101];
      case 0x42: { const v = Math.round(this.volts() * 1000); return [v >> 8, v & 0xff]; }
      case 0x46: return [52];
      case 0x4d: return [0, 0];
      case 0x4e: { const v = this.sinceClear().minutes; return [v >> 8, v & 0xff]; }
      default: return null;
    }
  }

  private frame(bytes: number[], from = '7E8'): string {
    const pci = [bytes.length, ...bytes];
    while (pci.length < 8) pci.push(0x00);
    return (this.headers ? from + ' ' : '') + pci.map(hex2).join(' ');
  }

  /**
   * Manufacturer data (mode 22), as a 2016 Golf's ECUs might answer: the engine (7E0, or the
   * broadcast) mirrors standard PIDs at F4xx and has one locked reading; the gearbox (7E1) has its
   * oil temperature. Anything else is "request out of range", and other addresses stay silent.
   */
  private did(id: number): string {
    const d = this.drive();
    const h = this.header;
    if (h === '' || h === '7DF' || h === '7E0') {
      const ok = (data: number[]) => this.frame([0x62, id >> 8, id & 0xff, ...data]);
      if (id === 0xf40c) { const v = Math.round(d.rpm * 4); return ok([v >> 8, v & 0xff]); }
      if (id === 0xf405) return ok([Math.round(Math.min(88, 40 + (this.now() - this.start) / 2000) + 40)]);
      if (id === 0x2002) return this.frame([0x7f, 0x22, 0x33]);
      return this.frame([0x7f, 0x22, 0x31]);
    }
    if (h === '7E1') {
      if (id === 0x1940) {
        // Gearbox oil warms more slowly than the coolant, and runs cooler.
        const gear = Math.min(75, 25 + (this.now() - this.start) / 4000);
        return this.frame([0x62, 0x19, 0x40, Math.round(gear + 40)], '7E9');
      }
      return this.frame([0x7f, 0x22, 0x31], '7E9');
    }
    return 'NO DATA';
  }

  /** An answer of any length, split into ISO-TP frames the way a CAN ECU sends it. */
  private multi(bytes: number[]): string {
    if (bytes.length <= 7) return this.frame(bytes);
    const h = this.headers ? '7E8 ' : '';
    const lines = [h + [0x10 | (bytes.length >> 8), bytes.length & 0xff, ...bytes.slice(0, 6)].map(hex2).join(' ')];
    for (let i = 6, seq = 1; i < bytes.length; i += 7, seq++) {
      const chunk = bytes.slice(i, i + 7);
      while (chunk.length < 7) chunk.push(0x00);
      lines.push(h + [0x20 | (seq & 0x0f), ...chunk].map(hex2).join(' '));
    }
    return lines.join('\r');
  }

  /** Mode 06 for the demo car: the catalyst and cylinder 2 fail, matching P0420 and P0300. */
  private mode06(mid: number): number[] | null {
    const r = (tid: number, uas: number, v: number, min: number, max: number) =>
      [mid, tid, uas, v >> 8, v & 0xff, min >> 8, min & 0xff, max >> 8, max & 0xff];
    const misfires = this.pending.includes('0300') ? 38 : 0;
    const table: Record<number, number[][]> = {
      0x01: [r(0x01, 0x0a, 3690, 0, 4096), r(0x02, 0x0a, 1310, 0, 3277), r(0x05, 0x10, 72, 0, 400)],
      0x02: [r(0x01, 0x0a, 3570, 0, 4096), r(0x02, 0x0a, 1240, 0, 3277)],
      0x21: [r(0x80, 0x01, this.stored.includes('0420') ? 0x0118 : 0x0060, 0x0000, 0x00d0)],
      0x31: [r(0x80, 0x9c, 0x10000 - 120, 0x10000 - 600, 600)],
      0x3b: [r(0x80, 0xfd, 410, 0, 1800)],
      0xa1: [r(0x0b, 0x24, misfires, 0, 0xffff), r(0x0c, 0x24, misfires, 0, 0xffff)],
      0xa2: [r(0x0b, 0x24, 0, 0, 20)],
      0xa3: [r(0x0b, 0x24, misfires, 0, 20)],
      0xa4: [r(0x0b, 0x24, 1, 0, 20)],
      0xa5: [r(0x0b, 0x24, 0, 0, 20)],
    };
    return table[mid]?.flat() ?? null;
  }

  private dtcFrame(reply: number, codes: string[]) {
    const bytes = [reply, codes.length];
    for (const c of codes) bytes.push(parseInt(c.slice(0, 2), 16), parseInt(c.slice(2), 16));
    return this.frame(bytes);
  }

  private answer(cmd: string): string {
    const c = cmd.replace(/\s/g, '').toUpperCase();
    if (c === 'ATZ') { this.header = ''; return '\r\rELM327 v1.5'; }
    if (c.startsWith('ATSH')) { this.header = c.slice(4); return 'OK'; }
    if (c === 'ATI') return 'ELM327 v1.5';
    if (c === 'ATRV') return `${this.volts().toFixed(1)}V`;
    if (c === 'ATDPN') return 'A6';
    if (c === 'ATH0') { this.headers = false; return 'OK'; }
    if (c === 'ATH1') { this.headers = true; return 'OK'; }
    // The demo answers like the typical copy: says v1.5, otherwise behaves.
    if (c === 'AT@1') return 'OBDII to RS232 Interpreter';
    if (c === 'ATDP') return 'AUTO, ISO 15765-4 (CAN 11/500)';
    if (c === 'STI' || c === 'AT@9') return '?';
    if (c.startsWith('AT')) return 'OK';
    if (c === '03') return this.dtcFrame(0x43, this.stored);
    if (c === '07') return this.dtcFrame(0x47, this.pending);
    if (c === '0A') return this.dtcFrame(0x4a, []);
    if (c === '04') { this.stored = []; this.pending = []; this.clearedAt = this.now(); return this.frame([0x44]); }
    if (c === '0902') {
      return ['7E8 10 14 49 02 01 57 56 57', '7E8 21 5A 5A 5A 41 55 5A 47', '7E8 22 57 31 32 33 34 35 36'].join('\r');
    }
    if (/^06[0-9A-F]{2}$/.test(c)) {
      const mid = parseInt(c.slice(2), 16);
      if (mid % 0x20 === 0) {
        // Supported monitors: 01 02 | 21 31 3B | A1-A5, with "more" bits to walk through.
        const sets: Record<number, number[]> = { 0x00: [0x01, 0x02, 0x20], 0x20: [0x21, 0x31, 0x3b, 0x40], 0x40: [0x60], 0x60: [0x80], 0x80: [0xa0], 0xa0: [0xa1, 0xa2, 0xa3, 0xa4, 0xa5] };
        const set = sets[mid];
        if (!set) return 'NO DATA';
        const bits = [0, 0, 0, 0];
        for (const m of set) { const i = m - mid - 1; bits[i >> 3] |= 0x80 >> (i & 7); }
        return this.frame([0x46, mid, ...bits]);
      }
      const data = this.mode06(mid);
      return data ? this.multi([0x46, ...data]) : 'NO DATA';
    }
    if (c === '0904') return this.multi([0x49, 0x04, 0x01, ...[...'03L906018JK'].map((x) => x.charCodeAt(0)), 0, 0, 0, 0, 0]);
    if (c === '0906') return this.frame([0x49, 0x06, 0x01, 0x4f, 0x2a, 0x91, 0x0c]);
    if (c === '090A') return this.multi([0x49, 0x0a, 0x01, ...[...'ECM\0-EngineControl'].map((x) => (x === '\0' ? 0 : x.charCodeAt(0))), 0]);
    if (/^22[0-9A-F]{4}$/.test(c)) return this.did(parseInt(c.slice(2), 16));
    if (/^21[0-9A-F]{2}$/.test(c)) return this.frame([0x7f, 0x21, 0x11]);
    if (/^01[0-9A-F]{2}$/.test(c)) {
      // Only the engine answers the standard sensors: asked at another address, silence.
      if (this.header && this.header !== '7DF' && this.header !== '7E0') return 'NO DATA';
      const pid = parseInt(c.slice(2), 16);
      const data = this.pidData(pid);
      return data ? this.frame([0x41, pid, ...data]) : 'NO DATA';
    }
    if (/^02[0-9A-F]{2}00$/.test(c)) {
      // Freeze frame: the moment P0171 was set, warm and at a steady 64 km/h.
      if (!this.stored.length) return 'NO DATA';
      const pid = parseInt(c.slice(2, 4), 16);
      const frozen: Record<number, number[]> = {
        0x04: [105], 0x05: [127], 0x06: [151], 0x07: [144], 0x0c: [0x21, 0x70], 0x0d: [64], 0x11: [41],
      };
      return frozen[pid] ? this.frame([0x42, pid, 0x00, ...frozen[pid]]) : 'NO DATA';
    }
    return '?';
  }

  async send(text: string) {
    const reply = this.answer(text.trim());
    setTimeout(() => this.listeners.forEach((l) => l(reply + '\r\r>')), this.opts.latencyMs ?? 25);
  }

  onData(listener: (chunk: string) => void) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  onClose(listener: () => void) {
    this.closers.add(listener);
    return () => { this.closers.delete(listener); };
  }

  async close() {
    if (active === this) active = null;
    this.listeners.clear();
  }
}
