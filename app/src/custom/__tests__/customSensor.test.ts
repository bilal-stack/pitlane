import { compile, type Compiled } from '../formula';
import { command, formatCustom, headerFits, normalise, readAnswer, replyAddress, validate, type SensorDraft } from '../customSensor';

const draft = (over: Partial<SensorDraft> = {}): SensorDraft => ({ name: 'Gearbox oil', mode: '22', pid: '1940', header: '7E1', formula: 'A-40', unit: '°C', ...over });
const f = (src: string) => compile(src) as Compiled;

describe('a custom sensor', () => {
  it('is accepted when complete, and tidied', () => {
    expect(validate(draft())).toEqual({});
    expect(normalise(draft({ pid: ' 19 40 ', header: '7e1' }))).toMatchObject({ pid: '1940', header: '7E1' });
    expect(command(normalise(draft({ pid: '19 40' })))).toBe('221940');
  });

  it('says what is wrong with each field', () => {
    const e = validate(draft({ name: ' ', pid: '19', header: '7E', formula: 'A+', unit: 'kilopascals' }));
    expect(e.name).toBe('Give it a name.');
    expect(e.pid).toMatch(/^4 hex digits for mode 22/);
    expect(e.header).toMatch(/^Three hex digits/);
    expect(e.formula).toBe('The formula ends too soon');
    expect(e.unit).toMatch(/short/);
    expect(validate(draft({ mode: '01', pid: '5C', header: '' }))).toEqual({});
  });

  it('knows which address answers', () => {
    expect(replyAddress('7E0', 'can11')).toBe('7E8');
    expect(replyAddress('7E1', 'can11')).toBe('7E9');
    expect(replyAddress('18DA10F1', 'can29')).toBe('18DAF110');
    expect(replyAddress('', 'can11')).toBeNull();
    expect(headerFits('7E0', 'can11')).toBe(true);
    expect(headerFits('7E0', 'can29')).toBe(false);
    expect(headerFits('7E0', 'legacy')).toBe(false);
    expect(headerFits('', 'legacy')).toBe(true);
  });
});

describe('reading an answer', () => {
  const s = { mode: '22' as const, pid: '1940' };

  it('takes the bytes after the echo', () => {
    expect(readAnswer(s, f('A-40'), [0x62, 0x19, 0x40, 0x7d])).toEqual({ kind: 'value', value: 85, bytes: [0x7d] });
    expect(readAnswer({ mode: '01', pid: '5C' }, f('A-40'), [0x41, 0x5c, 0x82])).toMatchObject({ value: 90 });
  });

  it('ignores an answer to something else', () => {
    expect(readAnswer(s, f('A'), [0x62, 0x19, 0x41, 0x7d])).toMatchObject({ kind: 'none', reason: 'The answer was for another request.' });
    expect(readAnswer(s, f('A'), [0x41, 0x0d, 0x20])).toMatchObject({ kind: 'none' });
  });

  it('explains a refusal in words', () => {
    expect(readAnswer(s, f('A'), [0x7f, 0x22, 0x31])).toEqual({ kind: 'refused', reason: 'This ECU does not have that code.' });
    expect(readAnswer(s, f('A'), [0x7f, 0x22, 0x33])).toMatchObject({ reason: 'Locked: this reading needs dealer access.' });
    expect(readAnswer(s, f('A'), [0x7f, 0x22, 0x99])).toMatchObject({ reason: 'Refused (code 99).' });
  });

  it('says when the answer is too short for the formula', () => {
    expect(readAnswer(s, f('A*256+B'), [0x62, 0x19, 0x40, 0x01])).toMatchObject({ kind: 'none', reason: 'The answer has 1 byte; the formula needs 2.' });
    expect(readAnswer(s, f('A'), null)).toMatchObject({ kind: 'none', reason: 'No answer.' });
  });

  it('shows sensible decimals', () => {
    expect([1726.25, 85.04, 3.14159, -0.5].map(formatCustom)).toEqual(['1726', '85', '3.14', '-0.5']);
  });
});
