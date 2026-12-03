import type { HealthResult } from './health';

export interface ReportMeta {
  car: string;
  vin: string | null;
  protocol: string | null;
  at: number;
  /** Extra rows for the vehicle table, e.g. distance since codes cleared. */
  facts: [string, string][];
}

/** Everything that goes into the HTML is text from the car or the user: escape it all. */
export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const TONE = { ok: '#1E9E57', warn: '#C47F00', bad: '#D93344' } as const;

/** A printable A4 report. Light on purpose: it is meant to be printed or emailed. */
export function reportHtml(h: HealthResult, m: ReportMeta): string {
  const date = new Date(m.at).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const color = h.score >= 85 ? TONE.ok : h.score >= 60 ? TONE.warn : TONE.bad;
  const rows: [string, string][] = [['Vehicle', m.car], ...(m.vin ? [['VIN', m.vin] as [string, string]] : []), ...(m.protocol ? [['Protocol', m.protocol] as [string, string]] : []), ...m.facts];
  return `<!doctype html><html><head><meta charset="utf-8"><title>Vehicle health report</title>
<style>
  @page { size: A4; margin: 18mm; }
  body { font-family: -apple-system, Roboto, 'Segoe UI', Arial, sans-serif; color: #15161A; font-size: 12pt; }
  h1 { font-size: 20pt; margin: 0 0 2mm; } .muted { color: #6A6C75; }
  .score { display: flex; align-items: center; gap: 8mm; margin: 8mm 0; padding: 6mm; border: 1px solid #DDD; border-radius: 4mm; }
  .num { font-size: 40pt; font-weight: 800; color: ${color}; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 6mm; }
  td { padding: 2mm 0; border-bottom: 1px solid #EEE; vertical-align: top; } td:first-child { width: 38%; color: #6A6C75; }
  .f { padding: 3mm 0 3mm 4mm; border-left: 3px solid; margin-bottom: 2mm; } .f b { display: block; }
  footer { margin-top: 10mm; font-size: 9pt; color: #6A6C75; }
</style></head><body>
<h1>Vehicle health report</h1><div class="muted">${esc(date)}</div>
<div class="score"><div class="num">${h.score}</div><div><b>${esc(h.grade)}</b><div class="muted">Health score out of 100</div></div></div>
<table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
<h2>Findings</h2>
${h.findings.map((f) => `<div class="f" style="border-color:${TONE[f.tone]}"><b>${esc(f.title)}</b><span class="muted">${esc(f.detail)}</span></div>`).join('')}
<footer>Read from the car's on-board diagnostics (OBD-II). The score summarises the findings above; it is not a mechanical inspection.</footer>
</body></html>`;
}
