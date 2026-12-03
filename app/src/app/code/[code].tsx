import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { dtcInfo, SEVERITY_ADVICE } from '../../obd/dtcInfo';
import { formatValue, PIDS } from '../../obd/pids';
import { useConnection } from '../../state/connection';
import { Button, Card, Chip, Row, Screen, T } from '../../ui/components';
import { C, F } from '../../ui/theme';

const FREEZE = [0x0c, 0x0d, 0x05, 0x04, 0x06, 0x07, 0x11];

export default function CodeDetail() {
  const { code, kind } = useLocalSearchParams<{ code: string; kind: string }>();
  const { elm, lastScan } = useConnection();
  const info = dtcInfo(code ?? '');
  const [freeze, setFreeze] = useState<Record<number, number | null> | null>(null);
  // The car keeps one freeze frame: for the first stored code.
  const hasFrame = kind === 'stored' && lastScan?.codes.stored[0] === code;

  useEffect(() => {
    if (!elm || !hasFrame) return;
    let alive = true;
    (async () => {
      const out: Record<number, number | null> = {};
      for (const pid of FREEZE) out[pid] = await elm.readFreezeFrame(pid);
      if (alive) setFreeze(out);
    })();
    return () => { alive = false; };
  }, [elm, hasFrame]);

  const tone = info.severity === 'serious' ? 'danger' : info.severity === 'moderate' ? 'accent' : 'ok';
  const shown = freeze ? FREEZE.filter((p) => freeze[p] != null) : [];

  return (
    <Screen title={code ?? ''} back>
      <T v="title" style={{ fontSize: 22 }}>{info.title}</T>
      <Chip tone={tone} label={SEVERITY_ADVICE[info.severity]} />
      {info.causes && (
        <>
          <T v="label" style={{ marginTop: 8 }}>Common causes</T>
          {info.causes.map((c) => (
            <Row key={c}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C.accent }} />
              <T>{c}</T>
            </Row>
          ))}
        </>
      )}
      {hasFrame && (
        <>
          <T v="label" style={{ marginTop: 8 }}>Freeze frame · when the code was set</T>
          <Card style={{ gap: 10 }}>
            {!freeze ? <T v="small">Reading…</T> : shown.length === 0 ? <T v="small">The car did not save a freeze frame.</T> : shown.map((pid) => {
              const def = PIDS.get(pid)!;
              return (
                <Row key={pid} style={{ justifyContent: 'space-between' }}>
                  <T v="small" style={{ fontSize: 14 }}>{def.name}</T>
                  <T style={{ fontFamily: F.mono, fontSize: 14 }}>{formatValue(def, freeze[pid])} {def.unit}</T>
                </Row>
              );
            })}
          </Card>
        </>
      )}
      <Button label="Search fixes online" kind="ghost" onPress={() => Linking.openURL(`https://www.google.com/search?q=${encodeURIComponent(code + ' ' + info.title)}`)} style={{ marginTop: 8 }} />
      <T v="small" style={{ textAlign: 'center' }}>Descriptions are general; check your car’s service manual.</T>
    </Screen>
  );
}
