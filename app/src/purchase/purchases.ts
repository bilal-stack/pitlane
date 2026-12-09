// The "remove ads" purchase through Google Play Billing (expo-iap). The web build uses
// purchases.web.ts, which offers nothing. What Play says is kept on the phone too, so a
// purchase counts at once on the next launch, and with no signal.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import {
  fetchProducts, finishTransaction, getAvailablePurchases, initConnection, isUserCancelledError,
  purchaseErrorListener, purchaseUpdatedListener, requestPurchase, type Purchase,
} from 'expo-iap';
import { needsAcknowledging, ownership, reconcile, REMOVE_ADS_SKU } from './entitlement';

const KEY = 'purchases:v1';

export interface PurchaseState {
  /** Loaded from the phone; until then nothing should decide on adsRemoved. */
  loaded: boolean;
  adsRemoved: boolean;
  /** Paid by a slow method (cash at a shop, some banks): ads go once Play confirms it. */
  pending: boolean;
  /** "€2.99" from Play, or null while unknown or when Play does not offer it here. */
  price: string | null;
  busy: boolean;
  message: string | null;
}

let state: PurchaseState = { loaded: false, adsRemoved: false, pending: false, price: null, busy: false, message: null };
const listeners = new Set<() => void>();
const set = (next: Partial<PurchaseState>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
  if ('adsRemoved' in next) AsyncStorage.setItem(KEY, JSON.stringify({ adsRemoved: state.adsRemoved })).catch(() => undefined);
};
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

export const usePurchases = () => useSyncExternalStore(subscribe, () => state, () => state);
export const PURCHASES_SUPPORTED = true;

/** Tells Play a finished purchase was received, so it is not refunded after three days. */
async function settle(p: Purchase) {
  if (needsAcknowledging(p)) await finishTransaction({ purchase: p, isConsumable: false }).catch(() => undefined);
}

/** Asks Play what this account owns and brings the phone in line. */
async function check(): Promise<boolean> {
  try {
    const purchases = await getAvailablePurchases();
    for (const p of purchases) await settle(p);
    set({ adsRemoved: reconcile(state.adsRemoved, { ok: true, purchases }), pending: ownership(purchases) === 'pending' });
    return true;
  } catch {
    set({ adsRemoved: reconcile(state.adsRemoved, { ok: false }) });
    return false;
  }
}

let started: Promise<PurchaseState> | null = null;

/** Once per launch: the phone's copy first (fast, offline), then Play. Resolves after the copy. */
export function startPurchases(): Promise<PurchaseState> {
  started ??= (async () => {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      set({ adsRemoved: raw ? !!(JSON.parse(raw) as { adsRemoved?: boolean }).adsRemoved : false });
    } catch { /* first launch */ }
    state = { ...state, loaded: true };
    listeners.forEach((l) => l());
    (async () => {
      try {
        await initConnection();
        purchaseUpdatedListener(async (p) => {
          await settle(p);
          const own = ownership([p]);
          if (own === 'owned') set({ adsRemoved: true, pending: false, busy: false, message: 'Thank you. The ads are gone.' });
          else if (own === 'pending') set({ pending: true, busy: false, message: 'Payment pending. The ads go as soon as Google Play confirms it.' });
        });
        purchaseErrorListener((e) => {
          set({ busy: false, message: isUserCancelledError(e) ? null : 'The purchase did not go through. Nothing was charged.' });
        });
        const products = await fetchProducts({ skus: [REMOVE_ADS_SKU], type: 'in-app' }).catch(() => null);
        const product = Array.isArray(products) ? products.find((x) => x.id === REMOVE_ADS_SKU) : undefined;
        set({ price: product?.displayPrice ?? null });
        await check();
      } catch {
        // Play is missing or unreachable: keep the phone's copy, offer nothing to buy.
      }
    })();
    return state;
  })();
  return started;
}

/** Opens Google Play's purchase sheet. The result arrives through the listener above. */
export async function buyRemoveAds(): Promise<void> {
  if (state.busy || state.adsRemoved) return;
  set({ busy: true, message: null });
  try {
    await requestPurchase({ request: { google: { skus: [REMOVE_ADS_SKU] } }, type: 'in-app' });
  } catch {
    set({ busy: false, message: 'Google Play could not open the purchase. Try again later.' });
  }
}

/** For a new phone or after reinstalling: asks Play again. */
export async function restorePurchase(): Promise<void> {
  set({ busy: true, message: null });
  const ok = await check();
  set({ busy: false, message: !ok ? 'Could not reach Google Play. Check the connection and try again.' : state.adsRemoved ? 'Purchase restored. The ads are gone.' : 'No purchase found on this Google account.' });
}
