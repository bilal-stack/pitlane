import { serviceNote, wantsService, type ServiceInput } from '../background';

const base: ServiceInput = { enabled: true, supported: true, connected: true, recording: null, autoTrips: false };
const dist = (km: number) => `${km.toFixed(1)} km`;

describe('the trip service', () => {
  it('runs while recording, or while automatic trips wait', () => {
    expect(wantsService(base)).toBe(false);
    expect(wantsService({ ...base, autoTrips: true })).toBe(true);
    expect(wantsService({ ...base, recording: { durationS: 0, distanceKm: 0 } })).toBe(true);
  });

  it('never without the setting, the phone support or a connection', () => {
    const on = { ...base, autoTrips: true };
    expect(wantsService({ ...on, enabled: false })).toBe(false);
    expect(wantsService({ ...on, supported: false })).toBe(false);
    expect(wantsService({ ...on, connected: false })).toBe(false);
  });

  it('says what it is doing', () => {
    expect(serviceNote({ ...base, autoTrips: true }, dist).title).toBe('Waiting for you to drive off');
    expect(serviceNote({ ...base, recording: { durationS: 754, distanceKm: 12.34 } }, dist)).toEqual({ title: 'Recording a trip', text: '12.3 km · 12 min' });
  });
});
