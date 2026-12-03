import { parseCalIds, parseCvns, parseEcuName } from '../mode09';

const text = (s: string, len: number) => [...s].map((c) => c.charCodeAt(0)).concat(Array(len - s.length).fill(0));

describe('mode 09', () => {
  it('reads one or more calibration IDs on CAN', () => {
    expect(parseCalIds([0x49, 0x04, 0x01, ...text('03L906018JK', 16)], 'can11')).toEqual(['03L906018JK']);
    expect(parseCalIds([0x49, 0x04, 0x02, ...text('CAL1', 16), ...text('CAL2', 16)], 'can11')).toEqual(['CAL1', 'CAL2']);
  });

  it('joins legacy messages, dropping each one\'s header', () => {
    const id = text('ABCDEFGH', 16);
    const msgs: number[] = [];
    for (let i = 0; i < 4; i++) msgs.push(0x49, 0x04, i + 1, ...id.slice(i * 4, i * 4 + 4));
    expect(parseCalIds(msgs, 'legacy')).toEqual(['ABCDEFGH']);
  });

  it('shows verification numbers as hex', () => {
    expect(parseCvns([0x49, 0x06, 0x02, 0x1a, 0x2b, 0x3c, 0x4d, 0x00, 0x00, 0x0f, 0xf0], 'can11')).toEqual(['1A2B3C4D', '00000FF0']);
  });

  it('reads the ECU name with its acronym', () => {
    expect(parseEcuName([0x49, 0x0a, 0x01, ...text('ECM\0-EngineControl', 20)], 'can11')).toBe('EngineControl (ECM)');
    expect(parseEcuName([0x49, 0x0a, 0x01, ...text('TCM-Transmission', 20)], 'can29')).toBe('Transmission (TCM)');
    expect(parseEcuName([0x49, 0x02, 0x01], 'can11')).toBeNull();
  });
});
