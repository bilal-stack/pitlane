import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { carName } from '../obd/dtc';
import { toDistance, distanceUnit } from '../obd/units';
import { healthCheck, type HealthResult } from '../report/health';
import { printHtmlOnWeb } from '../report/printWeb';
import { reportHtml } from '../report/reportHtml';
import { useConnection } from '../state/connection';
import { useSettings } from '../state/settings';
import { Button, Card, Gauge, Notice, Row, Screen, T } from '../ui/components';
import { C, F } from '../ui/theme';

interface Snapshot { health: HealthResult; facts: [string, string][]; at: number }

export default function Report() {
  const { status, elm, info, vin, scan } = useConnection();
  const { units } = useSettings();
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [busy, setBusy] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async () => {
    if (!elm) return;
    setBusy(true);
    setError(null);
    try {
      // A fresh scan, so the report shows the car as it is now, not at connection time.
      const s = await scan();
      const read = (pid: number) => elm.readPid(pid).catch(() => null);
      const voltage = await elm.readVoltage().catch(() => null);
      const rpm = await read(0x0c);
      const coolant = await read(0x05);
      const sinceClear = await read(0x31);
      const withMil = await read(0x21);
      const km = (v: number | null) => (v == null ? null : `${Math.round(toDistance(v, units)).toLocaleString('en-US')} ${distanceUnit(units)}`);
      const facts: [string, string][] = [];
      if (km(sinceClear)) facts.push(['Distance since codes cleared', km(sinceClear)!]);
      if (withMil) facts.push(['Distance with warning light on', km(withMil)!]);
      setSnap({
        at: Date.now(),
        facts,
        health: healthCheck({ codes: s?.codes ?? { stored: [], pending: [], permanent: [] }, readiness: s?.readiness ?? null, voltage, rpm, coolant }),
      });
    } catch {
      setError('Could not read the car. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  }, [elm, scan, units]);

  useEffect(() => { if (status === 'connected' && !snap) run(); }, [status, snap, run]);

  const share = async () => {
    if (!snap) return;
    setSharing(true);
    setError(null);
    try {
      const html = reportHtml(snap.health, { car: carName(vin), vin, protocol: info?.protocol ?? null, at: snap.at, facts: snap.facts });
      if (Platform.OS === 'web') {
        await printHtmlOnWeb(html);
      } else {
        const { uri } = await Print.printToFileAsync({ html });
        if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Vehicle health report' });
        else setError('Sharing is not available on this phone.');
      }
    } catch {
      setError('Could not make the PDF.');
    } finally {
      setSharing(false);
    }
  };

  if (status !== 'connected') return <Screen title="Health report" back><Notice text="Connect to your car to check its health." /></Screen>;
  if (!snap) return <Screen title="Health report" back><Card><T>{busy ? 'Checking codes, readiness, battery and temperature…' : error ?? ''}</T></Card></Screen>;

  const { health } = snap;
  const color = health.score >= 85 ? C.ok : health.score >= 60 ? C.accent : C.danger;
  return (
    <Screen title="Health report" back>
      <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
        <View style={{ width: 160, height: 160, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ position: 'absolute' }}><Gauge size={160} pct={health.score / 100} color={color} stroke={12} /></View>
          <T style={{ fontFamily: F.monoBold, fontSize: 48, lineHeight: 56 }}>{health.score}</T>
        </View>
        <T v="heading" style={{ color, marginTop: 4 }}>{health.grade}</T>
        <T v="small" style={{ marginTop: 4 }}>{carName(vin)}</T>
      </Card>
      <T v="label">Findings</T>
      {health.findings.map((f, i) => (
        <Card key={i}>
          <Row gap={10} style={{ alignItems: 'flex-start' }}>
            <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: f.tone === 'ok' ? C.ok : f.tone === 'warn' ? C.accent : C.danger }} />
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: F.semibold }}>{f.title}</T>
              <T v="small" style={{ marginTop: 2 }}>{f.detail}</T>
            </View>
            {f.points > 0 && <T v="small" style={{ fontFamily: F.mono }}>−{f.points}</T>}
          </Row>
        </Card>
      ))}
      {snap.facts.map(([k, v]) => (
        <Row key={k} style={{ justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: C.border, paddingVertical: 10 }}>
          <T v="small">{k}</T><T style={{ fontFamily: F.mono }}>{v}</T>
        </Row>
      ))}
      {error && <Notice tone="danger" text={error} />}
      <Button label={Platform.OS === 'web' ? 'Print or save as PDF' : 'Share as PDF'} onPress={share} busy={sharing} />
      <Button label="Check again" kind="ghost" onPress={run} busy={busy} />
      <T v="small" style={{ textAlign: 'center' }}>The score sums up the findings above. It is not a mechanical inspection.</T>
    </Screen>
  );
}
