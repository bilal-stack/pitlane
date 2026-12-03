import { router } from 'expo-router';
import { View } from 'react-native';
import { DEMO_ADAPTER, useConnection } from '../state/connection';
import { Button, Gauge, Icon, Row, Screen, T } from '../ui/components';
import { C, F } from '../ui/theme';

export default function Welcome() {
  const { connect } = useConnection();
  const demo = () => { router.push('/setup/connecting'); connect(DEMO_ADAPTER); };
  return (
    <Screen>
      <View style={{ alignItems: 'center', marginTop: 40 }}>
        <View>
          <Gauge size={240} pct={0.62} stroke={14} ticks={12} needle red={0.82} />
          <View style={{ position: 'absolute', top: 168, left: 0, right: 0, alignItems: 'center' }}>
            <T v="value" style={{ fontSize: 34 }}>3,450</T>
            <T v="label">RPM</T>
          </View>
        </View>
        <T style={{ fontFamily: F.extrabold, fontSize: 34, letterSpacing: 4, marginTop: 28 }}>PITLANE</T>
        <T v="heading" style={{ color: C.accent, marginTop: 8 }}>Know your car. Free.</T>
        <T v="body" style={{ color: C.muted, textAlign: 'center', marginTop: 12, maxWidth: 300 }}>
          Read and clear fault codes, watch live engine data and check if your car is ready for inspection, with any ELM327 Bluetooth adapter.
        </T>
        <Row style={{ marginTop: 28, gap: 40 }}>
          {([['alert', 'Fault codes'], ['gauge', 'Live data'], ['shield', 'Emissions']] as const).map(([ic, l]) => (
            <View key={l} style={{ alignItems: 'center', gap: 8 }}>
              <Icon name={ic} color={C.accent} />
              <T v="small" style={{ color: C.text, fontFamily: F.medium }}>{l}</T>
            </View>
          ))}
        </Row>
      </View>
      <View style={{ marginTop: 40, gap: 12 }}>
        <Button label="Get started" onPress={() => router.push('/setup/plug')} />
        <Button label="Try the demo car" kind="ghost" onPress={demo} />
      </View>
    </Screen>
  );
}
