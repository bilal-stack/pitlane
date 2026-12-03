import { tripBelongs, vehicleForVin, type Vehicle } from '../garage';

const car = (p: Partial<Vehicle>): Vehicle => ({ id: 'a', name: 'Golf', vin: null, createdAt: 0, ...p });

it('finds a known car by VIN', () => {
  const list = [car({ id: 'a', vin: 'V1' }), car({ id: 'b', vin: 'V2' })];
  expect(vehicleForVin(list, 'a', 'V2', 'x', 1, 'new')).toEqual({ list, id: 'b' });
});

it('gives the VIN to the current car added by hand', () => {
  const r = vehicleForVin([car({ id: 'a' })], 'a', 'V1', 'x', 1, 'new');
  expect(r.id).toBe('a');
  expect(r.list).toHaveLength(1);
  expect(r.list[0].vin).toBe('V1');
});

it('adds a new car for an unknown VIN when the current car has one', () => {
  const r = vehicleForVin([car({ id: 'a', vin: 'V1' })], 'a', 'V9', '2016 Volkswagen', 1, 'new');
  expect(r.id).toBe('new');
  expect(r.list.map((v) => v.name)).toEqual(['Golf', '2016 Volkswagen']);
});

it('matches trips by id, then VIN, then only when there is one car', () => {
  const v = car({ id: 'a', vin: 'V1' });
  expect(tripBelongs({ vehicleId: 'a', vin: 'V9' }, v, false)).toBe(true);
  expect(tripBelongs({ vehicleId: 'b', vin: 'V1' }, v, true)).toBe(false);
  expect(tripBelongs({ vin: 'V1' }, v, false)).toBe(true);
  expect(tripBelongs({ vin: null }, v, false)).toBe(false);
  expect(tripBelongs({ vin: null }, v, true)).toBe(true);
});
