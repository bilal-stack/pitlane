import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { DtcKind } from '../../obd/dtc';
import { dtcInfo, SEVERITY_ADVICE } from '../../obd/dtcInfo';
import { pastCodes } from '../../codes/history';
import { useCodeHistory } from '../../state/codeHistory';
import { useConnection } from '../../state/connection';
import { AdBanner } from '../../ads/AdBanner';
import { Button, Card, Chip, Icon, IconButton, Notice, Row, Screen, T } from '../../ui/components';
import { C, F } from '../../ui/theme';

const KIND_LABEL: Record<DtcKind, string> = { stored: 'Stored', pending: 'Pending', permanent: 'Permanent' };
const KIND_TONE = { stored: 'danger', pending: 'accent', permanent: 'danger' } as const;

export default function Codes() {
  const { status, lastScan, scan, clearCodes } = useConnection();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [clearedMsg, setClearedMsg] = useState<string | null>(null);
  const connected = status === 'connected';
  const history = useCodeHistory();
  const past = pastCodes(history);
  const day = (at: number) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

  const rescan = async () => { setBusy(true); setClearedMsg(null); await scan(); setBusy(false); };
  const doClear = async () => {
    setConfirm(false); setBusy(true);
    const ok = await clearCodes();
    setClearedMsg(ok ? 'Codes cleared. Drive 50-100 km before an inspection so the readiness monitors can finish.' : 'The car did not confirm the clear. Make sure the engine is off with the ignition on, then try again.');
    setBusy(false);
  };

  const all = lastScan
    ? (['stored', 'pending', 'permanent'] as DtcKind[]).flatMap((k) => lastScan.codes[k].map((code) => ({ code, kind: k })))
    : [];
  const count = (k: DtcKind) => lastScan?.codes[k].length ?? 0;

  return (
    <View style={{ flex: 1 }}>
      <Screen title="Fault codes" actions={connected ? <IconButton name="refresh" label="Scan again" onPress={rescan} /> : null} footer={<AdBanner aboveTabs />}>
        {!connected ? (
          <Card>
            <T v="heading">Not connected</T>
            <T v="small" style={{ marginVertical: 8 }}>Connect to your car to read its fault codes.</T>
            <Button label="Connect" onPress={() => router.push('/setup/adapter')} />
          </Card>
        ) : (
          <>
            <T v="small">{lastScan ? `Last scan: ${new Date(lastScan.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Scanning…'}</T>
            <Row gap={8}>
              <Chip tone={count('stored') ? 'danger' : 'muted'} label={`${count('stored')} stored`} />
              <Chip tone={count('pending') ? 'accent' : 'muted'} label={`${count('pending')} pending`} />
              <Chip tone={count('permanent') ? 'danger' : 'muted'} label={`${count('permanent')} permanent`} />
            </Row>
            {lastScan && all.length === 0 && (
              <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 28 }}>
                <Icon name="check" size={36} color={C.ok} />
                <T v="heading">No fault codes</T>
                <T v="small">The engine computer reports nothing stored or pending.</T>
              </Card>
            )}
            {all.map(({ code, kind }) => {
              const info = dtcInfo(code);
              const color = KIND_TONE[kind] === 'danger' ? C.danger : C.accent;
              return (
                <Card key={kind + code} onPress={() => router.push({ pathname: '/code/[code]', params: { code, kind } })} style={{ borderLeftWidth: 4, borderLeftColor: color }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <T style={{ fontFamily: F.monoBold, fontSize: 20 }}>{code}</T>
                    <Chip tone={KIND_TONE[kind]} label={KIND_LABEL[kind]} />
                  </Row>
                  <T style={{ marginTop: 6 }}>{info.title}</T>
                  <T v="small" style={{ marginTop: 4 }}>{SEVERITY_ADVICE[info.severity].split(' · ')[0]} · tap for causes</T>
                  {(() => {
                    const h = history.find((x) => x.code === code);
                    if (!h || (h.times < 2 && h.firstSeen === lastScan?.at)) return null;
                    return <T v="small" style={{ marginTop: 2, color: h.times > 1 ? C.accent : C.muted }}>{h.times > 1 ? `Back again: seen ${h.times} separate times since ${day(h.firstSeen)}` : `First seen ${day(h.firstSeen)}`}</T>;
                  })()}
                </Card>
              );
            })}
            {clearedMsg && <Notice text={clearedMsg} />}
            <Row>
              <Button label="Scan again" kind="ghost" small busy={busy} onPress={rescan} style={{ flex: 1 }} />
              <Button label="Clear codes" kind="dangerGhost" small disabled={busy || all.length === 0} onPress={() => setConfirm(true)} style={{ flex: 1 }} />
            </Row>
            <Notice text="Clearing turns off the check engine light but does not fix the fault. Fix the cause first, or the code comes back." />
          </>
        )}
        {past.length > 0 && (
          <>
            <T v="label" style={{ marginTop: 8 }}>History</T>
            {past.map((h) => (
              <Pressable key={h.code} accessibilityRole="button" onPress={() => router.push({ pathname: '/code/[code]', params: { code: h.code, kind: h.kind } })}>
                <Row style={{ borderBottomWidth: 1, borderBottomColor: C.border, paddingVertical: 10, alignItems: 'flex-start' }}>
                  <T style={{ fontFamily: F.monoBold, width: 64 }}>{h.code}</T>
                  <View style={{ flex: 1 }}>
                    <T style={{ fontSize: 14 }} numberOfLines={1}>{dtcInfo(h.code).title}</T>
                    <T v="small">{day(h.firstSeen)} – gone {day(h.goneAt ?? h.lastSeen)}{h.times > 1 ? ` · ${h.times} times` : ''}</T>
                  </View>
                </Row>
              </Pressable>
            ))}
          </>
        )}
      </Screen>
      {confirm && <ClearSheet count={all.length} onCancel={() => setConfirm(false)} onConfirm={doClear} />}
    </View>
  );
}

// An overlay instead of a Modal, so it also works on the web build.
function ClearSheet({ count, onCancel, onConfirm }: { count: number; onCancel: () => void; onConfirm: () => void }) {
  const points: [string, string][] = [
    ['The check engine light turns off.', C.muted],
    ['Readiness monitors reset. Your car can fail an inspection until you have driven 50-100 km.', C.accent],
    ['The codes come back if the fault is still there.', C.muted],
  ];
  return (
    <View style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.72)', justifyContent: 'flex-end' }}>
      <Pressable style={{ flex: 1 }} onPress={onCancel} accessibilityLabel="Close" />
      <View style={{ backgroundColor: C.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 14 }}>
        <View style={{ alignItems: 'center', gap: 10 }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: C.dangerDim, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="alert" size={28} color={C.danger} />
          </View>
          <T v="heading" style={{ fontSize: 22 }}>Clear {count} fault code{count === 1 ? '' : 's'}?</T>
        </View>
        {points.map(([t, c]) => (
          <Row key={t} style={{ alignItems: 'flex-start' }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c, marginTop: 7 }} />
            <T style={{ flex: 1, color: c === C.accent ? C.accent : C.muted, fontSize: 14 }}>{t}</T>
          </Row>
        ))}
        <T v="small">Do this with the ignition on and the engine off.</T>
        <Row style={{ marginTop: 6, marginBottom: 12 }}>
          <Button label="Cancel" kind="ghost" onPress={onCancel} style={{ flex: 1 }} />
          <Button label="Clear codes" kind="danger" onPress={onConfirm} style={{ flex: 1 }} />
        </Row>
      </View>
    </View>
  );
}
