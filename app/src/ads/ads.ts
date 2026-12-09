// AdMob on Android: the consent dialog first (Google's UMP, which shows only where the law asks,
// such as the EU and UK), then the SDK, and only if consent allows ads at all. The web build uses
// ads.web.ts, which does nothing.
import { useSyncExternalStore } from 'react';
import mobileAds, { AdsConsent, AdsConsentPrivacyOptionsRequirementStatus } from 'react-native-google-mobile-ads';

interface AdsState { ready: boolean; privacyChoices: boolean }
let state: AdsState = { ready: false, privacyChoices: false };
const listeners = new Set<() => void>();
const set = (next: Partial<AdsState>) => { state = { ...state, ...next }; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** Whether banners may load, and whether Settings should offer the privacy choices again. */
export const useAds = () => useSyncExternalStore(subscribe, () => state, () => state);

let started: Promise<void> | null = null;

/** Asks for consent where needed, then starts the SDK. Once per launch; never throws. */
export function startAds(): Promise<void> {
  started ??= (async () => {
    try {
      const info = await AdsConsent.gatherConsent();
      set({ privacyChoices: info.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED });
      if (!info.canRequestAds) return;
      await mobileAds().initialize();
      set({ ready: true });
    } catch {
      // No network, or the form failed: no ads this time. The app works the same without them.
    }
  })();
  return started;
}

/** Shows Google's form to change the ad consent given earlier. */
export async function showPrivacyChoices(): Promise<void> {
  try {
    const info = await AdsConsent.showPrivacyOptionsForm();
    if (info.canRequestAds && !state.ready) {
      await mobileAds().initialize();
      set({ ready: true });
    } else if (!info.canRequestAds) {
      set({ ready: false });
    }
  } catch { /* closed or unavailable */ }
}

export const ADS_SUPPORTED = true;
