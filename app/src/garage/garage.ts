export interface Vehicle {
  id: string;
  name: string;
  /** Read from the car on connection; null for a car added by hand. */
  vin: string | null;
  createdAt: number;
}

/** A trip belongs to a car by its id; trips from before the garage, by VIN. */
export function tripBelongs(trip: { vehicleId?: string; vin: string | null }, v: Vehicle, onlyCar: boolean): boolean {
  if (trip.vehicleId) return trip.vehicleId === v.id;
  if (trip.vin) return trip.vin === v.vin;
  // An old trip with neither: it can only be shown honestly when there is one car.
  return onlyCar;
}

/**
 * The car a connection belongs to: the one with this VIN, or a new one. A car added by
 * hand (no VIN yet) that is the current car takes the VIN on its first connection, so
 * adding the car before plugging in does not leave a duplicate behind.
 */
export function vehicleForVin(list: Vehicle[], currentId: string | null, vin: string, name: string, now: number, newId: string):
  { list: Vehicle[]; id: string } {
  const known = list.find((v) => v.vin === vin);
  if (known) return { list, id: known.id };
  const current = list.find((v) => v.id === currentId);
  if (current && !current.vin) return { list: list.map((v) => (v.id === current.id ? { ...v, vin } : v)), id: current.id };
  const v: Vehicle = { id: newId, name, vin, createdAt: now };
  return { list: [...list, v], id: v.id };
}
