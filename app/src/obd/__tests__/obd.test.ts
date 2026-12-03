import { decodeDtc, parseDtcs, parseReadiness, parseVin, readinessSummary, vinMake, vinYear } from '../dtc';
import { dtcInfo } from '../dtcInfo';
import { Elm327 } from '../elm327';
import { cleanLines, ElmError, parseResponse, primary, protocolKind } from '../parse';
import { decodePid, formatValue, PIDS, supportedFromBitmask } from '../pids';
import { SimulatedElm } from '../../transport/simulator';

describe('parseResponse', () => {
  it('reads a CAN 11-bit single frame per ECU', () => {
    const raw = '7E8 04 41 0C 1A F8 00 00 00\r7E9 04 41 0C 1A F0 00 00 00\r\r>';
    const map = parseResponse(raw, 'can11');
    expect(map.get('7E8')).toEqual([0x41, 0x0c, 0x1a, 0xf8]);
    expect(map.get('7E9')).toEqual([0x41, 0x0c, 0x1a, 0xf0]);
    expect(primary(map)).toEqual([0x41, 0x0c, 0x1a, 0xf8]);
  });

  it('reassembles a multi-frame VIN', () => {
    const raw = 'SEARCHING...\r7E8 10 14 49 02 01 57 56 57\r7E8 21 5A 5A 5A 41 55 5A 47\r7E8 22 57 31 32 33 34 35 36\r';
    expect(parseVin(primary(parseResponse(raw, 'can11')))).toBe('WVWZZZAUZGW123456');
  });

  it('reads CAN 29-bit and legacy frames', () => {
    expect(primary(parseResponse('18 DA F1 10 03 41 0D 40', 'can29'))).toEqual([0x41, 0x0d, 0x40]);
    // ISO 9141: 3 header bytes, data, checksum
    expect(primary(parseResponse('48 6B 10 41 0D 40 F9', 'legacy'))).toEqual([0x41, 0x0d, 0x40]);
  });

  it('throws on adapter errors and ignores OK lines', () => {
    expect(() => cleanLines('NO DATA\r>')).toThrow(ElmError);
    expect(() => cleanLines('CAN ERROR')).toThrow(ElmError);
    expect(() => cleanLines('?')).toThrow(ElmError);
    expect(cleanLines('BUS INIT: ...OK\r48 6B 10 41 00 BE 3F A8 13 00')).toEqual(['48 6B 10 41 00 BE 3F A8 13 00']);
  });

  it('maps protocol numbers', () => {
    expect(protocolKind('A6')).toBe('can11');
    expect(protocolKind('7')).toBe('can29');
    expect(protocolKind('3')).toBe('legacy');
    expect(protocolKind('0')).toBeNull();
  });
});

describe('pids', () => {
  it('decodes common sensors', () => {
    expect(decodePid(0x0c, [0x41, 0x0c, 0x1a, 0xf8])).toBe(1726);
    expect(decodePid(0x05, [0x41, 0x05, 128])).toBe(88);
    expect(decodePid(0x06, [0x41, 0x06, 128])).toBe(0);
    expect(decodePid(0x42, [0x41, 0x42, 0x37, 0x78])).toBeCloseTo(14.2, 2);
  });

  it('never reads a short or mismatched answer as a value', () => {
    expect(decodePid(0x0c, [0x41, 0x0c, 0x1a])).toBeNull();
    expect(decodePid(0x0c, [0x41, 0x0d, 0x1a, 0xf8])).toBeNull();
    expect(decodePid(0x0c, null)).toBeNull();
  });

  it('reads the supported-PID bitmask', () => {
    const { pids, more } = supportedFromBitmask(0x00, [0x41, 0x00, 0xbe, 0x3f, 0xa8, 0x13]);
    expect(pids).toContain(0x0c);
    expect(pids).toContain(0x01);
    expect(pids).not.toContain(0x02);
    expect(pids).not.toContain(0x20);
    expect(more).toBe(true);
  });

  it('formats fuel trims with a sign', () => {
    expect(formatValue(PIDS.get(0x07)!, 2.34)).toBe('+2.3');
    expect(formatValue(PIDS.get(0x0c)!, 1726)).toBe('1,726');
    expect(formatValue(PIDS.get(0x0c)!, null)).toBe('—');
  });
});

describe('fault codes', () => {
  it('decodes the system letter and digits', () => {
    expect(decodeDtc(0x01, 0x71)).toBe('P0171');
    expect(decodeDtc(0x44, 0x20)).toBe('C0420');
    expect(decodeDtc(0xc1, 0x00)).toBe('U0100');
    expect(decodeDtc(0x24, 0x2f)).toBe('P242F');
  });

  it('parses CAN answers with a count byte', () => {
    expect(parseDtcs([0x43, 0x02, 0x01, 0x71, 0x04, 0x20], 0x43, 'can11')).toEqual(['P0171', 'P0420']);
    expect(parseDtcs([0x43, 0x00], 0x43, 'can11')).toEqual([]);
  });

  it('parses legacy frames padded with zeros', () => {
    const payload = [0x43, 0x01, 0x71, 0x04, 0x20, 0x03, 0x00, 0x43, 0x03, 0x01, 0x00, 0x00, 0x00, 0x00];
    expect(parseDtcs(payload, 0x43, 'legacy')).toEqual(['P0171', 'P0420', 'P0300', 'P0301']);
  });

  it('describes known and unknown codes', () => {
    expect(dtcInfo('P0171').title).toMatch(/lean/);
    expect(dtcInfo('P1234').title).toMatch(/manufacturer/);
    expect(dtcInfo('P0399').title).toMatch(/Ignition/);
  });
});

describe('readiness and VIN', () => {
  it('decodes monitors for a petrol car', () => {
    const r = parseReadiness([0x41, 0x01, 0x82, 0x07, 0xe5, 0x04])!;
    expect(r.milOn).toBe(true);
    expect(r.dtcCount).toBe(2);
    expect(r.diesel).toBe(false);
    expect(r.monitors.find((m) => m.name === 'Evaporative system')!.state).toBe('incomplete');
    expect(r.monitors.find((m) => m.name === 'Secondary air')!.state).toBe('unsupported');
    expect(readinessSummary(r)).toEqual({ ready: 7, total: 8 });
  });

  it('reads year and make from a VIN', () => {
    expect(vinYear('WVWZZZAUZGW123456', 2026)).toBe(2016);
    expect(vinMake('WVWZZZAUZGW123456')).toBe('Volkswagen');
  });
});

describe('Elm327 session against the simulator', () => {
  it('initialises and reads sensors, codes and VIN', async () => {
    const elm = new Elm327(new SimulatedElm({ latencyMs: 1 }));
    const steps: string[] = [];
    const info = await elm.init((s) => steps.push(s));
    expect(steps).toEqual(['reset', 'configure', 'search', 'sensors', 'done']);
    expect(info.kind).toBe('can11');
    expect(info.version).toBe('ELM327 v1.5');
    expect(info.supported).toEqual(expect.arrayContaining([0x0c, 0x0d, 0x42, 0x46]));
    expect(await elm.readPid(0x0c)).toBeGreaterThan(500);
    expect(await elm.readPid(0x5c)).toBeNull(); // the demo car has no oil temp
    expect(await elm.readDtcs('stored')).toEqual(['P0171', 'P0420']);
    expect(await elm.readDtcs('pending')).toEqual(['P0300']);
    expect(await elm.readVin()).toBe('WVWZZZAUZGW123456');
    expect(await elm.clearDtcs()).toBe(true);
    expect(await elm.readDtcs('stored')).toEqual([]);
    elm.dispose();
  });

  it('runs commands one at a time even when asked in parallel', async () => {
    const elm = new Elm327(new SimulatedElm({ latencyMs: 5 }));
    await elm.init();
    const [rpm, speed, volt] = await Promise.all([elm.readPid(0x0c), elm.readPid(0x0d), elm.readPid(0x42)]);
    expect(rpm).not.toBeNull();
    expect(speed).not.toBeNull();
    expect(volt).toBeCloseTo(14.2, 1);
    elm.dispose();
  });
});
