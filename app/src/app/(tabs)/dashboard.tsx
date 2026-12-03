import { router } from 'expo-router';
import { useScreenOn } from '../../ui/useScreenOn';
import { View } from 'react-native';
import { formatValue, PIDS } from '../../obd/pids';
import { display, speedUnit, toSpeed } from '../../obd/units';
import { useSettings } from '../../state/settings';
import { useConnection } from '../../state/connection';
import { useLiveData } from '../../state/useLiveData';
import { Button, Card, Chip, Gauge, IconButton, Row, Screen, T } from '../../ui/components';
import { C, F } from '../../ui/theme';

const MAIN = [0x0c, 0x0d, 0x04];
const RPM_MAX = 7000;

// No ads on this screen: it is looked at while driving.
export default function Dashboard() {
  useScreenOn();
  const { status, info } = useConnection();
  const { units, dashboardTiles: TILES } = useSettings();
  const pids = [...MAIN, ...TILES].filter((p) => !info || info.supported.includes(p));
  const { values, rate } = useLiveData(status === 'connected' ? pids : []);
  const rpm = values[0x0c] ?? 0;

  if (status !== 'connected') {
    return (
      <Screen title="Dashboard">
        <Card>
          <T v="heading">Not connected</T>
          <T v="small" style={{ marginVertical: 8 }}>Connect to your car to see live gauges.</T>
          <Button label="Connect" onPress={() => router.push('/setup/adapter')} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen title="Dashboard" actions={<><IconButton name="flip" label="HUD mode" onPress={() => router.push('/hud')} /><IconButton name="chart" label="Graph" onPress={() => router.push('/graph')} /><IconButton name="activity" label="All sensors" onPress={() => router.push('/live')} /></>}>
      <Row gap={8}>
        <Chip dot tone="ok" label={`Live · ${rate.toFixed(1)} updates/s`} />
      </Row>
      <Card style={{ alignItems: 'center' }}>
        <View>
          <Gauge size={230} pct={rpm / RPM_MAX} stroke={12} ticks={14} needle red={6000 / RPM_MAX} />
          <View style={{ position: 'absolute', top: 120, left: 0, right: 0, alignItems: 'center' }}>
            <T v="value" style={{ fontSize: 34 }}>{formatValue(PIDS.get(0x0c)!, values[0x0c])}</T>
            <T v="label">RPM</T>
          </View>
        </View>
      </Card>
      <Card>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View>
            <T v="small">Speed</T>
            <Row gap={6} style={{ alignItems: 'baseline' }}>
              <T v="valueL">{values[0x0d] == null ? '—' : Math.round(toSpeed(values[0x0d]!, units))}</T>
              <T v="small" style={{ fontFamily: F.mono }}>{speedUnit(units)}</T>
            </Row>
          </View>
          <T v="small">Load {formatValue(PIDS.get(0x04)!, values[0x04])} %</T>
        </Row>
      </Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {TILES.filter((p) => pids.includes(p)).map((pid) => {
          const def = PIDS.get(pid)!;
          const v = values[pid];
          const pct = v == null ? 0 : (v - def.min) / (def.max - def.min);
          // Fuel trims past ±10 % mean the engine is correcting for something.
          const warn = pid >= 0x06 && pid <= 0x09 && v != null && Math.abs(v) > 10;
          const shown = display(def, v, units);
          return (
            <Card key={pid} style={{ width: '48.5%', paddingVertical: 12 }}>
              <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <T v="small">{def.short}</T>
                <Gauge size={44} pct={pct} stroke={5} color={warn ? C.danger : pid === 0x42 ? C.ok : C.accent} />
              </Row>
              <T v="value" style={{ color: warn ? C.danger : C.text }}>{shown.text}</T>
              <T v="small" style={{ fontFamily: F.mono }}>{shown.unit}</T>
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}
