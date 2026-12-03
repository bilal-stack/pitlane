import { healthCheck, type HealthInput } from '../health';
import { esc, reportHtml } from '../reportHtml';

const clean: HealthInput = { codes: { stored: [], pending: [], permanent: [] }, readiness: null, voltage: 12.6, rpm: 0, coolant: null };

describe('health check', () => {
  it('scores a clean car 100', () => {
    const h = healthCheck(clean);
    expect(h.score).toBe(100);
    expect(h.grade).toBe('Good');
    expect(h.findings.map((f) => f.title)).toEqual(['No fault codes', 'Battery 12.6 V']);
  });

  it('counts a code that is stored and permanent once, and halves pending ones', () => {
    const h = healthCheck({ ...clean, codes: { stored: ['P0420'], permanent: ['P0420'], pending: ['P0420', 'P0171'] } });
    const codeFindings = h.findings.filter((f) => /^P0/.test(f.title));
    expect(codeFindings).toHaveLength(2);
    const pending = codeFindings.find((f) => f.title.startsWith('P0171'))!;
    expect(pending.detail).toMatch(/Pending/);
    expect(h.score).toBe(100 - codeFindings.reduce((n, f) => n + f.points, 0));
  });

  it('tells charging voltage from resting voltage', () => {
    expect(healthCheck({ ...clean, voltage: 12.6, rpm: 800 }).findings[0].title).toBe('Charging 12.6 V');
    expect(healthCheck({ ...clean, voltage: 12.6, rpm: 800 }).score).toBe(85);
    expect(healthCheck({ ...clean, voltage: 14.1, rpm: 800 }).score).toBe(100);
    expect(healthCheck({ ...clean, voltage: 11.5 }).score).toBe(80);
  });

  it('puts problems first and never goes below 0', () => {
    const h = healthCheck({ ...clean, voltage: 11, coolant: 115, codes: { stored: ['P0300', 'P0301', 'P0302', 'P0303', 'P0304'], pending: [], permanent: [] } });
    expect(h.score).toBe(0);
    expect(h.grade).toBe('Needs attention');
    expect(h.findings[0].tone).toBe('bad');
  });
});

describe('report html', () => {
  it('escapes text from the car', () => {
    expect(esc(`<b>"x" & 'y'</b>`)).toBe('&lt;b&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/b&gt;');
    const html = reportHtml(healthCheck(clean), { car: '<script>alert(1)</script>', vin: null, protocol: null, at: 0, facts: [] });
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });
});
