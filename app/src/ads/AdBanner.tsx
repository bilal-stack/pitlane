import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { buyRemoveAds, usePurchases } from '../purchase/purchases';
import { T } from '../ui/components';
import { C } from '../ui/theme';
import { bannerUnitId } from './adConfig';
import { useAds } from './ads';

const UNIT = bannerUnitId(process.env.EXPO_PUBLIC_ADMOB_BANNER_ID);

/**
 * The banner under a parked screen (see AD_SCREENS). Nothing until consent and the SDK are ready,
 * and nothing if no ad loads: no empty grey box. A gap above keeps it clear of the screen's own
 * buttons. `aboveTabs`: on a tab screen the tab bar already clears the phone's gesture area.
 */
export function AdBanner({ aboveTabs = false }: { aboveTabs?: boolean }) {
  const { ready } = useAds();
  const { adsRemoved, price } = usePurchases();
  const insets = useSafeAreaInsets();
  const [failed, setFailed] = useState(false);
  if (!ready || failed || adsRemoved) return null;
  return (
    <View style={{ marginTop: 8, paddingTop: 4, paddingBottom: aboveTabs ? 0 : insets.bottom, alignItems: 'center', borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.bg }}>
      <BannerAd unitId={UNIT} size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER} onAdFailedToLoad={() => setFailed(true)} />
      {price != null && (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={buyRemoveAds} style={{ paddingVertical: 6 }}>
          <T v="small" style={{ color: C.muted }}>Remove ads · {price}</T>
        </Pressable>
      )}
    </View>
  );
}
