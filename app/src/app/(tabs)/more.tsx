import { router } from 'expo-router';
import { useConnection } from '../../state/connection';
import { ListRow, Screen, T } from '../../ui/components';
import { C } from '../../ui/theme';

export default function More() {
  const { status, disconnect } = useConnection();
  return (
    <Screen title="More">
      <T v="label">Tools</T>
      <ListRow icon="activity" title="Live data" sub="Every sensor your car reports" onPress={() => router.push('/live')} />
      <ListRow icon="chart" title="Graph" sub="Up to four sensors over time" onPress={() => router.push('/graph')} />
      <ListRow icon="cpu" title="Custom sensors" sub="Maker-specific readings, such as gearbox temperature" onPress={() => router.push('/custom')} />
      <ListRow icon="report" title="Data logger" sub="Record sensors to a spreadsheet" onPress={() => router.push('/logger')} />
      <ListRow icon="alert" title="Alerts" sub="Buzz when a sensor goes past a limit" onPress={() => router.push('/alerts')} />
      <ListRow icon="flip" title="HUD mode" sub="Speed on the windscreen at night" onPress={() => router.push('/hud')} />
      <ListRow icon="timer" title="Performance" sub="0-100, braking and ¼ mile times" onPress={() => router.push('/perf')} />
      <ListRow icon="battery" title="Battery test" sub="Battery, starting and charging" onPress={() => router.push('/battery')} />
      <ListRow icon="search" title="Used car check" sub="Before you buy: cleared codes and red flags" onPress={() => router.push('/used-car')} />
      <ListRow icon="report" title="Health report" sub="A score and a PDF to share" onPress={() => router.push('/report')} />
      <ListRow icon="fuel" title="Fuel log" sub="Fill-ups, real consumption and cost" onPress={() => router.push('/fuel')} />
      <ListRow icon="chart" title="Running costs" sub="Fuel, services and every other expense" onPress={() => router.push('/costs')} />
      <ListRow icon="wrench" title="Service" sub="Reminders and a log of work done" onPress={() => router.push('/service')} />
      <ListRow icon="shield" title="Emissions readiness" sub="Is the car ready for an inspection?" onPress={() => router.push('/readiness')} />
      <ListRow icon="check" title="On-board tests" sub="The car's own self-test results" onPress={() => router.push('/tests')} />
      <ListRow icon="info" title="Vehicle info" sub="VIN, protocol and adapter" onPress={() => router.push('/vehicle')} last />
      <T v="label" style={{ marginTop: 8 }}>App</T>
      <ListRow icon="car" iconColor={C.muted} title="Garage" sub="Your cars" onPress={() => router.push('/garage')} />
      <ListRow icon="sliders" iconColor={C.muted} title="Settings" onPress={() => router.push('/settings')} />
      {status === 'connected'
        ? <ListRow icon="btOff" iconColor={C.danger} title="Disconnect" onPress={disconnect} last />
        : <ListRow icon="bt" iconColor={C.muted} title="Connect an adapter" onPress={() => router.push('/setup/adapter')} last />}
    </Screen>
  );
}
