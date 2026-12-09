// The one-time "remove ads" purchase. Pure: decides from what Google Play reports, so it is tested
// without a phone. purchases.ts talks to Play.

/** The product id to create in Play Console (Monetise → Products → In-app products). */
export const REMOVE_ADS_SKU = 'remove_ads';

/** The parts of a Play purchase this needs. */
export interface StorePurchase {
  productId: string;
  ids?: string[] | null;
  purchaseState: 'pending' | 'purchased' | 'unknown';
  isAcknowledgedAndroid?: boolean | null;
}

const isRemoveAds = (p: StorePurchase) => p.productId === REMOVE_ADS_SKU || !!p.ids?.includes(REMOVE_ADS_SKU);

export type Ownership = 'owned' | 'pending' | 'none';

/** From the purchases Play holds for this account. */
export function ownership(purchases: readonly StorePurchase[]): Ownership {
  const mine = purchases.filter(isRemoveAds);
  if (mine.some((p) => p.purchaseState === 'purchased')) return 'owned';
  if (mine.some((p) => p.purchaseState === 'pending')) return 'pending';
  return 'none';
}

/**
 * A completed purchase Play still waits to hear about. It must be acknowledged within three days,
 * or Play refunds it and takes it back.
 */
export const needsAcknowledging = (p: StorePurchase) => isRemoveAds(p) && p.purchaseState === 'purchased' && p.isAcknowledgedAndroid === false;

/**
 * What the app believes after asking Play. A successful answer is the truth either way (a refund
 * takes the purchase away); a failed one (offline) keeps what was known, so ads never come back
 * just because there was no signal.
 */
export function reconcile(cached: boolean, answer: { ok: true; purchases: readonly StorePurchase[] } | { ok: false }): boolean {
  return answer.ok ? ownership(answer.purchases) === 'owned' : cached;
}
