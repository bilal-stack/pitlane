import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold } from '@expo-google-fonts/inter';
import { JetBrainsMono_500Medium, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ConnectionProvider, useConnection } from '../state/connection';
import { CodeHistoryProvider } from '../state/codeHistory';
import { GarageProvider } from '../state/garage';
import { ServiceProvider } from '../state/service';
import { SettingsProvider, useSettings } from '../state/settings';
import { TripProvider } from '../state/trips';
import { LoggerProvider } from '../state/logger';
import { AlertsProvider } from '../state/alerts';
import { CostsProvider } from '../state/costs';
import { ReadinessProvider } from '../state/readiness';
import { FuelProvider } from '../state/fuel';
import { DataRoot } from '../state/dataRoot';
import { AlertBanner } from '../ui/AlertBanner';
import { useScreenOn } from '../ui/useScreenOn';
import { ServiceReminders } from '../service/ServiceReminders';
import { WidgetSync } from '../widget/WidgetSync';
import { startAds } from '../ads/ads';
import { startPurchases } from '../purchase/purchases';
import { C } from '../ui/theme';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold,
    JetBrainsMono_500Medium, JetBrainsMono_700Bold,
  });
  useEffect(() => { if (loaded || error) SplashScreen.hideAsync().catch(() => undefined); }, [loaded, error]);
  // Whether ads were removed (the phone's copy, then Google Play); if not, the consent question
  // (where the law asks for one) and the ads SDK. Nothing on the web.
  useEffect(() => { startPurchases().then((p) => { if (!p.adsRemoved) startAds(); }); }, []);
  if (!loaded && !error) return null;

  return (
    <SafeAreaProvider>
      <DataRoot>
      <SettingsProvider>
      <ConnectionProvider>
        <GarageProvider>
        <CodeHistoryProvider>
        <TripProvider>
        <LoggerProvider>
        <AlertsProvider>
        <ServiceProvider>
        <FuelProvider>
        <CostsProvider>
        <ReadinessProvider>
          <ScreenOnWhileConnected />
          <ServiceReminders />
          <WidgetSync />
          <StatusBar style="light" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg }, animation: 'fade' }} />
          <AlertBanner />
        </ReadinessProvider>
        </CostsProvider>
        </FuelProvider>
        </ServiceProvider>
        </AlertsProvider>
        </LoggerProvider>
        </TripProvider>
        </CodeHistoryProvider>
        </GarageProvider>
      </ConnectionProvider>
      </SettingsProvider>
      </DataRoot>
    </SafeAreaProvider>
  );
}

/** The 'keep the screen on while connected' setting. */
function ScreenOnWhileConnected() {
  const { status } = useConnection();
  const { keepAwake } = useSettings();
  useScreenOn(keepAwake && status === 'connected');
  return null;
}
