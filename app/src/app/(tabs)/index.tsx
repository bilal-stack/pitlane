import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { carName, readinessSummary } from '../../obd/dtc';
import { PIDS } from '../../obd/pids';
import { display, distanceUnit, toDistance } from '../../obd/units';
import { useGarage } from '../../state/garage';
import { useSettings } from '../../state/settings';
import { lastAdapter, useConnection } from '../../state/connection';
import type { AdapterDevice } from '../../transport/types';
import { useTrips } from '../../state/trips';
import { useLogger } from '../../state/logger';
import { useLiveData } from '../../state/useLiveData';
import { Button, Card, Chip, Icon, IconButton, Row, Screen, T } from '../../ui/components';
import type { IconName } from '../../ui/icons';
import { C, F } from '../../ui/theme';

const TILES = [0x0c, 0x05, 0x42, 0x07];

/** 12.2-12.9 V engine off, 13.2-15 V charging; anything else needs a look. */
const batteryOk = (v: number) => (v >= 12.2 && v < 13) || (v >= 13.2 && v <= 15);

export default function Home() {
  const { status, info, vin, lastScan, adapter, reconnecting, connect, scan } = useConnection();
  const live = useLiveData(status === 'connected' ? TILES : []);
  const { recording } = useTrips();
  const { recording: logging } = useLogger();
  const { units } = useSettings();
  const { current } = useGarage();
  const [scanning, setScanning] = useState(false);
  const [remembered, setRemembered] = useState<AdapterDevice | null>(null);
  useEffect(() => { lastAdapter().then(setRemembered); }, [status]);
  const reconnect = () => { if (!remembered) return; router.push('/setup/connecting'); connect(remembered); };
  const connected = status === 'connected';
  const codes = lastScan ? lastScan.codes.stored.length + lastScan.codes.pending.length + lastScan.codes.permanent.length : 0;
  const ready = lastScan?.readiness ? readinessSummary(lastScan.readiness) : null;

  const rescan = async () => { setScanning(true); await scan(); setScanning(false); };

  return (
    <Screen actions={null}>
      <Row style={{ marginTop: 16 }}>
        <View style={{ flex: 1 }}>
          <T v="label">My car</T>
          <T v="heading" style={{ fontSize: 22 }} numberOfLines={1}>{current?.name ?? carName(vin)}</T>
        </View>
        <IconButton name="sliders" label="Settings" onPress={() => router.push('/settings')} />
      </Row>
      {connected
        ? <Chip dot tone="ok" label={`Connected · ${adapter?.name ?? ''} · ${info?.protocol.replace('ISO 15765-4 ', '') ?? ''}`} />
        : status === 'lost' ? <Chip dot tone="danger" label={reconnecting ? `Connection lost · reconnecting (${reconnecting.attempt} of ${reconnecting.of})` : 'Connection lost'} />
        : <Chip dot label="Not connected" />}
      {recording && (
        <Pressable accessibilityRole="button" onPress={() => router.push('/(tabs)/trips')}>
          <Chip dot tone="danger" label={`Recording trip · ${toDistance(recording.stats.distanceKm, units).toFixed(1)} ${distanceUnit(units)}`} />
        </Pressable>
      )}

      {logging && (
        <Pressable accessibilityRole="button" onPress={() => router.push('/logger')}>
          <Chip dot tone="danger" label={`Recording log · ${logging.rowCount.toLocaleString('en-US')} rows`} />
        </Pressable>
      )}

      {!connected ? (
        <Card>
          <T v="heading">{status === 'lost' ? 'Connection lost' : 'Connect to your car'}</T>
          <T v="small" style={{ marginTop: 6, marginBottom: 14 }}>
            {reconnecting ? 'Trying to reconnect by itself. Check the ignition is on and the adapter is plugged in.' : 'Plug in your adapter and turn the ignition on.'}
          </T>
          {remembered ? (
            <>
              <Button label={`Reconnect to ${remembered.name}`} onPress={reconnect} />
              <Button label="Choose another adapter" kind="ghost" small onPress={() => router.push('/setup/adapter')} style={{ marginTop: 8 }} />
            </>
          ) : <Button label="Connect" onPress={() => router.push('/setup/adapter')} />}
        </Card>
      ) : (
        <Card>
          <Row style={{ gap: 16 }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, borderWidth: 3, borderColor: codes ? C.danger : C.ok, backgroundColor: codes ? C.dangerDim : C.okDim, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={codes ? 'alert' : 'check'} color={codes ? C.danger : C.ok} />
            </View>
            <View style={{ flex: 1 }}>
              <T v="heading">{!lastScan ? 'Scanning…' : codes ? `${codes} fault code${codes > 1 ? 's' : ''}` : 'No fault codes'}</T>
              <T v="small">{ready ? `Readiness: ${ready.ready} of ${ready.total} monitors ready` : 'Checking emissions readiness'}</T>
            </View>
          </Row>
          <Row style={{ marginTop: 16 }}>
            <Button label="Scan now" small busy={scanning} onPress={rescan} style={{ flex: 1 }} />
            <Button label={codes ? 'See codes' : 'Readiness'} kind="ghost" small onPress={() => router.push(codes ? '/(tabs)/codes' : '/readiness')} style={{ flex: 1 }} />
          </Row>
        </Card>
      )}

      {connected && (
        <>
          <Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
            <T v="label">Live</T>
            <Pressable accessibilityRole="button" onPress={() => router.push('/live')} hitSlop={8}>
              <T style={{ color: C.accent, fontFamily: F.semibold, fontSize: 13 }}>All sensors</T>
            </Pressable>
          </Row>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {TILES.map((pid) => {
              const def = PIDS.get(pid)!;
              const v = live.values[pid];
              const color = pid === 0x42 && v != null ? (batteryOk(v) ? C.ok : C.danger) : C.text;
              return (
                <Card key={pid} style={{ width: '48.5%', paddingVertical: 12 }} onPress={() => router.push('/live')}>
                  <T v="small">{def.short}</T>
                  <Row gap={6} style={{ alignItems: 'baseline' }}>
                    <T v="value" style={{ color }}>{display(def, v, units).text}</T>
                    <T v="small" style={{ fontFamily: F.mono }}>{display(def, v, units).unit}</T>
                  </Row>
                </Card>
              );
            })}
          </View>
        </>
      )}

      <T v="label" style={{ marginTop: 4 }}>Tools</T>
      <Row gap={8}>
        {([['shield', 'Readiness', '/readiness'], ['info', 'Vehicle', '/vehicle'], ['activity', 'Live data', '/live'], ['gauge', 'Dashboard', '/(tabs)/dashboard']] as [IconName, string, string][]).map(([ic, label, href]) => (
          <Card key={label} style={{ flex: 1, alignItems: 'center', paddingHorizontal: 4, gap: 8 }} onPress={() => router.push(href as never)}>
            <Icon name={ic} color={C.accent} />
            <T v="small" style={{ color: C.text, fontFamily: F.medium, fontSize: 12 }}>{label}</T>
          </Card>
        ))}
      </Row>
    </Screen>
  );
}
