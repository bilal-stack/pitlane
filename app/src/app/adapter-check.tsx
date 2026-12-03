import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { checkAdapter, PROBES, recognised, type AdapterReport, type Tone } from '../obd/adapterCheck';
import { useConnection } from '../state/connection';
import { Button, Card, Notice, Row, Screen, T } from '../ui/components';
import { C, F } from '../ui/theme';

const toneColor = (t: Tone) => (t === 'ok' ? C.ok : t === 'warn' ? C.accent : C.danger);

export default function AdapterCheck() {
  const { status, elm, info, adapter } = useConnection();
  const [report, setReport] = useState<AdapterReport | null>(null);
  const [busy, setBusy] = useState(false);

  const run = useCallback(async () => {
    if (!elm) return;
    setBusy(true);
    try {
      const answers = await elm.probe(PROBES.map((p) => p.cmd));
      setReport(checkAdapter(info?.version ?? null, answers));
    } finally {
      setBusy(false);
    }
  }, [elm, info]);

  useEffect(() => { if (status === 'connected' && !report) run(); }, [status, report, run]);

  if (status !== 'connected') return <Screen title="Adapter check" back><Notice text="Connect to your adapter to check it." /></Screen>;
  if (!report) return <Screen title="Adapter check" back><Card><T>Asking the adapter a few questions…</T></Card></Screen>;

  const { verdict } = report;
  return (
    <Screen title="Adapter check" back>
      <Card style={{ borderLeftWidth: 4, borderLeftColor: toneColor(verdict.tone) }}>
        <T v="heading" style={{ color: toneColor(verdict.tone) }}>{verdict.title}</T>
        <T v="small" style={{ marginTop: 4 }}>{verdict.detail}</T>
        <T v="small" style={{ marginTop: 10, fontFamily: F.mono }}>
          {adapter?.name ?? ''} · says {info?.version ?? 'nothing'}
        </T>
      </Card>

      {report.findings.length > 0 && <T v="label">What it found</T>}
      {report.findings.map((f) => (
        <Card key={f.title}>
          <Row gap={10} style={{ alignItems: 'flex-start' }}>
            <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: toneColor(f.tone) }} />
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: F.semibold }}>{f.title}</T>
              <T v="small" style={{ marginTop: 2 }}>{f.detail}</T>
            </View>
          </Row>
        </Card>
      ))}

      <T v="label">Answers</T>
      {PROBES.map((p) => {
        const a = report.answers[p.cmd];
        return (
          <Row key={p.cmd} style={{ justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: C.border, paddingVertical: 10, gap: 12 }}>
            <View style={{ flexShrink: 1 }}>
              <T>{p.title}</T>
              <T v="small" style={{ fontFamily: F.mono }}>{p.cmd}</T>
            </View>
            <T style={{ fontFamily: F.mono, flexShrink: 1, textAlign: 'right', color: recognised(a) ? C.text : C.muted }}>
              {a == null ? 'no answer' : a === '?' ? 'not known' : a}
            </T>
          </Row>
        );
      })}

      <Button label="Check again" kind="ghost" onPress={run} busy={busy} />
      <T v="small" style={{ textAlign: 'center' }}>The check only reads from the adapter. It changes none of its settings.</T>
    </Screen>
  );
}
