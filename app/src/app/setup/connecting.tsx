import { router } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import type { InitStep } from '../../obd/elm327';
import { useConnection } from '../../state/connection';
import { markOnboarded } from '../../state/prefs';
import { Button, Gauge, Icon, Row, Screen, T } from '../../ui/components';
import { C, F } from '../../ui/theme';

const ORDER: InitStep[] = ['reset', 'configure', 'search', 'sensors', 'done'];
const LABELS: [InitStep, string][] = [
  ['reset', 'Adapter answering'],
  ['configure', 'Adapter set up'],
  ['search', 'Finding the car’s protocol'],
  ['sensors', 'Reading supported sensors'],
];

export default function Connecting() {
  const { status, step, error, adapter, info, connect, disconnect } = useConnection();
  const at = step ? ORDER.indexOf(step) : -1;

  useEffect(() => {
    if (status === 'connected') {
      markOnboarded();
      router.replace('/(tabs)');
    }
  }, [status]);

  const failed = status === 'error';
  return (
    <Screen title="Connecting" back>
      <View style={{ alignItems: 'center', marginTop: 16 }}>
        <View>
          <Gauge size={180} pct={failed ? 0 : Math.max(0.08, (at + 1) / ORDER.length)} stroke={10} color={failed ? C.danger : C.accent} />
          <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={failed ? 'btOff' : 'bt'} size={36} color={failed ? C.danger : C.accent} />
          </View>
        </View>
        <T v="heading" style={{ fontSize: 22, marginTop: 20 }}>{failed ? 'Could not connect' : 'Talking to your car'}</T>
        <T v="small" style={{ textAlign: 'center', marginTop: 8, maxWidth: 290 }}>
          {failed ? error : 'Keep the ignition on. The first time can take up to 20 seconds.'}
        </T>
      </View>
      <View style={{ gap: 18, marginTop: 20 }}>
        <Step state={adapter ? 'done' : 'active'} label={`Connected to ${adapter?.name ?? 'adapter'}`} />
        {LABELS.map(([s, label]) => {
          const i = ORDER.indexOf(s);
          const state = at > i ? 'done' : at === i ? (failed ? 'failed' : 'active') : 'todo';
          const detail = s === 'configure' && at > i ? info?.version : s === 'search' && at > i ? info?.protocol : undefined;
          return <Step key={s} state={state} label={label} detail={detail} />;
        })}
      </View>
      <View style={{ gap: 12, marginTop: 24 }}>
        {failed ? (
          <>
            <Button label="Try again" onPress={() => adapter && connect(adapter)} />
            <Button label="Choose another adapter" kind="ghost" onPress={() => router.replace('/setup/adapter')} />
          </>
        ) : (
          <Button label="Cancel" kind="ghost" onPress={() => { disconnect(); router.back(); }} />
        )}
      </View>
    </Screen>
  );
}

function Step({ state, label, detail }: { state: 'done' | 'active' | 'todo' | 'failed'; label: string; detail?: string }) {
  const icon =
    state === 'done' ? <View style={[dot, { backgroundColor: C.ok }]}><Icon name="check" size={16} color={C.onAccent} stroke={3} /></View>
    : state === 'active' ? <ActivityIndicator color={C.accent} style={{ width: 24 }} />
    : state === 'failed' ? <View style={[dot, { backgroundColor: C.danger }]}><Icon name="x" size={14} color="#fff" stroke={3} /></View>
    : <View style={[dot, { borderWidth: 2, borderColor: C.border }]} />;
  return (
    <Row style={{ alignItems: 'flex-start' }}>
      {icon}
      <View style={{ flex: 1 }}>
        <T style={{ fontFamily: state === 'todo' ? F.regular : F.semibold, color: state === 'todo' ? C.muted : C.text }}>{label}</T>
        {detail ? <T v="small" style={{ fontFamily: F.mono, fontSize: 12 }}>{detail}</T> : null}
      </View>
    </Row>
  );
}
const dot = { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' } as const;
