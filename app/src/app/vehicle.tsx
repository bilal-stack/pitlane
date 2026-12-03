import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { carName } from '../obd/dtc';
import { useConnection } from '../state/connection';
import { Card, Icon, Notice, Row, Screen, T } from '../ui/components';
import { C, F } from '../ui/theme';

export default function Vehicle() {
  const { vin, info, adapter, elm, status } = useConnection();
  const [volt, setVolt] = useState<number | null>(info?.voltage ?? null);
  const [ecu, setEcu] = useState<{ ecuName: string | null; calIds: string[]; cvns: string[] } | null>(null);
  useEffect(() => {
    // One after the other: the adapter answers one command at a time anyway.
    elm?.readVoltage().then(setVolt).then(() => elm.readEcuInfo()).then(setEcu).catch(() => setEcu({ ecuName: null, calIds: [], cvns: [] }));
  }, [elm]);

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
      <T v="label">Engine computer</T>
      {ecu ? rows([
        ['Name', ecu.ecuName],
        ...ecu.calIds.map((id, i): [string, string] => [ecu.calIds.length > 1 ? `Calibration ID ${i + 1}` : 'Calibration ID', id]),
        ...ecu.cvns.map((c, i): [string, string] => [ecu.cvns.length > 1 ? `Verification no. ${i + 1}` : 'Verification no.', c]),
      ]) : <T v="small">Reading…</T>}
      {ecu && !ecu.ecuName && !ecu.calIds.length && !ecu.cvns.length && <T v="small">This car does not report its software details.</T>}
      <T v="label" style={{ marginTop: 8 }}>Adapter</T>
      {rows([['Name', adapter?.name], ['Chip', info?.version], ['Voltage at the port', volt ? `${volt.toFixed(1)} V` : null], ['Sensors supported', String(info?.supported.length ?? 0)]])}
      <T v="small" style={{ marginTop: 8 }}>Many cheap adapters report v1.5 or v2.1 but support fewer commands. If something is missing, the adapter may be the cause.</T>
    </Screen>
  );
}
