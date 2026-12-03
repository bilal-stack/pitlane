// Generates the app's screens as SVG files for import into Penpot.
// Run: node tools/make-screens.mjs   (from C:\obd-app\design)
// Output: screens/NN-name.svg and index.html (a preview of all screens).
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'screens');
mkdirSync(OUT, { recursive: true });

// ---------- tokens ----------
const C = {
  bg: '#000000', surface: '#111214', surface2: '#1C1D21', border: '#2A2B30',
  text: '#F5F5F7', muted: '#8E9099', accent: '#FFB020', accentDim: '#2A2110',
  ok: '#2ED573', okDim: '#0E2A1A', danger: '#FF4757', dangerDim: '#2A0E12',
  info: '#3FA9F5', infoDim: '#0B1620', onAccent: '#000000',
};
const UI = 'Inter, sans-serif';
const MONO = "'JetBrains Mono', monospace";
const W = 360, H = 800;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ---------- primitives ----------
const rect = (x, y, w, h, fill, r = 0, stroke = null, sw = 1, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill || 'none'}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ''} ${extra}/>`;
const circle = (cx, cy, r, fill, stroke = null, sw = 1) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill || 'none'}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ''}/>`;
const line = (x1, y1, x2, y2, c, sw = 1, extra = '') =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="${sw}" ${extra}/>`;

// Text: y is the TOP of the line box; baseline is derived from the size.
function text(x, y, s, o = {}) {
  const size = o.size || 15;
  const anchor = o.align === 'center' ? 'middle' : o.align === 'right' ? 'end' : 'start';
  const attrs = [
    `x="${x}"`, `y="${(y + size * 0.82).toFixed(1)}"`, `font-family="${o.mono ? MONO : UI}"`,
    `font-size="${size}"`, `font-weight="${o.weight || 400}"`, `fill="${o.color || C.text}"`,
    `text-anchor="${anchor}"`,
  ];
  if (o.ls) attrs.push(`letter-spacing="${o.ls}"`);
  return `<text ${attrs.join(' ')}>${esc(s)}</text>`;
}
// Wraps by an estimated character width; returns [svg, height].
function para(x, y, s, w, o = {}) {
  const size = o.size || 15, lh = (o.lh || 1.4) * size;
  const per = Math.max(8, Math.floor(w / (size * (o.mono ? 0.6 : 0.52))));
  const lines = [];
  let cur = '';
  for (const word of s.split(' ')) {
    if ((cur + ' ' + word).trim().length > per) { lines.push(cur.trim()); cur = word; } else cur += ' ' + word;
  }
  if (cur.trim()) lines.push(cur.trim());
  const ax = o.align === 'center' ? x + w / 2 : o.align === 'right' ? x + w : x;
  return [lines.map((l, i) => text(ax, y + i * lh, l, o)).join(''), lines.length * lh];
}
const label = (x, y, s, color = C.muted) => text(x, y, s.toUpperCase(), { size: 11, weight: 600, color, ls: 1.2 });

// ---------- icons (24x24 line icons) ----------
const I = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  route: '<circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  bt: '<path d="m7 7 10 10-5 5V2l5 5L7 17"/>',
  btOff: '<path d="m17 17-5 5V12l-5 5"/><path d="m2 2 20 20"/><path d="M14.5 9.5 17 7l-5-5v4.5"/>',
  right: '<path d="m9 18 6-6-6-6"/>', left: '<path d="m15 18-6-6 6-6"/>', down: '<path d="m6 9 6 6 6-6"/>',
  car: '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>', x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', minus: '<path d="M5 12h14"/>',
  thermo: '<path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  sliders: '<path d="M4 21v-7"/><path d="M4 10V3"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M20 21v-5"/><path d="M20 12V3"/><path d="M2 14h4"/><path d="M10 8h4"/><path d="M18 16h4"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>', plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  report: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  timer: '<path d="M10 2h4"/><path d="m12 14 3-3"/><circle cx="12" cy="14" r="8"/>',
  fuel: '<path d="M3 22h12"/><path d="M4 9h10"/><path d="M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18"/><path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9.83a2 2 0 0 0-.59-1.42L18 5"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/>',
  chart: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>',
  plug: '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
  record: '<circle cx="12" cy="12" r="8"/>',
  edit: '<path d="M12 20h9"/><path d="M16.4 3.6a2.1 2.1 0 1 1 3 3L7 19l-4 1 1-4Z"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M15 2v2"/><path d="M15 20v2"/><path d="M2 15h2"/><path d="M2 9h2"/><path d="M20 15h2"/><path d="M20 9h2"/><path d="M9 2v2"/><path d="M9 20v2"/>',
  copy: '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  battery: '<rect x="2" y="7" width="16" height="10" rx="2"/><path d="M22 11v2"/>',
  grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
  flip: '<path d="M12 3v18"/><path d="M16 7h3a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-3"/><path d="M8 7H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h3"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15 15 0 0 1 0 20a15 15 0 0 1 0-20"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2-6.2 3.2 1.2-6.8-5-4.9 6.9-1z"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
};
const icon = (name, x, y, size = 24, color = C.text, sw = 2) =>
  `<g transform="translate(${x} ${y}) scale(${size / 24})" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${I[name]}</g>`;

// ---------- components ----------
const card = (x, y, w, h, fill = C.surface) => rect(x, y, w, h, fill, 16, C.border, 1);

function statusBar() {
  return text(20, 12, '9:41', { size: 13, weight: 600 }) +
    icon('bt', 272, 13, 14, C.text) +
    [4, 7, 10].map((h, i) => rect(294 + i * 5, 23 - h, 3, h, C.text, 1)).join('') +
    rect(318, 13, 22, 11, null, 3, C.text, 1.5) + rect(320, 15, 15, 7, C.text, 1);
}
function appBar(title, o = {}) {
  let s = '', x = 20;
  if (o.back) { s += icon('left', 12, 52, 24); x = 46; }
  s += text(x, o.back ? 52 : 48, title, { size: o.back ? 18 : 26, weight: 700 });
  (o.actions || []).forEach((a, i) => { s += icon(a, 316 - i * 40, 52, 24, C.text); });
  return s;
}
function bottomNav(active) {
  let s = rect(0, 728, 360, 72, C.surface) + line(0, 728, 360, 728, C.border);
  [['home', 'Home'], ['gauge', 'Dashboard'], ['alert', 'Codes'], ['route', 'Trips'], ['grid', 'More']].forEach(([ic, lb], i) => {
    const cx = 36 + i * 72, on = i === active, col = on ? C.accent : C.muted;
    if (on) s += rect(cx - 28, 738, 56, 30, C.accentDim, 15);
    s += icon(ic, cx - 11, 742, 22, col) + text(cx, 774, lb, { size: 11, weight: on ? 600 : 500, color: col, align: 'center' });
  });
  return s;
}
function btn(label, x, y, w, kind = 'primary', h = 52) {
  const fill = kind === 'primary' ? C.accent : kind === 'danger' ? C.danger : C.surface2;
  const stroke = kind === 'ghost' ? C.border : kind === 'dangerGhost' ? C.danger : null;
  const color = kind === 'primary' ? C.onAccent : kind === 'danger' ? '#FFFFFF' : kind === 'dangerGhost' ? C.danger : C.text;
  return rect(x, y, w, h, kind === 'dangerGhost' ? 'none' : fill, 14, stroke, 1.5) +
    text(x + w / 2, y + h / 2 - 9, label, { size: 16, weight: 700, color, align: 'center' });
}
function ad(y) {
  return rect(20, y, 320, 50, C.surface2, 8, C.border, 1, 'stroke-dasharray="4 4"') +
    text(32, y + 18, 'AD', { size: 10, weight: 700, color: C.muted, ls: 1 }) +
    text(58, y + 17, 'Banner ad (AdMob 320×50) · parked screens only', { size: 11, color: C.muted });
}
function chip(x, y, s, color, bg, w) {
  const width = w || Math.round(s.length * 7 + 24);
  return rect(x, y, width, 28, bg, 14) + text(x + width / 2, y + 7, s, { size: 12, weight: 600, color, align: 'center' });
}
function toggle(x, y, on) {
  return rect(x, y, 44, 26, on ? C.accent : C.surface2, 13, on ? null : C.border) + circle(on ? x + 31 : x + 13, y + 13, 10, on ? C.onAccent : C.muted);
}
function segmented(x, y, w, items, active) {
  const each = w / items.length;
  let s = rect(x, y, w, 36, C.surface2, 10);
  items.forEach((it, i) => {
    if (i === active) s += rect(x + 3 + i * each, y + 3, each - 6, 30, C.accent, 8);
    s += text(x + i * each + each / 2, y + 10, it, { size: 13, weight: 600, color: i === active ? C.onAccent : C.muted, align: 'center' });
  });
  return s;
}
function listRow(y, title, sub, right, o = {}) {
  let s = '';
  let x = 20;
  if (o.icon) { s += rect(20, y + 8, 40, 40, o.iconBg || C.surface2, 12) + icon(o.icon, 28, y + 16, 24, o.iconColor || C.accent); x = 74; }
  s += text(x, y + (sub ? 10 : 18), title, { size: 15, weight: 600 });
  if (sub) s += text(x, y + 32, sub, { size: 12, color: C.muted });
  if (right) s += text(o.chevron === false ? 340 : 318, y + 18, right, { size: 14, color: o.rightColor || C.muted, align: 'right', mono: o.mono });
  if (o.chevron !== false) s += icon('right', 318, y + 16, 20, C.muted);
  if (!o.last) s += line(x, y + 56, 340, y + 56, C.border);
  return s;
}

// Arc gauge (270°) as stroked paths.
const arcD = (cx, cy, r, a0, a1) => {
  const p = (a) => [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};
function gauge(x, y, size, pct, o = {}) {
  const sw = o.sw || Math.max(6, size * 0.07), r = size / 2 - sw, cx = x + size / 2, cy = y + size / 2, a0 = 135, sweep = 270;
  const col = o.color || C.accent;
  let s = `<path d="${arcD(cx, cy, r, a0, a0 + sweep)}" stroke="${C.surface2}" stroke-width="${sw}" fill="none" stroke-linecap="round"/>`;
  if (o.red) s += `<path d="${arcD(cx, cy, r, a0 + sweep * o.red, a0 + sweep)}" stroke="${C.danger}" stroke-opacity="0.45" stroke-width="${sw}" fill="none"/>`;
  if (pct > 0) s += `<path d="${arcD(cx, cy, r, a0, a0 + sweep * pct)}" stroke="${col}" stroke-width="${sw}" fill="none" stroke-linecap="round"/>`;
  if (o.ticks) for (let i = 0; i <= o.ticks; i++) {
    const a = (a0 + sweep * i / o.ticks) * Math.PI / 180, r1 = r - sw - 4, r2 = r - sw - (i % 2 ? 8 : 13);
    s += line((cx + r1 * Math.cos(a)).toFixed(1), (cy + r1 * Math.sin(a)).toFixed(1), (cx + r2 * Math.cos(a)).toFixed(1), (cy + r2 * Math.sin(a)).toFixed(1), C.muted, 1.5);
  }
  if (o.needle) {
    const a = (a0 + sweep * pct) * Math.PI / 180, rn = r - sw - 16;
    s += line(cx, cy, (cx + rn * Math.cos(a)).toFixed(1), (cy + rn * Math.sin(a)).toFixed(1), col, 3, 'stroke-linecap="round"') + circle(cx, cy, 6, col);
  }
  return s;
}
// Small gauge tile used on the dashboard.
function gaugeTile(x, y, w, h, name, value, unit, pct, color = C.accent) {
  return card(x, y, w, h) + text(x + 14, y + 12, name, { size: 12, color: C.muted }) +
    gauge(x + w - 62, y + 10, 50, pct, { sw: 5, color }) +
    text(x + 14, y + h - 44, value, { size: 28, weight: 700, mono: true, color: color === C.danger ? C.danger : C.text }) +
    text(x + 14, y + h - 14, unit, { size: 12, color: C.muted, mono: true });
}
function sparkline(x, y, w, h, pts, color = C.accent, sw = 2) {
  const max = Math.max(...pts), min = Math.min(...pts), span = max - min || 1;
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${(x + i * w / (pts.length - 1)).toFixed(1)} ${(y + h - (p - min) / span * h).toFixed(1)}`).join(' ');
  return `<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
}
const progress = (x, y, w, pct, color) => rect(x, y, w, 6, C.surface2, 3) + rect(x, y, Math.max(6, w * pct), 6, color, 3);
const dot = (cx, cy, color) => circle(cx, cy, 4, color);

// ---------- screens ----------
const screens = [];
const screen = (id, name, body, o = {}) => screens.push({ id, name, w: o.w || W, h: o.h || H, body: (o.noStatus ? '' : statusBar()) + body });

// 01 Welcome
screen('01', 'Welcome', (() => {
  let s = gauge(60, 96, 240, 0.62, { ticks: 12, needle: true, red: 0.82, sw: 14 });
  s += text(180, 250, '3,450', { size: 34, weight: 700, mono: true, align: 'center' });
  s += text(180, 294, 'RPM', { size: 12, color: C.muted, align: 'center', ls: 1.5 });
  s += text(180, 384, 'PITLANE', { size: 34, weight: 800, align: 'center', ls: 4 });
  s += text(180, 432, 'Know your car. Free.', { size: 18, weight: 600, color: C.accent, align: 'center' });
  s += para(36, 468, 'Read and clear fault codes, watch live engine data and check if your car is ready for inspection, with any ELM327 Bluetooth adapter.', 288, { size: 15, color: C.muted, align: 'center' })[0];
  [['alert', 'Fault codes'], ['gauge', 'Live data'], ['shield', 'Emissions']].forEach(([ic, l], i) => {
    const cx = 76 + i * 104;
    s += icon(ic, cx - 12, 588, 24, C.accent) + text(cx, 620, l, { size: 12, weight: 500, align: 'center' });
  });
  s += btn('Get started', 20, 676, 320);
  s += text(180, 744, 'By continuing you accept the Terms and Privacy Policy', { size: 11, color: C.muted, align: 'center' });
  return s;
})());

// 02 Plug in adapter
screen('02', 'Plug in adapter', (() => {
  let s = appBar('Set up', { back: true });
  s += label(20, 96, 'Step 1 of 2', C.accent) + text(20, 116, 'Plug in your adapter', { size: 26, weight: 700 });
  [['plug', 'Find the OBD2 port', 'Usually under the dashboard, left of the steering wheel.'],
   ['key', 'Turn the ignition on', 'Engine running, or the key at position II with the dash lights on.'],
   ['bt', 'Turn on Bluetooth', 'Only used to talk to your adapter. No location is collected.']].forEach(([ic, t, d], i) => {
    const y = 172 + i * 104;
    s += card(20, y, 320, 92) + rect(36, y + 18, 44, 44, C.accentDim, 12) + icon(ic, 46, y + 28, 24, C.accent);
    s += text(96, y + 16, t, { size: 16, weight: 700 }) + para(96, y + 40, d, 230, { size: 13, color: C.muted, lh: 1.35 })[0];
  });
  s += card(20, 498, 320, 150) + rect(110, 530, 140, 64, C.surface2, 12, C.muted, 2);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) s += circle(129 + i * 15, 551 + r * 22, 3.5, r === 0 && (i === 3 || i === 5) ? C.accent : C.muted);
  s += text(180, 614, '16-pin OBD2 port', { size: 12, color: C.muted, align: 'center' });
  s += btn('Continue', 20, 716, 320);
  return s;
})());

// 03 Choose adapter
screen('03', 'Choose adapter', (() => {
  let s = appBar('Set up', { back: true });
  s += label(20, 96, 'Step 2 of 2', C.accent) + text(20, 116, 'Choose your adapter', { size: 26, weight: 700 });
  s += text(20, 156, 'Searching for Bluetooth devices…', { size: 14, color: C.muted }) + icon('refresh', 316, 154, 20, C.accent);
  s += label(20, 196, 'Likely adapters');
  [['OBDII', '00:1D:A5:68:98:8B · Classic', true], ['V-LINK', 'BLE · strong signal', false]].forEach(([n, d, sel], i) => {
    const y = 218 + i * 76;
    s += rect(20, y, 320, 64, sel ? '#1F1A0E' : C.surface, 14, sel ? C.accent : C.border, sel ? 2 : 1);
    s += icon('bt', 36, y + 20, 24, sel ? C.accent : C.text) + text(72, y + 12, n, { size: 16, weight: 700 }) + text(72, y + 36, d, { size: 12, color: C.muted, mono: true });
    s += circle(316, y + 32, 10, 'none', sel ? C.accent : C.muted, 2) + (sel ? circle(316, y + 32, 5, C.accent) : '');
  });
  s += label(20, 384, 'Other devices');
  ['Galaxy Buds2', 'JBL Flip 5', 'Unknown (4C:3A:…)'].forEach((n, i) => {
    const y = 406 + i * 52;
    s += text(36, y + 14, n, { size: 15, color: C.muted }) + line(36, y + 51, 340, y + 51, C.border);
  });
  s += card(20, 578, 320, 104, C.infoDim) + icon('info', 36, 594, 20, C.info);
  s += para(66, 594, "Can't see it? Most adapters show up as OBDII, V-LINK or VEEPEAK. The pairing code is usually 1234 or 0000.", 258, { size: 13, lh: 1.4 })[0];
  s += btn('Connect', 20, 716, 320);
  return s;
})());

// 04 Connecting
screen('04', 'Connecting', (() => {
  let s = appBar('Connecting', { back: true });
  s += gauge(90, 116, 180, 0.66, { sw: 10 }) + icon('bt', 164, 180, 32, C.accent);
  s += text(180, 326, 'Talking to your car', { size: 22, weight: 700, align: 'center' });
  s += para(40, 360, 'Keep the ignition on. This takes up to 20 seconds the first time.', 280, { size: 14, color: C.muted, align: 'center' })[0];
  [['Bluetooth connected', 'OBDII', 2], ['Adapter found', 'ELM327 v1.5', 2], ['Detecting protocol', 'ISO 15765-4 CAN 11/500', 1], ['Reading supported sensors', '', 0]].forEach(([l, d, st], i) => {
    const y = 440 + i * 56;
    if (st === 2) s += circle(40, y + 12, 12, C.ok) + icon('check', 32, y + 4, 16, C.onAccent, 3);
    else if (st === 1) s += circle(40, y + 12, 11, C.accentDim, C.accent, 2) + circle(40, y + 12, 4, C.accent);
    else s += circle(40, y + 12, 11, 'none', C.border, 2);
    s += text(66, y + 2, l, { size: 15, weight: st ? 600 : 400, color: st ? C.text : C.muted });
    if (d) s += text(66, y + 24, d, { size: 12, mono: true, color: C.muted });
  });
  s += btn('Cancel', 20, 716, 320, 'ghost');
  return s;
})());

// 05 Home
screen('05', 'Home', (() => {
  let s = label(20, 50, 'My car') + text(20, 66, '2016 VW Golf 1.4 TSI', { size: 22, weight: 700 }) + icon('down', 262, 70, 20, C.muted) + icon('sliders', 316, 66, 24);
  s += chip(20, 104, '● Connected · ELM327 v1.5 · CAN', C.ok, C.okDim, 232);
  s += card(20, 148, 320, 156) + circle(64, 196, 28, C.okDim, C.ok, 3) + icon('check', 52, 184, 24, C.ok, 2.5);
  s += text(108, 172, 'No fault codes', { size: 20, weight: 700 }) + text(108, 200, 'Readiness: 9 of 10 monitors ready', { size: 13, color: C.muted });
  s += btn('Scan now', 36, 240, 136, 'primary', 48) + btn('Full report', 184, 240, 140, 'ghost', 48);
  s += label(20, 324, 'Live') + text(340, 322, 'Open dashboard', { size: 13, weight: 600, color: C.accent, align: 'right' });
  [['Engine RPM', '820', 'rpm', C.text], ['Coolant', '88', '°C', C.text], ['Battery', '14.2', 'V', C.ok], ['Fuel trim (LT)', '+2.3', '%', C.text]].forEach(([l, v, u, col], i) => {
    const x = 20 + (i % 2) * 164, y = 346 + Math.floor(i / 2) * 92;
    s += card(x, y, 156, 80) + text(x + 14, y + 12, l, { size: 12, color: C.muted });
    s += text(x + 14, y + 32, v, { size: 28, weight: 700, mono: true, color: col }) + text(x + 18 + v.length * 17, y + 44, u, { size: 13, color: C.muted, mono: true });
  });
  s += label(20, 538, 'Tools');
  [['shield', 'Readiness'], ['info', 'Vehicle'], ['timer', '0-100'], ['wrench', 'Service']].forEach(([ic, l], i) => {
    const x = 20 + i * 82;
    s += card(x, 560, 74, 78) + icon(ic, x + 25, 576, 24, C.accent) + text(x + 37, 610, l, { size: 12, weight: 500, align: 'center' });
  });
  s += card(20, 652, 320, 62) + icon('route', 36, 671, 22, C.muted);
  s += text(70, 662, 'Yesterday · 18.4 km · 32 min', { size: 14, weight: 600 }) + text(70, 684, '6.1 L/100 km · avg 34 km/h', { size: 12, color: C.muted }) + icon('right', 310, 673, 20, C.muted);
  return s + bottomNav(0);
})());

// 06 Dashboard
screen('06', 'Dashboard', (() => {
  let s = appBar('Dashboard', { actions: ['edit', 'record'] });
  s += chip(20, 92, '● Live · 8 readings/s', C.ok, C.okDim, 150) + chip(178, 92, 'Recording off', C.muted, C.surface2, 110);
  s += card(20, 132, 320, 236);
  s += gauge(70, 140, 220, 0.38, { ticks: 16, needle: true, red: 0.85, sw: 12 });
  s += text(180, 262, '2,310', { size: 34, weight: 700, mono: true, align: 'center' }) + text(180, 302, 'RPM ×1000', { size: 11, color: C.muted, align: 'center', ls: 1 });
  s += text(36, 336, '0', { size: 11, color: C.muted, mono: true }) + text(324, 336, '7', { size: 11, color: C.muted, mono: true, align: 'right' });
  s += card(20, 380, 320, 84) + text(36, 392, 'Speed', { size: 12, color: C.muted });
  s += text(36, 410, '64', { size: 44, weight: 700, mono: true }) + text(96, 430, 'km/h', { size: 14, color: C.muted, mono: true });
  s += text(324, 400, 'Gear (est.) 3', { size: 13, color: C.muted, align: 'right' }) + text(324, 424, 'Load 41 %', { size: 13, color: C.muted, align: 'right' });
  const tiles = [['Coolant', '88', '°C', 0.55, C.accent], ['Intake air', '31', '°C', 0.3, C.accent], ['Throttle', '14', '%', 0.14, C.accent],
    ['Boost', '0.2', 'bar', 0.2, C.accent], ['Battery', '14.2', 'V', 0.7, C.ok], ['STFT B1', '+18', '%', 0.9, C.danger]];
  tiles.forEach(([n, v, u, p, c], i) => { s += gaugeTile(20 + (i % 2) * 164, 476 + Math.floor(i / 2) * 82, 156, 74, n, v, u, p, c); });
  return s + bottomNav(1);
})());

// 07 Dashboard edit
screen('07', 'Dashboard edit', (() => {
  let s = appBar('Edit dashboard', { back: true });
  s += text(20, 92, 'Drag to reorder. Tap × to remove.', { size: 14, color: C.muted });
  const names = [['Engine RPM', 'Large dial'], ['Speed', 'Digital'], ['Coolant', 'Small dial'], ['Intake air', 'Small dial'], ['Throttle', 'Small dial'], ['Battery', 'Small dial']];
  names.forEach(([n, t], i) => {
    const y = 124 + i * 60;
    s += card(20, y, 320, 52) + icon('grip', 30, y + 14, 24, C.muted) + text(62, y + 8, n, { size: 15, weight: 600 }) + text(62, y + 28, t, { size: 12, color: C.muted });
    s += circle(318, y + 26, 13, C.dangerDim) + icon('x', 310, y + 18, 16, C.danger, 2.5);
  });
  s += rect(20, 490, 320, 52, 'none', 16, C.accent, 1.5, 'stroke-dasharray="6 5"') + icon('plus', 118, 504, 24, C.accent) + text(148, 506, 'Add a gauge', { size: 15, weight: 600, color: C.accent });
  s += rect(0, 560, 360, 240, C.surface, 0) + rect(0, 560, 360, 24, C.surface, 24) + rect(160, 570, 40, 4, C.border, 2);
  s += text(20, 590, 'Add a gauge', { size: 18, weight: 700 }) + rect(20, 622, 320, 40, C.surface2, 12) + icon('search', 32, 630, 22, C.muted) + text(62, 633, 'Search 42 sensors', { size: 14, color: C.muted });
  [['MAF air flow', 'g/s'], ['Timing advance', '°'], ['O2 sensor B1S1', 'V']].forEach(([n, u], i) => {
    const y = 674 + i * 40;
    s += text(20, y, n, { size: 15 }) + text(250, y, u, { size: 13, color: C.muted, mono: true }) + icon('plus', 314, y - 2, 22, C.accent);
  });
  return s;
})());

// 08 Fault codes
screen('08', 'Fault codes', (() => {
  let s = appBar('Fault codes', { actions: ['refresh'] });
  s += text(20, 88, 'Last scan: just now · Engine (ECU 7E8)', { size: 13, color: C.muted });
  s += chip(20, 114, '2 stored', C.danger, C.dangerDim, 90) + chip(118, 114, '1 pending', C.accent, C.accentDim, 96) + chip(222, 114, '0 permanent', C.muted, C.surface2, 108);
  [['P0171', 'System too lean (bank 1)', 'Stored', C.danger, 'Moderate'], ['P0420', 'Catalyst efficiency below threshold', 'Stored', C.danger, 'Moderate'], ['P0300', 'Random or multiple misfire detected', 'Pending', C.accent, 'Serious']].forEach(([code, d, st, col, sev], i) => {
    const y = 158 + i * 104;
    s += card(20, y, 320, 92) + rect(20, y, 4, 92, col, 2);
    s += text(38, y + 14, code, { size: 20, weight: 700, mono: true }) + chip(254, y + 12, st, col, col === C.danger ? C.dangerDim : C.accentDim, 72);
    s += text(38, y + 44, d, { size: 14 }) + text(38, y + 66, `${sev} · tap for causes and freeze frame`, { size: 12, color: C.muted });
  });
  s += btn('Scan again', 20, 478, 154, 'ghost', 48) + btn('Clear codes', 186, 478, 154, 'dangerGhost', 48);
  s += card(20, 542, 320, 108, C.infoDim) + icon('info', 36, 558, 20, C.info);
  s += para(66, 558, 'Clearing turns off the check engine light but does not fix the fault. Fix the cause first, or the code comes back.', 258, { size: 13, lh: 1.4 })[0];
  s += ad(664);
  return s + bottomNav(2);
})());

// 09 Code detail
screen('09', 'Code detail', (() => {
  let s = appBar('P0171', { back: true, actions: ['share'] });
  s += text(20, 92, 'System too lean (bank 1)', { size: 22, weight: 700 });
  s += chip(20, 128, 'Moderate · drive gently, fix soon', C.accent, C.accentDim, 232);
  s += para(20, 170, 'The engine is getting more air or less fuel than it expects, and the computer has added fuel to compensate beyond its normal limit.', 320, { size: 14, color: C.muted })[0];
  s += label(20, 262, 'Common causes');
  ['Vacuum or intake air leak', 'Dirty or faulty MAF sensor', 'Weak fuel pump or clogged filter', 'Leaking or clogged injectors'].forEach((c, i) => {
    s += dot(26, 294 + i * 28, C.accent) + text(40, 286 + i * 28, c, { size: 14 });
  });
  s += label(20, 410, 'Freeze frame · when the code was set');
  s += card(20, 432, 320, 196);
  [['Engine RPM', '2,140 rpm'], ['Vehicle speed', '64 km/h'], ['Coolant temp', '87 °C'], ['Engine load', '41 %'], ['Short term trim B1', '+18.0 %'], ['Long term trim B1', '+12.5 %']].forEach(([k, v], i) => {
    const y = 446 + i * 30;
    s += text(36, y, k, { size: 14, color: C.muted }) + text(324, y, v, { size: 14, mono: true, align: 'right', color: v.startsWith('+18') ? C.danger : C.text });
  });
  s += btn('Search fixes online', 20, 648, 320, 'ghost', 48);
  s += text(180, 714, 'Descriptions are general; check your car’s service manual.', { size: 11, color: C.muted, align: 'center' });
  return s;
})());

// 10 Clear codes confirm
screen('10', 'Clear codes confirm', (() => {
  let s = appBar('Fault codes', { actions: ['refresh'] });
  [0, 1, 2].forEach((i) => { s += card(20, 110 + i * 104, 320, 92); });
  s += rect(0, 0, 360, 800, '#000000', 0, null, 1, 'fill-opacity="0.72"');
  s += rect(0, 380, 360, 420, C.surface, 24) + rect(160, 392, 40, 4, C.border, 2);
  s += circle(180, 440, 26, C.dangerDim) + icon('alert', 166, 426, 28, C.danger);
  s += text(180, 482, 'Clear 3 fault codes?', { size: 22, weight: 700, align: 'center' });
  let by = 524;
  [['The check engine light turns off.', C.text], ['Readiness monitors reset. Your car can fail an inspection until you have driven 50-100 km.', C.accent], ['The codes come back if the fault is still there.', C.text]].forEach(([t, c]) => {
    const [svg, h] = para(44, by, t, 290, { size: 14, color: c === C.accent ? C.accent : C.muted, lh: 1.35 });
    s += dot(30, by + 9, c) + svg;
    by += h + 12;
  });
  s += btn('Cancel', 20, 700, 154, 'ghost') + btn('Clear codes', 186, 700, 154, 'danger');
  return s;
})());

// 11 All sensors
screen('11', 'All sensors', (() => {
  let s = appBar('Live data', { actions: ['search'] });
  s += text(20, 88, '42 sensors supported by this car', { size: 13, color: C.muted });
  let x = 20;
  ['All', 'Engine', 'Fuel', 'Air', 'O2', 'Power'].forEach((c, i) => {
    const w = c.length * 7 + 22;
    s += chip(x, 112, c, i === 0 ? C.onAccent : C.muted, i === 0 ? C.accent : C.surface2, w); x += w + 8;
  });
  const rows = [['Engine RPM', '812', 'rpm', [8, 8.2, 8.1, 8, 8.3, 8.1, 8.1]], ['Vehicle speed', '0', 'km/h', [0, 0, 0, 0, 0, 0, 0]], ['Coolant temp', '88', '°C', [80, 82, 84, 86, 87, 88, 88]], ['Intake air temp', '31', '°C', [30, 30, 31, 31, 31, 31, 31]],
    ['MAF air flow', '3.42', 'g/s', [3.3, 3.5, 3.4, 3.4, 3.5, 3.4, 3.4]], ['Throttle position', '14.1', '%', [14, 14, 14.1, 14, 14.1, 14, 14.1]], ['Engine load', '23.5', '%', [22, 24, 23, 25, 23, 24, 23.5]], ['Short term trim B1', '+1.6', '%', [1, 2, 0, 3, 1, 2, 1.6]],
    ['Long term trim B1', '+2.3', '%', [2.3, 2.3, 2.3, 2.3, 2.3, 2.3, 2.3]], ['O2 sensor B1S1', '0.72', 'V', [0.1, 0.8, 0.2, 0.7, 0.1, 0.8, 0.72]], ['Timing advance', '8.5', '°', [8, 9, 8, 8.5, 9, 8, 8.5]]];
  rows.forEach(([n, v, u, pts], i) => {
    const y = 156 + i * 52;
    s += text(20, y + 8, n, { size: 14 }) + sparkline(170, y + 6, 60, 20, pts, C.muted, 1.5);
    s += text(300, y + 6, v, { size: 16, weight: 600, mono: true, align: 'right' }) + text(306, y + 9, u, { size: 11, color: C.muted, mono: true });
    s += line(20, y + 40, 340, y + 40, C.border);
  });
  return s + bottomNav(1);
})());

// 12 Live graph
screen('12', 'Live graph', (() => {
  let s = appBar('Graph', { back: true, actions: ['pause', 'plus'] });
  s += segmented(20, 92, 320, ['30 s', '60 s', '5 min'], 1);
  s += card(20, 142, 320, 300);
  for (let i = 0; i < 5; i++) s += line(36, 172 + i * 56, 324, 172 + i * 56, C.border, 1, 'stroke-dasharray="3 5"');
  const rpm = [12, 14, 20, 34, 30, 26, 38, 44, 40, 30, 22, 18, 26, 36, 42, 39, 28, 22, 20, 24];
  const spd = [0, 2, 8, 18, 24, 28, 34, 42, 46, 48, 48, 46, 48, 52, 58, 62, 62, 60, 58, 58];
  s += sparkline(36, 172, 288, 224, rpm, C.accent, 2.5) + sparkline(36, 172, 288, 224, spd, C.info, 2.5);
  s += text(36, 408, '-60 s', { size: 11, color: C.muted, mono: true }) + text(324, 408, 'now', { size: 11, color: C.muted, mono: true, align: 'right' });
  [['Engine RPM', '2,310', 'rpm', C.accent, '780', '1,560', '3,420'], ['Vehicle speed', '58', 'km/h', C.info, '0', '41', '62']].forEach(([n, v, u, c, mn, av, mx], i) => {
    const y = 458 + i * 108;
    s += card(20, y, 320, 96) + rect(36, y + 18, 12, 12, c, 3) + text(58, y + 14, n, { size: 14, weight: 600 });
    s += text(324, y + 10, v, { size: 22, weight: 700, mono: true, align: 'right' }) + text(324, y + 40, u, { size: 11, color: C.muted, mono: true, align: 'right' });
    [['Min', mn], ['Avg', av], ['Max', mx]].forEach(([k, val], j) => { s += text(36 + j * 80, y + 58, k, { size: 11, color: C.muted }) + text(36 + j * 80, y + 74, val, { size: 13, mono: true }); });
  });
  s += btn('Record to log', 20, 690, 320, 'ghost', 48);
  return s;
})());

// 13 Readiness
screen('13', 'Readiness', (() => {
  let s = appBar('Emissions readiness', { back: true });
  s += card(20, 92, 320, 128) + circle(64, 140, 28, C.accentDim, C.accent, 3) + text(64, 126, '9/10', { size: 14, weight: 700, mono: true, align: 'center', color: C.accent });
  s += text(108, 110, 'Almost ready', { size: 20, weight: 700 }) + para(108, 138, 'One monitor has not finished. Drive normally for a few days.', 220, { size: 13, color: C.muted, lh: 1.35 })[0];
  s += text(36, 190, 'Check engine light: off · 1,240 km since codes cleared', { size: 12, color: C.muted });
  const mons = [['Misfire', 1], ['Fuel system', 1], ['Components', 1], ['Catalyst', 1], ['Heated catalyst', 2], ['Evaporative system', 0], ['Secondary air', 2], ['O2 sensor', 1], ['O2 sensor heater', 1], ['EGR / VVT', 1]];
  mons.forEach(([n, st], i) => {
    const y = 238 + i * 44;
    if (st === 1) s += circle(32, y + 12, 11, C.okDim) + icon('check', 25, y + 5, 14, C.ok, 3);
    else if (st === 0) s += circle(32, y + 12, 11, C.accentDim) + icon('minus', 25, y + 5, 14, C.accent, 3);
    else s += circle(32, y + 12, 11, C.surface2);
    s += text(54, y + 4, n, { size: 15, color: st === 2 ? C.muted : C.text });
    s += text(340, y + 5, st === 1 ? 'Complete' : st === 0 ? 'Incomplete' : 'Not supported', { size: 13, color: st === 1 ? C.ok : st === 0 ? C.accent : C.muted, align: 'right' });
    s += line(54, y + 34, 340, y + 34, C.border);
  });
  s += btn('How to complete it', 20, 700, 320, 'ghost', 48);
  return s;
})());

// 14 On-board tests (Mode 06)
screen('14', 'On-board tests', (() => {
  let s = appBar('On-board tests', { back: true });
  s += para(20, 92, 'Results of the self-tests your car runs while driving. A fail here often shows a problem before a fault code does.', 320, { size: 13, color: C.muted })[0];
  const tests = [['Catalyst bank 1', 0.21, 0.6, '0.21 / max 0.60', true], ['Misfire cylinder 1', 0, 37, '0 / max 37', true], ['Misfire cylinder 2', 2, 37, '2 / max 37', true],
    ['Misfire cylinder 3', 41, 37, '41 / max 37', false], ['Misfire cylinder 4', 1, 37, '1 / max 37', true], ['O2 sensor response', 92, 160, '92 ms / max 160', true], ['EVAP small leak', 0.012, 0.04, '0.012 / max 0.040', true]];
  tests.forEach(([n, v, mx, txt, pass], i) => {
    const y = 160 + i * 76;
    s += card(20, y, 320, 66) + text(36, y + 12, n, { size: 14, weight: 600 });
    s += chip(276, y + 9, pass ? 'Pass' : 'Fail', pass ? C.ok : C.danger, pass ? C.okDim : C.dangerDim, 50);
    s += progress(36, y + 44, 200, Math.min(1, v / mx), pass ? C.ok : C.danger) + text(324, y + 38, txt, { size: 11, color: C.muted, mono: true, align: 'right' });
  });
  return s;
})());

// 15 Vehicle info
screen('15', 'Vehicle info', (() => {
  let s = appBar('Vehicle', { back: true });
  s += card(20, 92, 320, 120) + rect(36, 108, 52, 52, C.accentDim, 14) + icon('car', 48, 120, 28, C.accent);
  s += text(102, 110, '2016 Volkswagen Golf', { size: 18, weight: 700 }) + text(102, 136, '1.4 TSI · petrol · EOBD', { size: 13, color: C.muted });
  s += text(36, 176, 'WVWZZZAUZGW123456', { size: 15, weight: 600, mono: true }) + icon('copy', 312, 174, 18, C.muted);
  s += label(20, 232, 'Engine computer');
  [['ECU name', 'ECM-EngineControl'], ['Calibration ID', '04E906027JT'], ['CVN', 'A41F 22C0'], ['Protocol', 'ISO 15765-4 CAN'], ['OBD standard', 'EOBD (Europe)']].forEach(([k, v], i) => {
    const y = 256 + i * 40;
    s += text(20, y, k, { size: 14, color: C.muted }) + text(340, y, v, { size: 14, mono: true, align: 'right' }) + line(20, y + 30, 340, y + 30, C.border);
  });
  s += label(20, 470, 'Adapter');
  [['Name', 'OBDII'], ['Chip', 'ELM327 v1.5'], ['Battery voltage', '12.4 V'], ['Connection', 'Bluetooth Classic']].forEach(([k, v], i) => {
    const y = 494 + i * 40;
    s += text(20, y, k, { size: 14, color: C.muted }) + text(340, y, v, { size: 14, mono: true, align: 'right' }) + line(20, y + 30, 340, y + 30, C.border);
  });
  s += para(20, 664, 'Many cheap adapters report v1.5 or v2.1 but support fewer commands. If a feature is missing, the adapter may be the cause.', 320, { size: 12, color: C.muted })[0];
  return s;
})());

// 16 Trips
screen('16', 'Trips', (() => {
  let s = appBar('Trips', { actions: ['record'] });
  s += card(20, 92, 320, 112) + label(36, 106, 'This month');
  [['412', 'km'], ['9h 20', 'driving'], ['6.4', 'L/100 km'], ['€58', 'fuel']].forEach(([v, u], i) => {
    const x = 36 + i * 76;
    s += text(x, 130, v, { size: 20, weight: 700, mono: true }) + text(x, 160, u, { size: 11, color: C.muted });
  });
  s += label(20, 224, 'Today');
  const trip = (y, t, d) => card(20, y, 320, 72) + sparkline(36, y + 18, 56, 36, [3, 8, 4, 9, 6, 12, 10], C.accent, 2) + text(108, y + 14, t, { size: 15, weight: 600 }) + text(108, y + 40, d, { size: 12, color: C.muted, mono: true }) + icon('right', 310, y + 26, 20, C.muted);
  s += trip(246, '08:12 → 08:44', '18.4 km · 32 min · 6.1 L/100');
  s += label(20, 336, 'Yesterday');
  s += trip(358, '17:40 → 18:05', '14.9 km · 25 min · 7.0 L/100') + trip(442, '07:55 → 08:20', '15.2 km · 25 min · 6.3 L/100');
  s += btn('Start recording a trip', 20, 590, 320);
  s += ad(664);
  return s + bottomNav(3);
})());

// 17 Trip detail
screen('17', 'Trip detail', (() => {
  let s = appBar('Trip · today 08:12', { back: true, actions: ['share'] });
  s += card(20, 92, 320, 170, '#0D0E10');
  for (let i = 0; i < 6; i++) s += line(20, 112 + i * 28, 340, 112 + i * 28, '#17181B', 1) + line(40 + i * 56, 92, 40 + i * 56, 262, '#17181B', 1);
  s += `<path d="M52 236 C 90 230, 96 190, 140 186 S 200 150, 230 140 S 290 110, 310 116" fill="none" stroke="${C.accent}" stroke-width="4" stroke-linecap="round"/>` + circle(52, 236, 6, C.ok) + circle(310, 116, 6, C.danger);
  const stats = [['18.4', 'km'], ['32', 'min'], ['34', 'avg km/h'], ['92', 'max km/h'], ['1.12', 'litres'], ['6.1', 'L/100 km'], ['€2.05', 'fuel cost'], ['4', 'min idle']];
  stats.forEach(([v, u], i) => {
    const x = 20 + (i % 4) * 82, y = 276 + Math.floor(i / 4) * 70;
    s += card(x, y, 74, 60) + text(x + 10, y + 10, v, { size: 17, weight: 700, mono: true }) + text(x + 10, y + 36, u, { size: 10, color: C.muted });
  });
  s += label(20, 428, 'Speed');
  s += card(20, 450, 320, 140) + sparkline(36, 470, 288, 100, [0, 12, 30, 48, 50, 44, 62, 80, 92, 70, 50, 52, 40, 30, 46, 34, 20, 8, 0], C.info, 2);
  s += btn('Export CSV', 20, 606, 154, 'ghost', 48) + btn('Delete trip', 186, 606, 154, 'dangerGhost', 48);
  return s;
})());

// 18 Performance
screen('18', 'Performance', (() => {
  let s = appBar('Performance', { back: true });
  s += segmented(20, 92, 320, ['0-100', '100-0', '¼ mile'], 0);
  s += card(20, 144, 320, 248);
  s += text(180, 170, 'READY', { size: 13, weight: 700, color: C.ok, align: 'center', ls: 2 });
  s += text(180, 196, '0.00', { size: 72, weight: 700, mono: true, align: 'center' }) + text(180, 282, 'seconds', { size: 13, color: C.muted, align: 'center' });
  s += progress(44, 324, 272, 0, C.accent) + text(44, 340, '0 km/h', { size: 12, mono: true, color: C.muted }) + text(316, 340, '100 km/h', { size: 12, mono: true, color: C.muted, align: 'right' });
  s += text(180, 364, 'Come to a full stop. The timer starts when you move.', { size: 12, color: C.muted, align: 'center' });
  s += card(20, 406, 320, 56, C.dangerDim) + icon('alert', 36, 422, 22, C.danger) + para(68, 418, 'Only on a closed road or track. Never on public roads.', 260, { size: 13 })[0];
  s += label(20, 482, 'Your runs');
  [['8.95 s', 'Best · 12 Nov', true], ['9.12 s', '12 Nov', false], ['9.40 s', '3 Nov', false]].forEach(([t, d, best], i) => {
    const y = 504 + i * 56;
    s += text(20, y + 10, t, { size: 18, weight: 700, mono: true, color: best ? C.accent : C.text }) + text(120, y + 14, d, { size: 13, color: C.muted });
    if (best) s += icon('star', 314, y + 10, 20, C.accent);
    s += line(20, y + 48, 340, y + 48, C.border);
  });
  s += btn('Arm timer', 20, 716, 320);
  return s;
})());

// 19 Health report
screen('19', 'Health report', (() => {
  let s = appBar('Health report', { back: true, actions: ['share'] });
  s += card(20, 92, 320, 128);
  s += gauge(32, 104, 100, 0.86, { sw: 9, color: C.ok }) + text(82, 140, '86', { size: 26, weight: 700, mono: true, align: 'center' }) + text(82, 172, '/100', { size: 11, color: C.muted, align: 'center' });
  s += text(148, 114, 'Good condition', { size: 18, weight: 700, color: C.ok }) + text(148, 142, '2016 VW Golf 1.4 TSI', { size: 13 }) + text(148, 164, 'Scanned 1 Dec 2026, 09:41', { size: 12, color: C.muted });
  const items = [['alert', 'Fault codes', '2 stored, 1 pending', C.danger], ['shield', 'Emissions readiness', '9 of 10 ready', C.accent], ['battery', 'Battery and charging', '12.4 V rest · 14.2 V running', C.ok],
    ['thermo', 'Cooling', 'Warms up normally, 88 °C', C.ok], ['fuel', 'Fuel trims', '+2.3 %, within ±10 %', C.ok], ['activity', 'On-board tests', '1 failed: misfire cyl. 3', C.danger]];
  items.forEach(([ic, t, d, c], i) => {
    const y = 236 + i * 62;
    s += rect(20, y, 40, 40, C.surface2, 12) + icon(ic, 28, y + 8, 24, c) + text(74, y + 2, t, { size: 15, weight: 600 }) + text(74, y + 24, d, { size: 12, color: C.muted });
    s += circle(332, y + 20, 5, c);
  });
  s += btn('Export PDF', 20, 612, 154, 'primary', 48) + btn('Share', 186, 612, 154, 'ghost', 48);
  s += ad(676);
  return s;
})());

// 20 Maintenance
screen('20', 'Maintenance', (() => {
  let s = appBar('Service', { back: true, actions: ['plus'] });
  s += text(20, 88, 'Odometer 84,350 km · updated from trips', { size: 13, color: C.muted });
  [['Oil and filter', '850 km left', 0.92, C.accent], ['Air filter', '6,200 km left', 0.58, C.ok], ['Brake fluid', 'Due in 4 months', 0.66, C.ok], ['Spark plugs', '22,000 km left', 0.27, C.ok]].forEach(([n, d, p, c], i) => {
    const y = 116 + i * 84;
    s += card(20, y, 320, 74) + rect(36, y + 16, 40, 40, C.surface2, 12) + icon('wrench', 44, y + 24, 24, c);
    s += text(90, y + 14, n, { size: 15, weight: 600 }) + text(324, y + 15, d, { size: 12, color: c, align: 'right' }) + progress(90, y + 46, 234, p, c);
  });
  s += label(20, 466, 'Service log');
  [['Oil change', '12 Jun 2026 · 76,100 km · €89'], ['Brake pads (front)', '3 Mar 2026 · 72,400 km · €140'], ['Tyres (winter)', '28 Oct 2025 · 66,900 km']].forEach(([t, d], i) => {
    s += listRow(488 + i * 58, t, d, null, { last: i === 2 });
  });
  s += ad(664);
  return s;
})());

// 21 Garage
screen('21', 'Garage', (() => {
  let s = appBar('Garage', { back: true, actions: ['plus'] });
  s += rect(20, 92, 320, 128, '#1F1A0E', 16, C.accent, 2) + rect(36, 108, 52, 52, C.accentDim, 14) + icon('car', 48, 120, 28, C.accent);
  s += text(102, 108, '2016 VW Golf 1.4 TSI', { size: 17, weight: 700 }) + text(102, 134, 'WVW…123456 · 84,350 km', { size: 12, color: C.muted, mono: true });
  s += chip(36, 176, '● Connected now', C.ok, C.okDim, 136) + chip(180, 176, '2 fault codes', C.danger, C.dangerDim, 116);
  s += card(20, 236, 320, 104) + rect(36, 252, 52, 52, C.surface2, 14) + icon('car', 48, 264, 28, C.muted);
  s += text(102, 252, '2011 Toyota Corolla 1.6', { size: 17, weight: 700 }) + text(102, 278, 'Last scanned 3 weeks ago', { size: 12, color: C.muted }) + chip(36, 302, 'No codes', C.ok, C.okDim, 84);
  s += rect(20, 356, 320, 72, 'none', 16, C.border, 1.5, 'stroke-dasharray="6 5"') + icon('plus', 104, 380, 24, C.muted) + text(134, 382, 'Add a vehicle', { size: 15, weight: 600, color: C.muted });
  s += para(20, 448, 'Each car keeps its own fault code history, trips and service reminders. The VIN is read automatically when you connect.', 320, { size: 13, color: C.muted })[0];
  s += ad(664);
  return s;
})());

// 22 More
screen('22', 'More', (() => {
  let s = appBar('More');
  s += label(20, 92, 'Tools');
  [['shield', 'Emissions readiness'], ['activity', 'On-board tests'], ['info', 'Vehicle info'], ['timer', 'Performance'], ['report', 'Health report'], ['wrench', 'Service'], ['flip', 'HUD mode']].forEach(([ic, t], i) => {
    s += listRow(112 + i * 56, t, null, null, { icon: ic });
  });
  s += label(20, 516, 'App');
  [['car', 'Garage'], ['sliders', 'Settings'], ['help', 'Adapter guide and help']].forEach(([ic, t], i) => {
    s += listRow(536 + i * 56, t, null, null, { icon: ic, iconColor: C.muted, last: i === 2 });
  });
  return s + bottomNav(4);
})());

// 23 Settings
screen('23', 'Settings', (() => {
  let s = appBar('Settings', { back: true });
  s += label(20, 92, 'Units');
  [['Distance', ['km', 'miles'], 0], ['Temperature', ['°C', '°F'], 0], ['Pressure', ['bar', 'psi', 'kPa'], 0], ['Fuel economy', ['L/100', 'mpg'], 0]].forEach(([n, opts, a], i) => {
    const y = 114 + i * 50;
    s += text(20, y + 10, n, { size: 15 }) + segmented(184, y, 156, opts, a);
  });
  s += label(20, 330, 'Adapter');
  s += listRow(350, 'OBDII', 'ELM327 v1.5 · Bluetooth Classic', 'Change', { chevron: false, rightColor: C.accent });
  s += text(20, 420, 'Connect automatically', { size: 15 }) + toggle(296, 414, true);
  s += text(20, 462, 'Protocol', { size: 15 }) + text(318, 462, 'Automatic', { size: 14, color: C.muted, align: 'right' }) + icon('right', 318, 460, 20, C.muted);
  s += label(20, 508, 'Driving');
  s += text(20, 532, 'Keep screen on while connected', { size: 15 }) + toggle(296, 526, true);
  s += label(20, 578, 'Privacy');
  s += text(20, 602, 'Personalised ads', { size: 15 }) + toggle(296, 596, false);
  s += listRow(636, 'Privacy policy', null, null, {});
  s += listRow(692, 'Export my data (CSV)', null, null, { last: true });
  s += text(180, 768, 'Pitlane 1.0.0', { size: 12, color: C.muted, align: 'center' });
  return s;
})());

// 24 HUD mode (mirrored for windscreen reflection)
screen('24', 'HUD mode', (() => {
  let inner = text(180, 150, '87', { size: 200, weight: 700, mono: true, align: 'center', color: C.accent });
  inner += text(180, 400, 'km/h', { size: 28, color: C.muted, align: 'center', mono: true });
  inner += rect(40, 480, 280, 14, C.surface2, 7) + rect(40, 480, 280 * 0.42, 14, C.ok, 7) + rect(40 + 280 * 0.85, 480, 280 * 0.15, 14, C.danger, 7, null, 1, 'fill-opacity="0.4"');
  inner += text(40, 506, '2,950 rpm', { size: 18, mono: true, color: C.text });
  inner += text(320, 506, '88 °C', { size: 18, mono: true, color: C.text, align: 'right' });
  let s = `<g transform="translate(360 0) scale(-1 1)">${inner}</g>`;
  s += text(180, 700, 'Mirrored for the windscreen · tap to exit', { size: 12, color: C.muted, align: 'center' });
  s += chip(126, 730, 'Mirror on', C.muted, C.surface2, 108);
  return s;
})(), { noStatus: true });

// 25 Disconnected
screen('25', 'Disconnected', (() => {
  let s = appBar('Connection lost', { back: true });
  s += circle(180, 210, 64, C.dangerDim) + icon('btOff', 150, 180, 60, C.danger, 2);
  s += text(180, 300, 'Lost the adapter', { size: 24, weight: 700, align: 'center' });
  s += para(40, 338, 'The last readings stay on screen. Check these, then reconnect.', 280, { size: 14, color: C.muted, align: 'center' })[0];
  [['key', 'Is the ignition still on?'], ['plug', 'Is the adapter firmly in the port?'], ['bt', 'Is the phone within a few metres?']].forEach(([ic, t], i) => {
    const y = 412 + i * 62;
    s += card(20, y, 320, 52) + icon(ic, 36, y + 14, 22, C.accent) + text(72, y + 16, t, { size: 15 });
  });
  s += btn('Reconnect', 20, 626, 320) + btn('Choose another adapter', 20, 690, 320, 'ghost');
  return s;
})());

// 00 Design system
screen('00', 'Design system', (() => {
  let s = rect(0, 0, 760, 800, C.bg);
  s += text(32, 28, 'Pitlane · design system', { size: 26, weight: 700 }) + text(32, 64, 'Black-first, amber accent, built to be read at a glance in a car.', { size: 14, color: C.muted });
  s += label(32, 104, 'Colours');
  [['bg', C.bg], ['surface', C.surface], ['surface-2', C.surface2], ['border', C.border], ['text', C.text], ['text-muted', C.muted], ['accent', C.accent], ['ok', C.ok], ['danger', C.danger], ['info', C.info]].forEach(([n, c], i) => {
    const x = 32 + (i % 5) * 140, y = 128 + Math.floor(i / 5) * 92;
    s += rect(x, y, 124, 48, c, 10, C.border, 1) + text(x, y + 56, n, { size: 12, weight: 600 }) + text(x, y + 72, c, { size: 11, color: C.muted, mono: true });
  });
  s += label(32, 330, 'Type');
  s += text(32, 352, 'Title 26 · Inter Bold', { size: 26, weight: 700 }) + text(32, 392, 'Heading 18 · Inter Bold', { size: 18, weight: 700 });
  s += text(32, 422, 'Body 15 · Inter Regular — explanations and lists', { size: 15 }) + text(32, 448, 'LABEL 11 · INTER SEMIBOLD, SPACED', { size: 11, weight: 600, color: C.muted, ls: 1.2 });
  s += text(32, 474, '2,310', { size: 44, weight: 700, mono: true }) + text(170, 494, 'Live values · JetBrains Mono (digits don’t jump)', { size: 13, color: C.muted });
  s += label(32, 548, 'Components');
  s += btn('Primary', 32, 572, 150) + btn('Secondary', 196, 572, 150, 'ghost') + btn('Destructive', 360, 572, 150, 'dangerGhost');
  s += chip(32, 640, '● Connected', C.ok, C.okDim, 110) + chip(152, 640, '2 stored', C.danger, C.dangerDim, 90) + chip(252, 640, '1 pending', C.accent, C.accentDim, 96) + toggle(360, 641, true) + toggle(414, 641, false);
  s += gauge(540, 560, 180, 0.45, { ticks: 12, needle: true, red: 0.85, sw: 11 });
  s += text(32, 764, 'Rules: no ads on Dashboard, Graph, Performance or HUD · touch targets ≥ 48 · 8 pt grid · 16 radius cards', { size: 12, color: C.muted });
  return s;
})(), { noStatus: true, w: 760 });

// ---------- write ----------
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
const files = [];
for (const sc of screens) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${sc.w}" height="${sc.h}" viewBox="0 0 ${sc.w} ${sc.h}">\n<title>${esc(sc.id + ' ' + sc.name)}</title>\n` +
    `<rect width="${sc.w}" height="${sc.h}" fill="${C.bg}"/>\n${sc.body}\n</svg>\n`;
  const file = `${sc.id}-${slug(sc.name)}.svg`;
  writeFileSync(join(OUT, file), svg);
  files.push({ file, ...sc });
}
files.sort((a, b) => a.id.localeCompare(b.id));
const html = `<!doctype html><html><head><meta charset="utf-8"><title>Pitlane screens</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;600;700&display=swap" rel="stylesheet">
<style>body{background:#0a0a0b;color:#f5f5f7;font-family:Inter,sans-serif;margin:24px}h1{font-size:20px}
.grid{display:flex;flex-wrap:wrap;gap:28px}figure{margin:0}figcaption{font-size:13px;color:#8e9099;margin-top:8px}
img,object{display:block;border:1px solid #2a2b30;border-radius:12px}</style></head><body>
<h1>Pitlane — ${files.length} boards</h1><div class="grid">
${files.map((f) => `<figure><object data="screens/${f.file}" type="image/svg+xml" width="${f.w}" height="${f.h}"></object><figcaption>${esc(f.id + ' ' + f.name)}</figcaption></figure>`).join('\n')}
</div></body></html>`;
writeFileSync(join(ROOT, 'index.html'), html);
console.log(`${files.length} boards written to ${OUT}`);
