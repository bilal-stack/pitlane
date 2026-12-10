import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { formatCustom, type Reading } from '../custom/customSensor';
import { compile, type Compiled } from '../custom/formula';
import { useConnection } from '../state/connection';
import { useCustomSensors } from '../state/customSensors';
import { Button, Card, Notice, Row, Screen, T } from '../ui/components';
import { C, F } from '../ui/theme';

const EVERY_MS = 1000;

/** Readings outside the standard OBD list, as the driver defined them, read live. */
export default function CustomSensors() {
  const { elm, status } = useConnection();
  const { sensors, ready } = useCustomSensors();
  const [readings, setReadings] = useState<Record<string, Reading>>({});
  const list = useMemo(() => sensors.flatMap((sensor) => {
    const formula = compile(sensor.formula);
    return formula.ok ? [{ sensor, formula: formula as Compiled }] : [];
  }), [sensors]);

  useFocusEffect(useCallback(() => {
    if (!elm || status !== 'connected' || !list.length) return;
    let stop = false;
    (async () => {
      while (!stop) {
        const started = Date.now();
        const r = await elm.readCustom(list).catch(() => null);
        if (stop) return;
        if (r) setReadings(Object.fromEntries(list.map((x, i) => [x.sensor.id, r[i]])));
        await new Promise((res) => setTimeout(res, Math.max(200, EVERY_MS - (Date.now() - started))));
      }
    })();
    return () => { stop = true; };
  }, [elm, status, list]));

  return (
    <Screen title="Custom sensors" back actions={<Button label="Add" small onPress={() => router.push('/custom-sensor')} />}>
      <T v="small">
        Readings the standard list does not have, such as gearbox temperature or soot in the diesel filter. Each car
        brand has its own codes: find yours in an owners&apos; forum or a service manual. Only reading modes are
        used, so a wrong code cannot change anything in the car; it simply gets no answer.
      </T>
      {status !== 'connected' && <Notice text="Connect to your car to see the values." />}
      {ready && sensors.length === 0 && (
        <Card>
          <T style={{ fontFamily: F.semibold }}>No custom sensors yet</T>
          <T v="small" style={{ marginTop: 4 }}>Add one with its code, the ECU to ask and a formula. The form has examples.</T>
        </Card>
      )}
      {sensors.map((s) => {
        const r = readings[s.id];
        return (
          <Card key={s.id} onPress={() => router.push({ pathname: '/custom-sensor', params: { id: s.id } })}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <T style={{ fontFamily: F.semibold }}>{s.name}</T>
                <T v="small" style={{ fontFamily: F.mono }}>{s.mode} {s.pid}{s.header ? ` · ${s.header}` : ''}</T>
              </View>
              {r?.kind === 'value' && (
                <T style={{ fontFamily: F.monoBold, fontSize: 24 }}>{formatCustom(r.value)}<T v="small"> {s.unit}</T></T>
              )}
            </Row>
            {r && r.kind !== 'value' && <T v="small" style={{ marginTop: 6, color: r.kind === 'refused' ? C.danger : C.muted }}>{r.reason}</T>}
          </Card>
        );
      })}
    </Screen>
  );
}
