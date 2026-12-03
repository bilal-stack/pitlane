import { router } from 'expo-router';
import { View } from 'react-native';
import { Button, Card, Icon, Row, Screen, T } from '../../ui/components';
import type { IconName } from '../../ui/icons';
import { C } from '../../ui/theme';

const STEPS: [IconName, string, string][] = [
  ['plug', 'Find the OBD2 port', 'Usually under the dashboard, left of the steering wheel.'],
  ['key', 'Turn the ignition on', 'Engine running, or the key at position II with the dash lights on.'],
  ['bt', 'Turn on Bluetooth', 'Only used to talk to your adapter. Your location is never read or stored.'],
];

export default function Plug() {
  return (
    <Screen title="Set up" back>
      <T v="label" style={{ color: C.accent }}>Step 1 of 2</T>
      <T v="title">Plug in your adapter</T>
      {STEPS.map(([icon, title, body]) => (
        <Card key={title}>
          <Row style={{ alignItems: 'flex-start', gap: 14 }}>
            <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: C.accentDim, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={icon} color={C.accent} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <T v="heading" style={{ fontSize: 16 }}>{title}</T>
              <T v="small">{body}</T>
            </View>
          </Row>
        </Card>
      ))}
      <Button label="Continue" onPress={() => router.push('/setup/adapter')} style={{ marginTop: 12 }} />
    </Screen>
  );
}
