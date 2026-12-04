import AsyncStorage from '@react-native-async-storage/async-storage';
import type { FuelType, Sample, TripStats } from './tripMath';

export interface Trip {
  id: string;
  /** The garage car it was driven in; absent on trips from before the garage. */
  vehicleId?: string;
  vin: string | null;
  startedAt: number;
  endedAt: number;
  stats: TripStats;
  /** Speed over the trip, at most 240 points, for the chart. */
  speedSeries: number[];
  /** Raw samples, kept for the CSV export (about 1 per second). */
  samples: Sample[];
  fuel: FuelType;
  pricePerLitre: number | null;
  currency: string;
}

export interface TripPrefs {
  fuel: FuelType;
  pricePerLitre: number | null;
  currency: string;
  /** Start a trip when the car moves off and stop it when the engine goes off. */
  autoTrips: boolean;
}

const TRIPS = 'trips:v1';
const PREFS = 'trip-prefs:v1';
/** Oldest trips drop off past this, so storage cannot grow without end. */
export const MAX_TRIPS = 300;

export const DEFAULT_PREFS: TripPrefs = { fuel: 'petrol', pricePerLitre: null, currency: 'EUR', autoTrips: false };

async function read<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/** Newest first. */
export const loadTrips = () => read<Trip[]>(TRIPS, []);

export async function saveTrip(trip: Trip): Promise<Trip[]> {
  const all = [trip, ...(await loadTrips()).filter((t) => t.id !== trip.id)].slice(0, MAX_TRIPS);
  await AsyncStorage.setItem(TRIPS, JSON.stringify(all));
  return all;
}

export async function deleteTrip(id: string): Promise<Trip[]> {
  const all = (await loadTrips()).filter((t) => t.id !== id);
  await AsyncStorage.setItem(TRIPS, JSON.stringify(all));
  return all;
}

export const loadPrefs = async () => ({ ...DEFAULT_PREFS, ...(await read<Partial<TripPrefs>>(PREFS, {})) });
export const savePrefs = (p: TripPrefs) => AsyncStorage.setItem(PREFS, JSON.stringify(p)).catch(() => undefined);

/** Totals for the trips that started in the same calendar month as `now`. */
export function monthTotals(trips: Trip[], now = new Date()) {
  const inMonth = trips.filter((t) => {
    const d = new Date(t.startedAt);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  });
  const km = inMonth.reduce((a, t) => a + t.stats.distanceKm, 0);
  const s = inMonth.reduce((a, t) => a + t.stats.durationS, 0);
  const withFuel = inMonth.filter((t) => t.stats.litres != null);
  const litres = withFuel.reduce((a, t) => a + (t.stats.litres ?? 0), 0);
  const fuelKm = withFuel.reduce((a, t) => a + t.stats.distanceKm, 0);
  const costed = inMonth.filter((t) => t.stats.cost != null);
  return {
    trips: inMonth,
    count: inMonth.length,
    km,
    durationS: s,
    economy: fuelKm >= 1 ? (litres / fuelKm) * 100 : null,
    cost: costed.length ? costed.reduce((a, t) => a + (t.stats.cost ?? 0), 0) : null,
  };
}
