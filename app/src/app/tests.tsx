import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { formatMode06, groupTests, type Mode06Group, type Mode06Test } from '../obd/mode06';
import { useConnection } from '../state/connection';
import { Button, Card, Chip, Notice, Row, Screen, T } from '../ui/components';
import { C, F } from '../ui/theme';

/** Mode 06: the car's own self-test results, with the limits it judges them against. */
export default function OnBoardTests() {
  const { status, elm } = useConnection();
  const [groups, setGroups] = useState<Mode06Group[] | null | 'unsupported'>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Groups the driver has flipped from their default (failed groups start open).
  const [flipped, setFlipped] = useState<Set<number>>(new Set());
  const flip = (mid: number) => setFlipped((prev) => { const n = new Set(prev); if (n.has(mid)) n.delete(mid); else n.add(mid); return n; });

  const read = useCallback(async () => {
    if (!elm) return;
    setBusy(true);
    setError(null);
    try {
      const tests = await elm.readMode06();
      setGroups(tests == null ? 'unsupported' : groupTests(tests));
    } catch {
      setError('Could not read the test results. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  }, [elm]);

  useEffect(() => { if (status === 'connected' && groups == null) read(); }, [status, groups, read]);

  if (status !== 'connected') return <Screen title="On-board tests" back><Notice text="Connect to your car to read its self-test results." /></Screen>;
  if (groups === 'unsupported') return <Screen title="On-board tests" back><Notice text="This car uses an older protocol whose test results are in a maker-specific format, so they can't be shown." /></Screen>;
  if (groups == null) return <Screen title="On-board tests" back><Card><T>{busy ? 'Reading the test results…' : error ?? ''}</T></Card>{error && <Button label="Try again" onPress={read} />}</Screen>;

  const all = groups.flatMap((g) => g.tests);
  const failed = all.filter((t) => !t.pass).length;
  return (
    <Screen title="On-board tests" back>
      <T v="small">The engine computer tests its own sensors and systems while you drive, and judges each result against limits set by the maker. These are the latest results.</T>
      {all.length === 0 && <Card><T>No results yet. The car runs these tests during normal driving; check again after a drive.</T></Card>}
      {all.length > 0 && (
        <Row gap={8}>
          <Chip dot tone={failed ? 'danger' : 'ok'} label={failed ? `${failed} of ${all.length} outside limits` : `All ${all.length} within limits`} />
        </Row>
      )}
      {groups.map((g) => {
        const bad = g.tests.filter((t) => !t.pass).length;
        const isOpen = (bad > 0) !== flipped.has(g.mid);
        return (
          <Card key={g.mid} tone={bad ? 'danger' : undefined} onPress={() => flip(g.mid)}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T style={{ fontFamily: F.semibold, flex: 1 }}>{g.name}</T>
              <Chip label={bad ? `${bad} failed` : 'Passed'} tone={bad ? 'danger' : 'ok'} />
            </Row>
            {isOpen && g.tests.map((t) => <TestRow key={t.tid} t={t} />)}
          </Card>
        );
      })}
      {error && <Notice tone="danger" text={error} />}
      <Button label="Read again" kind="ghost" onPress={read} busy={busy} />
      <T v="small" style={{ textAlign: 'center' }}>Test ids and limits are the car maker’s. A failed test is worth checking even when no fault code is set yet.</T>
    </Screen>
  );
}

function TestRow({ t }: { t: Mode06Test }) {
  const span = t.max - t.min;
  // Where the value sits between the limits, drawn as a marker on a bar.
  const pos = span > 0 ? Math.max(0, Math.min(1, (t.value - t.min) / span)) : t.pass ? 0.5 : 1;
  const unit = t.known ? t.unit : 'raw';
  return (
    <View style={{ marginTop: 12, gap: 6 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="small">Test {t.tid.toString(16).toUpperCase().padStart(2, '0')}</T>
        <T style={{ fontFamily: F.monoBold, color: t.pass ? C.text : C.danger }}>{formatMode06(t.value, t.step)} <T v="small" style={{ fontFamily: F.mono }}>{unit}</T></T>
      </Row>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: C.surface2 }}>
        <View style={{ position: 'absolute', left: `${pos * 100}%`, top: -3, width: 4, height: 12, marginLeft: -2, borderRadius: 2, backgroundColor: t.pass ? C.ok : C.danger }} />
      </View>
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="small" style={{ fontFamily: F.mono, fontSize: 11 }}>min {formatMode06(t.min, t.step)}</T>
        <T v="small" style={{ fontFamily: F.mono, fontSize: 11 }}>max {formatMode06(t.max, t.step)}</T>
      </Row>
    </View>
  );
}
