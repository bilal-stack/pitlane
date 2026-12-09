// No purchases in the web build (and no ads to remove).
import type { PurchaseState } from './purchases';

const state: PurchaseState = { loaded: true, adsRemoved: false, pending: false, price: null, busy: false, message: null };
export const usePurchases = () => state;
export const PURCHASES_SUPPORTED = false;
export const startPurchases = async () => state;
export const buyRemoveAds = async () => undefined;
export const restorePurchase = async () => undefined;
