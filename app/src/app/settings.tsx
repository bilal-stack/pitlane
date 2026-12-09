import Constants from 'expo-constants';
import { router } from 'expo-router';
import { View } from 'react-native';
import { PIDS } from '../obd/pids';
import type { Units } from '../obd/units';
import { useConnection } from '../state/connection';
import { useGarage } from '../state/garage';
import { useSettings } from '../state/settings';
import { AdBanner } from '../ads/AdBanner';
import { showPrivacyChoices, useAds } from '../ads/ads';
import { buyRemoveAds, PURCHASES_SUPPORTED, restorePurchase, usePurchases } from '../purchase/purchases';
import { ListRow, Screen, Segmented, T } from '../ui/components';

function UnitRow<K extends keyof Units>({ label, k, options, names }: { label: string; k: K; options: Units[K][]; names: string[] }) {
  const { units, update } = useSettings();
  return (
    <View style={{ gap: 6 }}>
      <T v="small">{label}</T>
      <Segmented items={names} value={Math.max(0, options.indexOf(units[k]))} onChange={(i) => update({ units: { ...units, [k]: options[i] } })} />
    </View>
  );
}

export default function Settings() {
  const { adapter, info, status, disconnect } = useConnection();
  const { current, vehicles } = useGarage();
  const { keepAwake, dashboardTiles, update } = useSettings();
  const { privacyChoices } = useAds();
  const purchase = usePurchases();
  return (
    <Screen title="Settings" back footer={<AdBanner />}>
      <T v="label">Car</T>
      <ListRow icon="car" title="Garage" sub={current ? `${current.name} · ${vehicles.length} car${vehicles.length === 1 ? '' : 's'}` : 'Add your cars'} onPress={() => router.push('/garage')} last />

      <T v="label" style={{ marginTop: 8 }}>Units</T>
      <UnitRow label="Distance and speed" k="distance" options={['km', 'mi']} names={['km', 'miles']} />
      <UnitRow label="Temperature" k="temperature" options={['C', 'F']} names={['°C', '°F']} />
      <UnitRow label="Pressure" k="pressure" options={['kPa', 'bar', 'psi']} names={['kPa', 'bar', 'psi']} />
      <UnitRow label="Fuel economy" k="economy" options={['L/100km', 'mpg']} names={['L/100 km', 'mpg (UK)']} />

      <T v="label" style={{ marginTop: 8 }}>Display</T>
      <View style={{ gap: 6 }}>
        <T v="small">Keep the screen on while connected</T>
        <Segmented items={['Off', 'On']} value={keepAwake ? 1 : 0} onChange={(i) => update({ keepAwake: i === 1 })} />
        <T v="small">The dashboard, graph, HUD and performance screens always keep it on.</T>
      </View>
      <ListRow icon="grid" title="Dashboard gauges" sub={dashboardTiles.map((p) => PIDS.get(p)?.short ?? '').join(', ')} onPress={() => router.push('/dashboard-tiles')} last />

      <T v="label" style={{ marginTop: 8 }}>Adapter</T>
      <ListRow
        icon="bt"
        title={adapter?.name ?? 'No adapter'}
        sub={status === 'connected' ? `${info?.version ?? ''} · ${adapter?.kind === 'ble' ? 'BLE' : adapter?.kind === 'demo' ? 'Demo' : 'Bluetooth Classic'}` : 'Not connected'}
        onPress={() => router.push('/setup/adapter')}
        last={status !== 'connected'}
      />
      {status === 'connected' && <ListRow icon="info" title="Check this adapter" sub="Is it genuine, and what it supports" onPress={() => router.push('/adapter-check')} />}
      {status === 'connected' && <ListRow icon="btOff" title="Disconnect" onPress={disconnect} last />}
      <T v="label" style={{ marginTop: 8 }}>Your data</T>
      <ListRow icon="download" title="Backup" sub="Save everything to a file, or restore it" onPress={() => router.push('/backup')} last={!privacyChoices} />
      {privacyChoices && <ListRow icon="info" title="Ad privacy choices" sub="Change what you agreed to for ads" onPress={showPrivacyChoices} last />}
      {PURCHASES_SUPPORTED && (
        <>
          <T v="label" style={{ marginTop: 8 }}>Ads</T>
          {purchase.adsRemoved ? (
            <ListRow icon="star" title="Ads removed" sub="Thank you for supporting Pitlane" last />
          ) : (
            <>
              <ListRow
                icon="star"
                title="Remove ads"
                sub={purchase.pending ? 'Payment pending with Google Play' : purchase.price ? 'One payment, for good, on every phone with your Google account' : 'Not available right now'}
                right={purchase.price ?? undefined}
                onPress={purchase.price && !purchase.busy && !purchase.pending ? buyRemoveAds : undefined}
              />
              <ListRow icon="refresh" title="Restore purchase" sub="Bought it before, on this or another phone" onPress={purchase.busy ? undefined : restorePurchase} last />
            </>
          )}
          {purchase.message && <T v="small">{purchase.message}</T>}
        </>
      )}
      <T v="label" style={{ marginTop: 8 }}>About</T>
      <ListRow icon="info" title="Version" right={Constants.expoConfig?.version ?? '1.0.0'} last />
    </Screen>
  );
}
