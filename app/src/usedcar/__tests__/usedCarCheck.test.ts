import { Elm327 } from '../../obd/elm327';
import { SimulatedElm } from '../../transport/simulator';
import type { Readiness } from '../../obd/dtc';
import { cleanVin, usedCarCheck, verdict, vinCheckDigitOk, type UsedCarInput } from '../usedCarCheck';

const ready = (incomplete: number, milOn = false): Readiness => ({
  milOn, dtcCount: 0, diesel: false,
  monitors: Array.from({ length: 6 }, (_, i) => ({ name: `M${i}`, state: i < incomplete ? 'incomplete' : 'complete' })),
});

const clean: UsedCarInput = {
  vin: 'WVWZZZAUZGW123456', paperVin: null,
  codes: { stored: [], pending: [], permanent: [] },
  readiness: ready(0),
  kmSinceClear: 8400, warmupsSinceClear: 255, minutesSinceClear: 9000,
  kmWithLight: 0, minutesWithLight: 0, voltage: 12.6, rpm: 0,
};
const tones = (i: UsedCarInput) => usedCarCheck(i).map((f) => `${f.tone}: ${f.title}`);

describe('VINs', () => {
  it('cleans what a person types and refuses what cannot be a VIN', () => {
    expect(cleanVin(' wvw zzz-auzgw123456 ')).toBe('WVWZZZAUZGW123456');
    expect(cleanVin('WVWZZZAUZGW12345')).toBeNull();
    expect(cleanVin('WVWZZZAUZGW12345O')).toBeNull(); // O is never used
  });

  it('checks the North American check digit and leaves other VINs alone', () => {
    expect(vinCheckDigitOk('1M8GDM9AXKP042788')).toBe(true);
    expect(vinCheckDigitOk('1M8GDM9A1KP042788')).toBe(false);
    expect(vinCheckDigitOk('WVWZZZAUZGW123456')).toBeNull();
  });
});

describe('the check', () => {
  it('finds nothing wrong with a car driven normally', () => {
    expect(tones(clean)).toEqual([
      'ok: No recent clearing of fault codes', 'ok: No fault codes', 'ok: All 6 self-tests finished', 'ok: Battery 12.6 V',
    ]);
    expect(verdict(usedCarCheck(clean)).title).toBe('No red flags from the electronics');
  });

  it('catches codes cleared just before a viewing, by distance or by warm-ups', () => {
    const cleared = { ...clean, kmSinceClear: 12, warmupsSinceClear: 2, minutesSinceClear: 25, readiness: ready(4) };
    const f = usedCarCheck(cleared);
    expect(f[0]).toMatchObject({ tone: 'bad', title: 'Fault codes were cleared recently' });
    expect(f[0].detail).toContain('Only 12 km, 2 warm-ups, 25 minutes since');
    expect(f.map((x) => x.title)).toContain('4 of 6 self-tests not finished');
    expect(verdict(f).tone).toBe('bad');
    // Plenty of distance but almost no warm-ups still counts: a motorway trip straight after clearing.
    expect(usedCarCheck({ ...clean, kmSinceClear: 900, warmupsSinceClear: 3 })[0].tone).toBe('bad');
    expect(usedCarCheck({ ...clean, kmSinceClear: 600, warmupsSinceClear: 30 })[0]).toMatchObject({ tone: 'warn', title: 'Fault codes were cleared fairly recently' });
  });

  it('says when the car cannot tell', () => {
    const f = usedCarCheck({ ...clean, vin: null, kmSinceClear: null, warmupsSinceClear: null, minutesSinceClear: null });
    expect(f.filter((x) => x.tone === 'unknown').map((x) => x.title)).toEqual(['No VIN from the engine computer', 'When codes were last cleared: not reported']);
  });

  it('compares the VIN with the papers', () => {
    expect(tones({ ...clean, paperVin: clean.vin })).toContain('ok: VIN matches the papers');
    expect(tones({ ...clean, paperVin: 'WVWZZZAUZGW999999' })[0]).toBe('bad: VIN does not match the papers');
  });

  it('reports the warning light now and earlier, and leftover permanent codes', () => {
    expect(tones({ ...clean, readiness: ready(0, true), codes: { stored: ['P0301'], pending: ['P0301'], permanent: ['P0301'] } }).slice(0, 2))
      .toEqual(['bad: Check engine light is on', 'bad: Stored fault code: P0301']);
    const healed = usedCarCheck({ ...clean, kmWithLight: 140, codes: { stored: [], pending: [], permanent: ['P0420'] } });
    expect(healed.map((x) => `${x.tone}: ${x.title}`)).toEqual(expect.arrayContaining(['bad: Permanent code P0420', 'warn: The check engine light was on earlier']));
    expect(healed.find((x) => x.title.startsWith('The check'))!.detail).toContain('140 km');
  });

  it('writes distances in the units it is given', () => {
    const f = usedCarCheck({ ...clean, kmSinceClear: 100, warmupsSinceClear: null, minutesSinceClear: null }, (n) => `${Math.round(n / 1.609344)} mi`);
    expect(f[0].detail).toContain('Only 62 mi since');
  });
});

describe('against the demo car', () => {
  it('looks driven before the codes are cleared, and freshly cleared after', async () => {
    let ms = 0;
    const elm = new Elm327(new SimulatedElm({ latencyMs: 0, now: () => ms }));
    await elm.init();
    const read = async (): Promise<UsedCarInput> => ({
      vin: await elm.readVin(), paperVin: null,
      codes: { stored: await elm.readDtcs('stored'), pending: await elm.readDtcs('pending'), permanent: await elm.readDtcs('permanent') },
      readiness: await elm.readReadiness(),
      kmSinceClear: await elm.readPid(0x31), warmupsSinceClear: await elm.readPid(0x30), minutesSinceClear: await elm.readPid(0x4e),
      kmWithLight: await elm.readPid(0x21), minutesWithLight: await elm.readPid(0x4d),
      voltage: await elm.readVoltage(), rpm: await elm.readPid(0x0c),
    });
    const before = usedCarCheck(await read());
    expect(before.find((f) => f.title.includes('clearing'))).toMatchObject({ tone: 'ok', detail: '1,240 km, 52 warm-ups, 31 hours of running since they were last cleared.' });
    expect(before[0].title).toBe('Stored fault codes: P0171, P0420');

    await elm.clearDtcs();
    ms = 10 * 60_000;
    const after = usedCarCheck(await read());
    expect(after[0]).toMatchObject({ tone: 'bad', title: 'Fault codes were cleared recently' });
    expect(after[0].detail).toContain('Only 8 km, 0 warm-ups, 10 minutes since');
    // Clearing starts the self-tests over, as on a real car; the three continuous ones stay finished.
    expect(after.map((f) => f.title)).toContain('5 of 8 self-tests not finished');
  });
});
