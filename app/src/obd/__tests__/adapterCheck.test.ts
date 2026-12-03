import { checkAdapter, claimedVersion, cleanReply, recognised } from '../adapterCheck';

const genuine = { 'AT@1': 'OBDII to RS232 Interpreter\r\r>', ATDP: 'AUTO, ISO 15765-4 (CAN 11/500)', ATRV: '12.6V', STI: '?', 'AT@9': '?\r\r>' };

describe('adapter check', () => {
  it('cleans replies and tells "?" from an answer', () => {
    expect(cleanReply('\r\rOBDII to RS232 Interpreter\r\r>')).toBe('OBDII to RS232 Interpreter');
    expect(cleanReply(null)).toBeNull();
    expect(recognised('?')).toBe(false);
    expect(recognised('')).toBe(false);
    expect(recognised(null)).toBe(false);
    expect(recognised('12.6V')).toBe(true);
  });

  it('reads the claimed version', () => {
    expect(claimedVersion('ELM327 v1.5')).toBe('1.5');
    expect(claimedVersion('ELM327 v2.1a')).toBe('2.1a');
    expect(claimedVersion('OBDII')).toBeNull();
  });

  it('passes an adapter that answers real commands and refuses the made-up one', () => {
    const r = checkAdapter('ELM327 v2.3', genuine);
    expect([r.chip, r.verdict.tone, r.findings]).toEqual(['elm', 'ok', []]);
  });

  it('calls a v1.5 a copy, and one that answers anything unreliable', () => {
    expect(checkAdapter('ELM327 v1.5', genuine).chip).toBe('copy');
    expect(checkAdapter('ELM327 v1.5', genuine).verdict.tone).toBe('warn');
    const faker = checkAdapter('ELM327 v2.1', { ...genuine, 'AT@9': 'OK', STI: 'OK' });
    // An adapter that says OK to everything is not an STN chip either.
    expect([faker.chip, faker.verdict.tone]).toEqual(['copy', 'bad']);
  });

  it('recognises an STN chip', () => {
    const r = checkAdapter('ELM327 v1.4b', { ...genuine, STI: 'STN2120 v5.6.19' });
    expect([r.chip, r.verdict.tone]).toEqual(['stn', 'ok']);
  });

  it('notes missing voltage and protocol name', () => {
    const r = checkAdapter('ELM327 v2.1', { ...genuine, ATRV: '?', ATDP: null });
    expect(r.findings.map((f) => f.title)).toEqual(['No battery voltage', 'Does not name the protocol']);
  });
});
