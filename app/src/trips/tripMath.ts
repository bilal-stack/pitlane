// Turns a trip's samples into distance, time, fuel and cost. Pure: no React, no storage.

export interface Sample {
  /** Milliseconds since epoch. */
  t: number;
  speed: number | null; // km/h
  rpm: number | null;
  maf: number | null; // g/s
  fuelRate: number | null; // L/h (PID 5E), preferred over MAF when the car reports it
}

export type FuelType = 'petrol' | 'diesel';

/** Stoichiometric air-fuel ratio and density (g/L) used to turn air flow into fuel. */
const FUEL: Record<FuelType, { afr: number; density: number }> = {
  petrol: { afr: 14.7, density: 745 },
  diesel: { afr: 14.5, density: 832 },
};

/**
 * A gap longer than this between two samples means the adapter stalled or the app was
 * paused; integrating across it would invent distance, so the gap is skipped.
 */
export const MAX_GAP_MS = 10_000;

export interface TripStats {
  durationS: number;
  movingS: number;
  idleS: number;
  distanceKm: number;
  maxSpeed: number;
  avgSpeed: number; // over moving time
  litres: number | null; // null when the car reports neither MAF nor fuel rate
  economy: number | null; // L/100 km, only once the trip is long enough to mean something
  cost: number | null;
}

/** Litres per hour at one sample, or null if the car gives nothing to work from. */
export function fuelPerHour(s: Sample, fuel: FuelType): number | null {
  if (s.fuelRate != null) return s.fuelRate;
  if (s.maf == null) return null;
  const { afr, density } = FUEL[fuel];
  return (s.maf * 3600) / (afr * density);
}

export function tripStats(samples: Sample[], fuel: FuelType, pricePerLitre: number | null): TripStats {
  let distance = 0, moving = 0, idle = 0, litres = 0, fuelKnown = false, maxSpeed = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    if (s.speed != null) maxSpeed = Math.max(maxSpeed, s.speed);
    if (i === 0) continue;
    const p = samples[i - 1];
    const dtMs = s.t - p.t;
    if (dtMs <= 0 || dtMs > MAX_GAP_MS) continue;
    const dtH = dtMs / 3_600_000;
    if (p.speed != null && s.speed != null) {
      const avg = (p.speed + s.speed) / 2;
      distance += avg * dtH;
      if (avg > 0.5) moving += dtMs / 1000;
      else if ((s.rpm ?? 0) > 0) idle += dtMs / 1000;
    }
    const f0 = fuelPerHour(p, fuel), f1 = fuelPerHour(s, fuel);
    if (f0 != null && f1 != null) {
      litres += ((f0 + f1) / 2) * dtH;
      fuelKnown = true;
    }
  }
  const durationS = samples.length > 1 ? (samples[samples.length - 1].t - samples[0].t) / 1000 : 0;
  const l = fuelKnown ? litres : null;
  return {
    durationS,
    movingS: moving,
    idleS: idle,
    distanceKm: distance,
    maxSpeed,
    avgSpeed: moving > 0 ? distance / (moving / 3600) : 0,
    litres: l,
    // Under half a kilometre, L/100 km swings wildly (a cold start reads 40+).
    economy: l != null && distance >= 0.5 ? (l / distance) * 100 : null,
    cost: l != null && pricePerLitre != null ? l * pricePerLitre : null,
  };
}

/** Evenly picks at most `max` points, always keeping the first and last. */
export function downsample(values: number[], max: number): number[] {
  if (values.length <= max) return values.slice();
  const out: number[] = [];
  for (let i = 0; i < max; i++) out.push(values[Math.round((i * (values.length - 1)) / (max - 1))]);
  return out;
}

export const formatDuration = (s: number) => {
  if (s < 60) return `${Math.round(s)} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
};

/** One line per sample, for a spreadsheet. */
export function samplesToCsv(samples: Sample[], fuel: FuelType): string {
  const rows = ['time,speed_kmh,rpm,maf_gs,fuel_lh'];
  for (const s of samples) {
    const f = fuelPerHour(s, fuel);
    rows.push([new Date(s.t).toISOString(), s.speed ?? '', s.rpm ?? '', s.maf ?? '', f == null ? '' : f.toFixed(2)].join(','));
  }
  return rows.join('\n');
}
