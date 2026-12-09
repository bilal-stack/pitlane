import { needsAcknowledging, ownership, reconcile, REMOVE_ADS_SKU, type StorePurchase } from '../entitlement';

const p = (over: Partial<StorePurchase> = {}): StorePurchase => ({ productId: REMOVE_ADS_SKU, purchaseState: 'purchased', isAcknowledgedAndroid: true, ...over });

describe('remove ads', () => {
  it('is owned once purchased, waiting while pending, and nothing else counts', () => {
    expect(ownership([p()])).toBe('owned');
    expect(ownership([p({ purchaseState: 'pending' })])).toBe('pending');
    expect(ownership([p({ productId: 'something_else' })])).toBe('none');
    expect(ownership([p({ productId: 'bundle', ids: ['x', REMOVE_ADS_SKU] })])).toBe('owned');
    expect(ownership([])).toBe('none');
  });

  it('acknowledges only a finished purchase Play has not heard back about', () => {
    expect(needsAcknowledging(p({ isAcknowledgedAndroid: false }))).toBe(true);
    expect(needsAcknowledging(p())).toBe(false);
    expect(needsAcknowledging(p({ purchaseState: 'pending', isAcknowledgedAndroid: false }))).toBe(false);
  });

  it('trusts Play when it answers, and the last answer when it cannot', () => {
    expect(reconcile(false, { ok: true, purchases: [p()] })).toBe(true);
    // Refunded: Play no longer lists it.
    expect(reconcile(true, { ok: true, purchases: [] })).toBe(false);
    // Offline: keep what was known.
    expect(reconcile(true, { ok: false })).toBe(true);
    expect(reconcile(false, { ok: false })).toBe(false);
  });
});
