// Display units. Every value is stored and computed in metric; conversion happens only
// when it is shown, so a change of units never changes a saved trip or reading.
import { formatValue, type PidDef } from './pids';

export interface Units {
  distance: 'km' | 'mi';
  temperature: 'C' | 'F';
  pressure: 'kPa' | 'bar' | 'psi';
  economy: 'L/100km' | 'mpg';
}

export const METRIC: Units = { distance: 'km', temperature: 'C', pressure: 'kPa', economy: 'L/100km' };

const KM_PER_MI = 1.609344;

export const toDistance = (km: number, u: Units) => (u.distance === 'mi' ? km / KM_PER_MI : km);
export const fromDistance = (d: number, u: Units) => (u.distance === 'mi' ? d * KM_PER_MI : d);
export const distanceUnit = (u: Units) => u.distance;
export const toSpeed = (kmh: number, u: Units) => (u.distance === 'mi' ? kmh / KM_PER_MI : kmh);
export const speedUnit = (u: Units) => (u.distance === 'mi' ? 'mph' : 'km/h');

/** UK mpg (imperial gallon), as UK drivers expect it. */
export function economyText(lPer100: number | null, u: Units): string {
  if (lPer100 == null || lPer100 <= 0) return '—';
  return u.economy === 'mpg' ? (282.481 / lPer100).toFixed(1) : lPer100.toFixed(1);
}
export const economyUnit = (u: Units) => (u.economy === 'mpg' ? 'mpg' : 'L/100 km');

/**
 * A sensor's value and unit in the chosen units. Temperatures, speeds, distances and
 * pressures convert; everything else (rpm, %, V, g/s) is shown as the car sends it.
 */
export function display(def: PidDef, v: number | null | undefined, u: Units): { text: string; unit: string } {
  if (v == null || !Number.isFinite(v)) return { text: '—', unit: unitFor(def, u) };
  const fmt = (x: number, decimals = def.decimals) =>
    x.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  switch (def.unit) {
    case '°C':
      return u.temperature === 'F' ? { text: fmt(v * 1.8 + 32, 0), unit: '°F' } : { text: formatValue(def, v), unit: '°C' };
    case 'km/h':
      return { text: fmt(toSpeed(v, u), 0), unit: speedUnit(u) };
    case 'km':
      return { text: fmt(toDistance(v, u), 0), unit: u.distance };
    case 'kPa':
      if (u.pressure === 'bar') return { text: fmt(v / 100, 2), unit: 'bar' };
      if (u.pressure === 'psi') return { text: fmt(v * 0.145038, 1), unit: 'psi' };
      return { text: formatValue(def, v), unit: 'kPa' };
    default:
      return { text: formatValue(def, v), unit: def.unit };
  }
}

export function unitFor(def: PidDef, u: Units): string {
  if (def.unit === '°C') return u.temperature === 'F' ? '°F' : '°C';
  if (def.unit === 'km/h') return speedUnit(u);
  if (def.unit === 'km') return u.distance;
  if (def.unit === 'kPa') return u.pressure;
  return def.unit;
}

/** A sensor value as a plain number in the chosen units (what `display` prints, unrounded). */
export function toUnits(def: PidDef, v: number, u: Units): number {
  switch (def.unit) {
    case '°C': return u.temperature === 'F' ? v * 1.8 + 32 : v;
    case 'km/h': return toSpeed(v, u);
    case 'km': return toDistance(v, u);
    case 'kPa': return u.pressure === 'bar' ? v / 100 : u.pressure === 'psi' ? v * 0.145038 : v;
    default: return v;
  }
}

/** The reverse of `toUnits`: a number typed in the chosen units, back to how the car sends it. */
export function fromUnits(def: PidDef, x: number, u: Units): number {
  switch (def.unit) {
    case '°C': return u.temperature === 'F' ? (x - 32) / 1.8 : x;
    case 'km/h': return u.distance === 'mi' ? x * KM_PER_MI : x;
    case 'km': return fromDistance(x, u);
    case 'kPa': return u.pressure === 'bar' ? x * 100 : u.pressure === 'psi' ? x / 0.145038 : x;
    default: return x;
  }
}
