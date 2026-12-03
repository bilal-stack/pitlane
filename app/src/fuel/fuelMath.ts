// The fuel log: real consumption from fill-ups, what fuel costs, and how the trip estimates
// compare. No React and no storage, so it tests without a car.

/** One visit to the pump. Distances in km, volumes in litres, money in the trip currency. */
export interface FillUp {
  id: string;
  at: number;
  odoKm: number;
  litres: number;
  /** What was paid; null when not noted. */
  total: number | null;
  /** Filled to the brim. Consumption is only measured between two full tanks. */
  full: boolean;
  /** A fill-up before this one was not logged, so the stretch up to here cannot be measured. */
  missed: boolean;
  note?: string;
}

/** The driving between two full tanks, and the fuel it took. */
export interface Segment {
  fromAt: number;
  toAt: number;
  fromKm: number;
  toKm: number;
  km: number;
  litres: number;
  lPer100: number;
  cost: number | null;
}

export const MAX_LITRES = 250;
export const MAX_FILLS = 500;

/** Oldest first by odometer; two at the same reading keep their date order. */
export const byOdo = (fills: readonly FillUp[]) => [...fills].sort((a, b) => a.odoKm - b.odoKm || a.at - b.at);

export const pricePerLitre = (f: Pick<FillUp, 'litres' | 'total'>) => (f.total != null && f.litres > 0 ? f.total / f.litres : null);

/**
 * Consumption from full tank to full tank. The fuel of a stretch is every fill after the first
 * full tank up to and including the next full one: what went in replaced what was burnt.
 * A stretch with a missed fill-up in it is skipped, and measuring starts again at its end.
 */
export function segments(fills: readonly FillUp[]): Segment[] {
  const sorted = byOdo(fills);
  const out: Segment[] = [];
  let start: FillUp | null = null;
  let litres = 0;
  let cost: number | null = 0;
  let broken = false;
  for (const f of sorted) {
    if (start) {
      litres += f.litres;
      cost = cost == null || f.total == null ? null : cost + f.total;
      if (f.missed) broken = true;
    }
    if (!f.full) continue;
    if (start && !broken && f.odoKm > start.odoKm) {
      const km = f.odoKm - start.odoKm;
      out.push({ fromAt: start.at, toAt: f.at, fromKm: start.odoKm, toKm: f.odoKm, km, litres, lPer100: (litres / km) * 100, cost });
    }
    start = f;
    litres = 0;
    cost = 0;
    broken = false;
  }
  return out;
}

export interface FuelSummary {
  /** Over every measured stretch, weighted by distance. */
  avgLPer100: number | null;
  last: Segment | null;
  best: Segment | null;
  worst: Segment | null;
  measuredKm: number;
  spentTotal: number;
  spentThisMonth: number;
  litresTotal: number;
  /** Money per km over the measured stretches whose fills all have a price. */
  costPerKm: number | null;
  lastPrice: number | null;
}

export function summarise(fills: readonly FillUp[], now = new Date()): FuelSummary {
  const segs = segments(fills);
  const km = segs.reduce((a, s) => a + s.km, 0);
  const litres = segs.reduce((a, s) => a + s.litres, 0);
  const priced = segs.filter((s) => s.cost != null);
  const pricedKm = priced.reduce((a, s) => a + s.km, 0);
  const sameMonth = (at: number) => { const d = new Date(at); return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth(); };
  const byDate = [...fills].sort((a, b) => b.at - a.at);
  const lastPriced = byDate.find((f) => f.total != null);
  const rank = [...segs].sort((a, b) => a.lPer100 - b.lPer100);
  return {
    avgLPer100: km > 0 ? (litres / km) * 100 : null,
    last: segs.length ? segs[segs.length - 1] : null,
    best: rank[0] ?? null,
    worst: rank.length > 1 ? rank[rank.length - 1] : null,
    measuredKm: km,
    spentTotal: fills.reduce((a, f) => a + (f.total ?? 0), 0),
    spentThisMonth: fills.filter((f) => sameMonth(f.at)).reduce((a, f) => a + (f.total ?? 0), 0),
    litresTotal: fills.reduce((a, f) => a + f.litres, 0),
    costPerKm: pricedKm > 0 ? priced.reduce((a, s) => a + (s.cost ?? 0), 0) / pricedKm : null,
    lastPrice: lastPriced ? pricePerLitre(lastPriced) : null,
  };
}

/**
 * A new or changed fill-up must fit between the others: an earlier date cannot have a higher
 * odometer reading than a later one. Returns what is wrong, or null.
 */
export function checkOrder(fill: Pick<FillUp, 'id' | 'at' | 'odoKm'>, others: readonly FillUp[]): string | null {
  for (const o of others) {
    if (o.id === fill.id) continue;
    if (o.at < fill.at && o.odoKm > fill.odoKm) return 'An earlier fill-up has a higher odometer reading. Check the date and the reading.';
    if (o.at > fill.at && o.odoKm < fill.odoKm) return 'A later fill-up has a lower odometer reading. Check the date and the reading.';
  }
  return null;
}

/** Reads litres typed by a person: "42.5" or "42,5". Null for anything else or out of range. */
export function parseLitres(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^\d{1,3}(\.\d{1,3})?$/.test(t)) return null;
  const v = Number(t);
  return v > 0 && v <= MAX_LITRES ? v : null;
}

/** A recorded trip, as far as the comparison needs it. */
export interface TripFuel { startedAt: number; distanceKm: number; litres: number | null }

export interface EstimateCheck {
  /** Consumption the recorded trips worked out, over the measured stretches. */
  estimatedLPer100: number;
  /** Consumption the pump says over the same stretches. */
  realLPer100: number;
  /** How far the trips' estimate is off: +8 means it reads 8% high. */
  offPct: number;
  tripKm: number;
}

/** How much recorded driving inside measured stretches a comparison needs to mean anything. */
export const MIN_COMPARE_KM = 50;

/**
 * Compares the fuel the recorded trips estimated with what the pump says. Only trips inside a
 * measured stretch count, and only stretches with such trips, so both figures cover the same
 * driving as nearly as possible. Null with too little recorded driving.
 */
export function checkEstimate(fills: readonly FillUp[], trips: readonly TripFuel[]): EstimateCheck | null {
  let tripKm = 0, tripLitres = 0, realKm = 0, realLitres = 0;
  for (const s of segments(fills)) {
    const inside = trips.filter((t) => t.litres != null && t.startedAt >= s.fromAt && t.startedAt < s.toAt);
    if (!inside.length) continue;
    tripKm += inside.reduce((a, t) => a + t.distanceKm, 0);
    tripLitres += inside.reduce((a, t) => a + (t.litres ?? 0), 0);
    realKm += s.km;
    realLitres += s.litres;
  }
  if (tripKm < MIN_COMPARE_KM || realKm <= 0) return null;
  const estimatedLPer100 = (tripLitres / tripKm) * 100;
  const realLPer100 = (realLitres / realKm) * 100;
  return { estimatedLPer100, realLPer100, offPct: Math.round((estimatedLPer100 / realLPer100 - 1) * 100), tripKm };
}

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

/**
 * The time to store for a fill-up from the day typed (local noon, as parseDate gives it).
 * Changing one keeps its time if the day did not change; a new one today gets the time now,
 * so two fill-ups on one day stay in order; any other day keeps noon.
 */
export function fillTime(typedDay: number, existingAt: number | null, now: number): number {
  if (existingAt != null && sameDay(existingAt, typedDay)) return existingAt;
  if (existingAt == null && sameDay(typedDay, now)) return now;
  return typedDay;
}
