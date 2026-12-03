import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';
import { DEMO_ADAPTER, useConnection } from '../../state/connection';
import {
  bluetoothSupported, discoverClassic, ensureBluetoothOn, ensurePermissions, pairedDevices, scanBle,
} from '../../transport/bluetooth';
import type { AdapterDevice } from '../../transport/types';
import { Button, Card, Icon, IconButton, Notice, Row, Screen, T } from '../../ui/components';
import { C, F } from '../../ui/theme';

export default function ChooseAdapter() {
  const { connect } = useConnection();
  const [devices, setDevices] = useState<AdapterDevice[]>([]);
  // Until the user picks one, the first adapter that looks like an OBD one is selected.
  const [picked, setSelected] = useState<AdapterDevice | null>(null);
  const [searching, setSearching] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const search = useCallback(async () => {
    if (!bluetoothSupported) return;
    setProblem(null);
    setSearching(true);
    try {
      const allowed = await ensurePermissions();
      const oldAndroid = Platform.OS === 'android' && Number(Platform.Version) < 31;
      // On Android 12+ nothing works without "Nearby devices". On older phones the
      // location refusal only stops scanning: paired adapters still connect.
      if (!allowed && !oldAndroid) { setProblem('Allow "Nearby devices" so the app can find your adapter.'); return; }
      if (!(await ensureBluetoothOn())) { setProblem('Turn on Bluetooth to find your adapter.'); return; }
      const merge = (list: AdapterDevice[]) => setDevices((prev) => {
        const map = new Map(prev.map((d) => [d.id, d]));
        list.forEach((d) => map.set(d.id, d));
        return [...map.values()];
      });
      merge(await pairedDevices());
      if (!allowed) { setProblem('Android only lets apps search for Bluetooth devices with location allowed. Your paired adapters are listed; pair a new one in Bluetooth settings, or allow location to search.'); return; }
      // Classic discovery and a BLE scan, one after the other: both use the radio.
      merge(await discoverClassic().catch(() => []));
      merge(await scanBle(5).catch(() => []));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => { search(); }, [search]);

  const selected = picked ?? devices.find((d) => d.likelyObd) ?? null;
  const likely = devices.filter((d) => d.likelyObd);
  const other = devices.filter((d) => !d.likelyObd);
  const go = (a: AdapterDevice) => { router.push('/setup/connecting'); connect(a); };

  const item = (d: AdapterDevice) => {
    const on = selected?.id === d.id;
    return (
      <Card key={d.id} tone={on ? 'selected' : undefined} onPress={() => setSelected(d)} style={{ paddingVertical: 12 }}>
        <Row>
          <Icon name="bt" color={on ? C.accent : C.text} />
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: F.bold }}>{d.name}</T>
            <T v="small" style={{ fontFamily: F.mono, fontSize: 12 }}>{d.kind === 'ble' ? 'BLE' : 'Classic'} · {d.id}</T>
          </View>
          <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? C.accent : C.muted, alignItems: 'center', justifyContent: 'center' }}>
            {on && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.accent }} />}
          </View>
        </Row>
      </Card>
    );
  };

  return (
    <Screen title="Set up" back actions={bluetoothSupported ? <IconButton name="refresh" label="Search again" onPress={search} color={C.accent} /> : null}>
      <T v="label" style={{ color: C.accent }}>Step 2 of 2</T>
      <T v="title">Choose your adapter</T>
      {!bluetoothSupported && <Notice text="Bluetooth only works in the Android app. In this preview you can try the demo car." />}
      {problem && <Notice tone="danger" text={problem} />}
      {searching && <Row><ActivityIndicator color={C.accent} /><T v="small">Searching for Bluetooth devices…</T></Row>}
      {likely.length > 0 && <T v="label">Likely adapters</T>}
      {likely.map(item)}
      {other.length > 0 && <T v="label">Other devices</T>}
      {other.map(item)}
      <Pressable accessibilityRole="button" onPress={() => go(DEMO_ADAPTER)} style={{ paddingVertical: 8 }}>
        <T style={{ color: C.accent, fontFamily: F.semibold }}>No adapter yet? Try the demo car</T>
      </Pressable>
      {bluetoothSupported && (
        <Notice text="Can't see it? Most adapters show up as OBDII, V-LINK or VEEPEAK. If it asks for a code, pair it in Android settings with 1234 or 0000." />
      )}
      <Button label="Connect" disabled={!selected} onPress={() => selected && go(selected)} />
    </Screen>
  );
}
