// The formula language for custom sensors: how the bytes of an answer become a number. The same
// shape as the formulas car forums share for Torque-style "extra PIDs", e.g. (A*256+B)/4-40.
// Parsed by hand, never eval'd: a formula pasted from a forum must not be able to run code.
//
//   A … H         the answer's data bytes, after the mode and PID echo
//   + - * / %     arithmetic; division by zero gives no value, not Infinity
//   & | << >>     bit operations on whole numbers
//   ( )           grouping; numbers may be decimal (0.5) or hex (0x7F)
//   signed(x)     x read as a signed byte (200 -> -56); signed(x, 16) for two bytes
//   bit(x, n)     bit n of x (0 is the lowest), 0 or 1
//   min max abs round

export type Compiled = { ok: true; bytes: number; run: (data: readonly number[]) => number | null };
export type CompileError = { ok: false; error: string; at: number };

type Node =
  | { k: 'num'; v: number }
  | { k: 'byte'; i: number }
  | { k: 'neg'; a: Node }
  | { k: 'bin'; op: string; a: Node; b: Node }
  | { k: 'call'; f: string; args: Node[] };

const FUNCS: Record<string, [number, number]> = { signed: [1, 2], bit: [2, 2], min: [2, 8], max: [2, 8], abs: [1, 1], round: [1, 1] };
const LEVELS: string[][] = [['|'], ['&'], ['<<', '>>'], ['+', '-'], ['*', '/', '%']];

class Fail extends Error { constructor(msg: string, public at: number) { super(msg); } }

function tokenize(src: string): { t: string; at: number }[] {
  const out: { t: string; at: number }[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    const m = /^(0x[0-9a-fA-F]+|\d+(?:\.\d+)?|\.\d+|[A-Za-z_][A-Za-z0-9_]*|<<|>>|[-+*/%&|(),])/.exec(src.slice(i));
    if (!m) throw new Fail(`"${c}" is not part of a formula`, i);
    out.push({ t: m[0], at: i });
    i += m[0].length;
  }
  return out;
}

function parse(src: string): Node {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p]?.t;
  const at = () => toks[p]?.at ?? src.length;
  const expect = (t: string) => { if (peek() !== t) throw new Fail(`Expected "${t}"`, at()); p++; };

  const level = (n: number): Node => {
    if (n === LEVELS.length) return unary();
    let a = level(n + 1);
    while (peek() != null && LEVELS[n].includes(peek()!)) {
      const op = toks[p++].t;
      a = { k: 'bin', op, a, b: level(n + 1) };
    }
    return a;
  };
  const unary = (): Node => {
    if (peek() === '-') { p++; return { k: 'neg', a: unary() }; }
    if (peek() === '+') { p++; return unary(); }
    return primary();
  };
  const primary = (): Node => {
    const tok = toks[p];
    if (!tok) throw new Fail('The formula ends too soon', src.length);
    const t = tok.t;
    if (t === '(') { p++; const e = level(0); expect(')'); return e; }
    if (/^0x/i.test(t)) { p++; return { k: 'num', v: parseInt(t, 16) }; }
    if (/^[\d.]/.test(t)) { p++; return { k: 'num', v: parseFloat(t) }; }
    if (/^[A-H]$/.test(t)) { p++; return { k: 'byte', i: t.charCodeAt(0) - 65 }; }
    const f = t.toLowerCase();
    if (FUNCS[f]) {
      p++;
      expect('(');
      const args: Node[] = [level(0)];
      while (peek() === ',') { p++; args.push(level(0)); }
      expect(')');
      const [lo, hi] = FUNCS[f];
      if (args.length < lo || args.length > hi) throw new Fail(`${f}() takes ${lo === hi ? lo : `${lo} to ${hi}`} value${hi === 1 ? '' : 's'}`, tok.at);
      return { k: 'call', f, args };
    }
    if (/^[a-h]$/.test(t)) throw new Fail(`Bytes are capital letters: ${t.toUpperCase()}`, tok.at);
    if (/^[A-Za-z]/.test(t)) throw new Fail(`"${t}" is not a byte (A to H) or a function`, tok.at);
    throw new Fail(`Unexpected "${t}"`, tok.at);
  };

  if (!toks.length) throw new Fail('Enter a formula, such as A or (A*256+B)/4', 0);
  const tree = level(0);
  if (p < toks.length) throw new Fail(`Unexpected "${toks[p].t}"`, toks[p].at);
  return tree;
}

const maxByte = (n: Node): number =>
  n.k === 'byte' ? n.i + 1 : n.k === 'neg' ? maxByte(n.a) : n.k === 'bin' ? Math.max(maxByte(n.a), maxByte(n.b)) : n.k === 'call' ? Math.max(0, ...n.args.map(maxByte)) : 0;

function evaluate(n: Node, d: readonly number[]): number {
  switch (n.k) {
    case 'num': return n.v;
    case 'byte': return d[n.i];
    case 'neg': return -evaluate(n.a, d);
    case 'bin': {
      const a = evaluate(n.a, d), b = evaluate(n.b, d);
      switch (n.op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/': return b === 0 ? NaN : a / b;
        case '%': return b === 0 ? NaN : a % b;
        case '&': return Math.trunc(a) & Math.trunc(b);
        case '|': return Math.trunc(a) | Math.trunc(b);
        case '<<': return Math.trunc(a) * 2 ** Math.trunc(b);
        default: return Math.floor(Math.trunc(a) / 2 ** Math.trunc(b));
      }
    }
    case 'call': {
      const v = n.args.map((x) => evaluate(x, d));
      switch (n.f) {
        case 'signed': {
          const bits = v[1] ?? 8, x = Math.trunc(v[0]), top = 2 ** bits;
          return x >= top / 2 ? x - top : x;
        }
        case 'bit': return Math.floor(Math.trunc(v[0]) / 2 ** Math.trunc(v[1])) % 2;
        case 'min': return Math.min(...v);
        case 'max': return Math.max(...v);
        case 'abs': return Math.abs(v[0]);
        default: return Math.round(v[0]);
      }
    }
  }
}

/** Checks a formula once; the result runs it on each answer. */
export function compile(src: string): Compiled | CompileError {
  try {
    const tree = parse(src);
    const bytes = maxByte(tree);
    return {
      ok: true,
      bytes,
      // An answer shorter than the formula needs gives no value: a missing byte is not a zero.
      run: (data) => {
        if (data.length < bytes) return null;
        const v = evaluate(tree, data);
        return Number.isFinite(v) ? v : null;
      },
    };
  } catch (e) {
    return e instanceof Fail ? { ok: false, error: e.message, at: e.at } : { ok: false, error: 'This formula cannot be read', at: 0 };
  }
}
