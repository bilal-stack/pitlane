import { compile } from '../formula';

const run = (f: string, data: number[]) => {
  const c = compile(f);
  if (!c.ok) throw new Error(c.error);
  return c.run(data);
};

describe('custom sensor formulas', () => {
  it('reads the usual forms', () => {
    expect(run('A', [42])).toBe(42);
    expect(run('A-40', [130])).toBe(90);
    expect(run('(A*256+B)/4', [0x1a, 0xf8])).toBe(1726);
    expect(run('A * 100 / 255', [255])).toBe(100);
    expect(run('0x10 + .5', [])).toBe(16.5);
  });

  it('follows the usual order: * before +, & after +, brackets first', () => {
    expect(run('2+3*4', [])).toBe(14);
    expect(run('(2+3)*4', [])).toBe(20);
    expect(run('A+1&0x0F', [0x1e])).toBe(0x0f);
    expect(run('-A*2', [3])).toBe(-6);
    expect(run('A<<8|B', [0x12, 0x34])).toBe(0x1234);
    expect(run('A>>4', [0xf0])).toBe(15);
  });

  it('has the functions forum formulas use', () => {
    expect(run('signed(A)', [200])).toBe(-56);
    expect(run('signed(A)', [100])).toBe(100);
    expect(run('signed(A*256+B, 16)/10', [0xff, 0x9c])).toBe(-10);
    expect(run('bit(A, 7)', [0x80])).toBe(1);
    expect(run('bit(A, 0)', [0x80])).toBe(0);
    expect(run('max(A, B, 10)', [3, 7])).toBe(10);
    expect(run('round(A/3)', [10])).toBe(3);
  });

  it('gives no value rather than a wrong one', () => {
    // C is needed but the answer has two bytes: a missing byte is not zero.
    expect(run('A+B+C', [1, 2])).toBeNull();
    expect(compile('A+B+C')).toMatchObject({ bytes: 3 });
    expect(run('A/B', [5, 0])).toBeNull();
    expect(run('A%B', [5, 0])).toBeNull();
  });

  it('explains a mistake, and where it is', () => {
    expect(compile('')).toMatchObject({ ok: false, error: 'Enter a formula, such as A or (A*256+B)/4' });
    expect(compile('(A+1')).toMatchObject({ ok: false, error: 'Expected ")"', at: 4 });
    expect(compile('a+1')).toMatchObject({ ok: false, error: 'Bytes are capital letters: A' });
    expect(compile('A+X')).toMatchObject({ ok: false, error: '"X" is not a byte (A to H) or a function', at: 2 });
    expect(compile('A+;')).toMatchObject({ ok: false, error: '";" is not part of a formula', at: 2 });
    expect(compile('A B')).toMatchObject({ ok: false, error: 'Unexpected "B"' });
    expect(compile('bit(A)')).toMatchObject({ ok: false, error: 'bit() takes 2 values' });
  });

  it('cannot run code', () => {
    expect(compile('constructor')).toMatchObject({ ok: false });
    expect(compile('A.constructor')).toMatchObject({ ok: false });
    expect(compile('process.exit(1)')).toMatchObject({ ok: false });
  });
});
