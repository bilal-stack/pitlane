// Where ads may appear and which ad unit they use. Pure, so it is tested without the ads SDK.

/** Google's published test banner for Android: safe to show and tap while developing. */
export const TEST_BANNER_ID = 'ca-app-pub-3940256099942544/9214589741';

/**
 * The banner's ad unit. Set EXPO_PUBLIC_ADMOB_BANNER_ID (an EAS environment variable) to the
 * real one from the AdMob account; until then, and in any build without it, Google's test ad.
 * A malformed value falls back to the test ad too: a typo must never mean real ads served to an
 * unknown unit, nor clicks on our own test ads counted as real.
 */
export function bannerUnitId(fromEnv: string | undefined): string {
  const v = fromEnv?.trim();
  return v && /^ca-app-pub-\d{16}\/\d{10}$/.test(v) ? v : TEST_BANNER_ID;
}

/**
 * Screens that show a banner: the ones used parked. Every other screen has none, above all the
 * ones watched while driving (dashboard, live data, graph, HUD, performance, trips), where an ad
 * would be a distraction and an accidental tap.
 */
export const AD_SCREENS = ['app/(tabs)/codes.tsx', 'app/garage.tsx', 'app/report.tsx', 'app/settings.tsx'] as const;
