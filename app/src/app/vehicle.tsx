import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { carName } from '../obd/dtc';
import { useConnection } from '../state/connection';
import { Card, Icon, Notice, Row, Screen, T } from '../ui/components';
import { C, F } from '../ui/theme';

export default function Vehicle() {
  const { vin, info, adapter, elm, status } = useConnection();
  const [volt, setVolt] = useState<number | null>(info?.voltage ?? null);
  useEffect(() => { elm?.readVoltage().then(setVolt); }, [elm]);

  if (status !== 'connected') return <Screen title="Vehicle" back><Notice text="Connect to your car to read its details." /></Screen>;

  const rows = (items: [string, string | null | undefined][]) => items.map(([k, v]) => (
    <Row key={k} style={{ justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.border }}>
      <T v="small" style={{ fontSize: 14 }}>{k}</T>
      <T style={{ fontFamily: F.mono, fontSize: 14 }}>{v ?? '—'}</T>
    </Row>
  ));

  return (
    <Screen title="Vehicle" back>
      <Card>
        <Row style={{ gap: 14 }}>
          <View style={{ width: 52, height: 52, borderRadius: 14, backgroundColor: C.accentDim, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="car" size={28} color={C.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <T v="heading">{carName(vin)}</T>
            <T v="small">{info?.protocol}</T>
          </View>
        </Row>
        <T style={{ fontFamily: F.monoBold, marginTop: 14 }}>{vin ?? 'VIN not reported by this car'}</T>
      </Card>
      <T v="label">Adapter</T>
      {rows([['Name', adapter?.name], ['Chip', info?.version], ['Voltage at the port', volt ? `${volt.toFixed(1)} V` : null], ['Sensors supported', String(info?.supported.length ?? 0)]])}
      <T v="small" style={{ marginTop: 8 }}>Many cheap adapters report v1.5 or v2.1 but support fewer commands. If something is missing, the adapter may be the cause.</T>
    </Screen>
  );
}
