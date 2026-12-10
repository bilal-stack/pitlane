import { Elm327 } from '../../obd/elm327';
import { SimulatedElm } from '../../transport/simulator';
import { normalise, type CustomSensor, type SensorDraft } from '../customSensor';
import { compile, type Compiled } from '../formula';

const sensor = (d: Partial<SensorDraft>): { sensor: CustomSensor; formula: Compiled } => {
  const s = { id: 'x', ...normalise({ name: 'x', mode: '22', pid: '', header: '', formula: 'A', unit: '', ...d }) };
  return { sensor: s, formula: compile(s.formula) as Compiled };
};

describe('custom sensors against the demo car', () => {
  it('asks each ECU at its address and reads the answers', async () => {
    let ms = 600_000;
    const elm = new Elm327(new SimulatedElm({ latencyMs: 0, now: () => ms }));
    await elm.init();
    ms += 300_000; // warmed up: the gearbox oil has reached 75 °C
    const r = await elm.readCustom([
      sensor({ pid: '1940', header: '7E1', formula: 'A-40' }),
      sensor({ pid: 'F40C', formula: '(A*256+B)/4' }),
      sensor({ pid: '2002', header: '7E0' }),
      sensor({ pid: '1234', header: '7E1' }),
      sensor({ pid: '1940', header: '7E5' }),
      sensor({ mode: '21', pid: '01' }),
      sensor({ pid: '1940', header: '18DA10F1' }),
    ]);
    expect(r[0]).toMatchObject({ kind: 'value', value: 75 });
    expect(r[1].kind).toBe('value');
    expect(r[2]).toEqual({ kind: 'refused', reason: 'Locked: this reading needs dealer access.' });
    expect(r[3]).toEqual({ kind: 'refused', reason: 'This ECU does not have that code.' });
    expect(r[4]).toEqual({ kind: 'none', reason: 'No answer: this car may not have it.' });
    expect(r[5]).toEqual({ kind: 'refused', reason: 'This ECU does not answer that mode.' });
    expect(r[6]).toEqual({ kind: 'none', reason: 'The ECU address has the wrong length for this car.' });
    ms += 1000;
    // The header is back to the standard one: ordinary readings still come from the engine.
    expect(await elm.readPid(0x0c)).not.toBeNull();
  });

  it('lets no other reading slip in while an ECU address is set', async () => {
    const elm = new Elm327(new SimulatedElm({ latencyMs: 2 }));
    await elm.init();
    const [custom, speed] = await Promise.all([
      elm.readCustom([sensor({ pid: '1940', header: '7E1', formula: 'A-40' })]),
      // Started right after: must wait until the header is back.
      elm.readPid(0x0d),
    ]);
    expect(custom[0].kind).toBe('value');
    expect(speed).not.toBeNull();
  });
});
