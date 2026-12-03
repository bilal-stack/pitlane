import { mergeScan, pastCodes } from '../history';

const scan = (stored: string[] = [], pending: string[] = [], permanent: string[] = []) => ({ stored, pending, permanent });

describe('code history', () => {
  it('records new codes once, at their worst list', () => {
    const h = mergeScan([], scan(['P0420'], ['P0420', 'P0300'], ['P0420']), 100);
    expect(h).toEqual([
      { code: 'P0420', firstSeen: 100, lastSeen: 100, kind: 'permanent', active: true, goneAt: null, times: 1 },
      { code: 'P0300', firstSeen: 100, lastSeen: 100, kind: 'pending', active: true, goneAt: null, times: 1 },
    ]);
  });

  it('keeps an active code active, and moves a pending code up when it becomes stored', () => {
    let h = mergeScan([], scan([], ['P0300']), 100);
    h = mergeScan(h, scan(['P0300']), 200);
    expect(h).toHaveLength(1);
    expect(h[0]).toMatchObject({ firstSeen: 100, lastSeen: 200, kind: 'stored', active: true, times: 1 });
  });

  it('closes a code the next scan no longer finds, and counts it again when it returns', () => {
    let h = mergeScan([], scan(['P0171']), 100);
    h = mergeScan(h, scan(), 200);
    expect(h[0]).toMatchObject({ active: false, goneAt: 200, times: 1 });
    h = mergeScan(h, scan(), 300);
    expect(h[0].goneAt).toBe(200);
    h = mergeScan(h, scan(['P0171']), 400);
    expect(h[0]).toMatchObject({ active: true, goneAt: null, firstSeen: 100, lastSeen: 400, times: 2 });
  });

  it('lists past codes, most recently gone first', () => {
    let h = mergeScan([], scan(['A', 'B', 'C']), 1);
    h = mergeScan(h, scan(['B', 'C']), 2);
    h = mergeScan(h, scan(['C']), 3);
    expect(pastCodes(h).map((x) => x.code)).toEqual(['B', 'A']);
  });
});
