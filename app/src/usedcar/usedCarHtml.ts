import { esc } from '../report/reportHtml';
import { CANNOT_SEE, type Flag, type Tone } from './usedCarCheck';

const TONE: Record<Tone, string> = { ok: '#1E9E57', warn: '#C47F00', bad: '#D93344', unknown: '#8E9099' };

/** A printable A4 copy of the used-car check, to keep or send to the seller. */
export function usedCarHtml(
  v: { tone: 'ok' | 'warn' | 'bad'; title: string; detail: string },
  flags: readonly Flag[],
  m: { car: string; at: number; facts: [string, string][] },
): string {
  const date = new Date(m.at).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `<!doctype html><html><head><meta charset="utf-8"><title>Used car check</title>
<style>
  @page { size: A4; margin: 18mm; }
  body { font-family: -apple-system, Roboto, 'Segoe UI', Arial, sans-serif; color: #15161A; font-size: 12pt; }
  h1 { font-size: 20pt; margin: 0 0 2mm; } .muted { color: #6A6C75; }
  .verdict { margin: 8mm 0; padding: 6mm; border: 1px solid #DDD; border-left: 6px solid ${TONE[v.tone]}; border-radius: 4mm; }
  .verdict b { font-size: 16pt; color: ${TONE[v.tone]}; display: block; margin-bottom: 1mm; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 6mm; }
  td { padding: 2mm 0; border-bottom: 1px solid #EEE; vertical-align: top; } td:first-child { width: 42%; color: #6A6C75; }
  .f { padding: 3mm 0 3mm 4mm; border-left: 3px solid; margin-bottom: 2mm; } .f b { display: block; }
  footer { margin-top: 10mm; font-size: 9pt; color: #6A6C75; }
</style></head><body>
<h1>Used car check</h1><div class="muted">${esc(m.car)} · ${esc(date)}</div>
<div class="verdict"><b>${esc(v.title)}</b><span class="muted">${esc(v.detail)}</span></div>
<table>${m.facts.map(([k, val]) => `<tr><td>${esc(k)}</td><td>${esc(val)}</td></tr>`).join('')}</table>
<h2>What the car reports</h2>
${flags.map((f) => `<div class="f" style="border-color:${TONE[f.tone]}"><b>${esc(f.title)}</b><span class="muted">${esc(f.detail)}</span></div>`).join('')}
<footer>${esc(CANNOT_SEE)} Read from the car's on-board diagnostics (OBD-II).</footer>
</body></html>`;
}
