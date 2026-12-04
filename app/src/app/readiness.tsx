import { useEffect } from 'react';
import { View } from 'react-native';
import { readinessSummary } from '../obd/dtc';
import {
  CONDITION_HINT, CONDITION_NAMES, conditionState, finishedSince, helpFor, incompleteOf, planFor,
  type ConditionState, type LiveConditions,
} from '../readiness/driveCycle';
import { useConnection } from '../state/connection';
import { useReadiness } from '../state/readiness';
import { useLiveData } from '../state/useLiveData';
import { Card, Icon, Notice, Row, Screen, T } from '../ui/components';
import { C, F } from '../ui/theme';
import { useScreenOn } from '../ui/useScreenOn';

/** How often the self-tests are read again while this screen is open. */
const RECHECK_MS = 30_000;
const STATE_COLOR: Record<ConditionState, string> = { met: C.ok, not: C.accent, unknown: C.muted };
const when = (ms: number) => new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function Readiness() {
  useScreenOn();
  const { lastScan, scan, status } = useConnection();
  const { history, coolantAtStart } = useReadiness();
  const connected = status === 'connected';
  const { values } = useLiveData(connected ? [0x05, 0x46, 0x2f, 0x0d] : []);

  // Read now and every half minute, so a test that finishes while driving shows up.
  useEffect(() => {
    if (!connected) return;
    scan();
    const id = setInterval(scan, RECHECK_MS);
    return () => clearInterval(id);
  }, [connected, scan]);

  const r = lastScan?.readiness;
  const sum = r ? readinessSummary(r) : null;
  const allReady = sum && sum.ready === sum.total;
  const incomplete = r ? incompleteOf(r) : [];
  const live: LiveConditions = {
    coolant: values[0x05] ?? null, ambient: values[0x46] ?? null, fuel: values[0x2f] ?? null, speed: values[0x0d] ?? null, coolantAtStart,
  };
  // The newest earlier reading with more unfinished tests than now: what has finished since.
  const base = history.find((s, i) => i > 0 && s.incomplete.length > history[0].incomplete.length);
  const finished = base ? finishedSince(base, history[0]) : [];

  return (
    <Screen title="Emissions readiness" back>
      {!r ? (
        <Notice text={connected ? 'Reading the monitors…' : 'Connect to your car to check readiness.'} />
      ) : (
        <>
          <Card>
            <Row style={{ gap: 16 }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, borderWidth: 3, borderColor: allReady ? C.ok : C.accent, alignItems: 'center', justifyContent: 'center' }}>
                <T style={{ fontFamily: F.monoBold, fontSize: 14, color: allReady ? C.ok : C.accent }}>{sum!.ready}/{sum!.total}</T>
              </View>
              <View style={{ flex: 1 }}>
                <T v="heading">{allReady ? 'Ready for inspection' : 'Not ready yet'}</T>
                <T v="small">{allReady ? 'Every supported monitor has finished.' : 'Some self-tests have not finished. They start over when codes are cleared or the battery is disconnected; below is what driving each one needs.'}</T>
              </View>
            </Row>
            <T v="small" style={{ marginTop: 12 }}>Check engine light: {r.milOn ? 'ON' : 'off'} · {r.dtcCount} code{r.dtcCount === 1 ? '' : 's'} counted · {r.diesel ? 'diesel' : 'petrol'} monitors</T>
            {connected && <T v="small" style={{ marginTop: 4, color: C.muted }}>Read again every 30 seconds while this screen is open.</T>}
          </Card>
          {finished.length > 0 && <Notice text={`Finished since ${when(base!.at)}: ${finished.join(', ')}.`} />}
          {r.monitors.map((m) => (
            <Row key={m.name} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.border }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: m.state === 'complete' ? C.okDim : m.state === 'incomplete' ? C.accentDim : C.surface2 }}>
                {m.state === 'complete' && <Icon name="check" size={14} color={C.ok} stroke={3} />}
                {m.state === 'incomplete' && <Icon name="minus" size={14} color={C.accent} stroke={3} />}
              </View>
              <T style={{ flex: 1, color: m.state === 'unsupported' ? C.muted : C.text }}>{m.name}</T>
              <T v="small" style={{ color: m.state === 'complete' ? C.ok : m.state === 'incomplete' ? C.accent : C.muted }}>
                {m.state === 'complete' ? 'Complete' : m.state === 'incomplete' ? 'Incomplete' : 'Not supported'}
              </T>
            </Row>
          ))}

          {incomplete.length > 0 && (
            <>
              <T v="label" style={{ marginTop: 8 }}>How to finish them</T>
              {incomplete.map((name) => {
                const h = helpFor(name);
                return (
                  <Card key={name}>
                    <T style={{ fontFamily: F.semibold }}>{name}</T>
                    <T v="small" style={{ marginTop: 4 }}>{h.needs}</T>
                    {connected && h.conditions.map((c) => {
                      const st = conditionState(c, live);
                      return (
                        <Row key={c} gap={8} style={{ marginTop: 8, alignItems: 'flex-start' }}>
                          <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 6, backgroundColor: STATE_COLOR[st] }} />
                          <T v="small" style={{ flex: 1 }}>
                            <T v="small" style={{ fontFamily: F.semibold, color: C.text }}>{CONDITION_NAMES[c]}: </T>
                            {st === 'unknown' ? 'the car does not report this.' : CONDITION_HINT[c][st]}
                          </T>
                        </Row>
                      );
                    })}
                  </Card>
                );
              })}
              <T v="label" style={{ marginTop: 8 }}>A drive that covers them</T>
              <Card>
                {planFor(incomplete).map((p, i) => (
                  <Row key={p.step} gap={10} style={{ alignItems: 'flex-start', marginTop: i ? 10 : 0 }}>
                    <T style={{ fontFamily: F.monoBold, color: C.accent, width: 18 }}>{i + 1}</T>
                    <View style={{ flex: 1 }}>
                      <T v="small" style={{ color: C.text }}>{p.step}</T>
                      <T v="small" style={{ fontSize: 11 }}>For: {p.serves.join(', ')}</T>
                    </View>
                  </Row>
                ))}
              </Card>
              <T v="small" style={{ color: C.muted }}>Only where it is legal and safe. Makers&apos; exact conditions differ; most tests finish within a few days of normal mixed driving anyway.</T>
            </>
          )}

          {history.length > 1 && (
            <>
              <T v="label" style={{ marginTop: 8 }}>Progress</T>
              {history.slice(0, 10).map((s) => (
                <Row key={s.at} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.border }}>
                  <T style={{ flex: 1 }}>{when(s.at)}</T>
                  <T style={{ fontFamily: F.mono, color: s.ready === s.total ? C.ok : C.text }}>{s.ready}/{s.total}</T>
                </Row>
              ))}
            </>
          )}
        </>
      )}
    </Screen>
  );
}
