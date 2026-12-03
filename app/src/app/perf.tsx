import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { perfInit, perfStep, sampleRate, type PerfMode, type PerfRun, type PerfState } from '../perf/perfMath';
import { loadRuns, saveRun, sameKind } from '../perf/store';
import { toSpeed, speedUnit } from '../obd/units';
import { useConnection } from '../state/connection';
import { useSettings } from '../state/settings';
import { useLiveData } from '../state/useLiveData';
import { Button, Card, Chip, Notice, Row, Screen, Segmented, T } from '../ui/components';
import { useScreenOn } from '../ui/useScreenOn';
import { C, F } from '../ui/theme';

const MODES: PerfMode[] = ['accel', 'brake', 'quarter'];
const MPH_60 = 96.56064;

// No ads here: it is used while driving.
export default function Performance() {
  useScreenOn();
  const { status } = useConnection();
  const { units } = useSettings();
  const imperial = units.distance === 'mi';
  const target = imperial ? MPH_60 : 100;
  const top = imperial ? '60' : '100';
  const labels = [`0-${top}`, `${top}-0`, '¼ mile'];
  const [modeIdx, setModeIdx] = useState(0);
  const mode = MODES[modeIdx];
  const [state, setState] = useState<PerfState>(() => perfInit(mode, target));
  const [runs, setRuns] = useState<PerfRun[]>([]);
  const last = useRef<{ t: number; v: number } | undefined>(undefined);
  const { values, at } = useLiveData(status === 'connected' ? [0x0d] : []);
  const speed = values[0x0d];

  useEffect(() => { loadRuns().then(setRuns); }, []);
  const arm = () => { last.current = undefined; setState(perfInit(mode, target)); };
  // Re-arm when the mode or the units (and so the target) change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(arm, [mode, target]);

  useEffect(() => {
    if (!at || speed == null) return;
    const prev = last.current;
    setState((s) => perfStep(s, at, speed, prev));
    last.current = { t: at, v: speed };
  }, [at, speed]);

  // Saved once per finished run (keyed on its time), never from inside a state update.
  const doneAt = state.phase.kind === 'done' ? state.phase.run.at : 0;
  useEffect(() => {
    if (state.phase.kind === 'done') saveRun(state.phase.run).then(setRuns);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doneAt]);

  const kind = useMemo(() => runs.filter((r) => sameKind(r, mode, mode === 'quarter' ? 0 : target)), [runs, mode, target]);
  const best = kind.length ? Math.min(...kind.map((r) => r.time)) : null;

  if (status !== 'connected') return <Screen title="Performance" back><Notice text="Connect to your car to time a run." /></Screen>;

  const p = state.phase;
  const speedText = speed == null ? '—' : Math.round(toSpeed(speed, units)).toString();
  const prompt =
    p.kind === 'wait' ? (mode === 'brake' ? `Get up to ${top} ${speedUnit(units)}` : 'Stop the car') :
    p.kind === 'ready' ? (mode === 'brake' ? 'Brake to a stop' : 'Ready. Go when it is safe') :
    p.kind === 'running' ? `${((at - p.t0) / 1000).toFixed(1)} s` :
    p.kind === 'done' ? 'Done' :
    p.reason === 'lifted' ? 'Called off: you lifted' : p.reason === 'sped_up' ? 'Called off: the car sped up' : 'Called off: over a minute';

  return (
    <Screen title="Performance" back>
      <Segmented items={labels} value={modeIdx} onChange={setModeIdx} />
      <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
        <T style={{ fontFamily: F.monoBold, fontSize: 72, lineHeight: 80, color: p.kind === 'running' ? C.accent : C.text }}>{speedText}</T>
        <T v="small" style={{ fontFamily: F.mono }}>{speedUnit(units)}</T>
        <T v="heading" style={{ marginTop: 16, color: p.kind === 'aborted' ? C.danger : p.kind === 'ready' ? C.ok : C.text }}>{prompt}</T>
      </Card>
      {p.kind === 'done' && result(p.run, best)}
      {(p.kind === 'done' || p.kind === 'aborted') && <Button label="Again" onPress={arm} />}
      <Notice text="Only on a track or a closed road, where it is legal and safe. Times come from the car's own speed reading, a few times a second, so they are a guide, not a timing slip." />
      {kind.length > 0 && (
        <>
          <T v="label">{labels[modeIdx]} · {kind.length} run{kind.length === 1 ? '' : 's'}</T>
          {kind.slice(0, 10).map((r) => (
            <Row key={r.at} style={{ borderBottomWidth: 1, borderBottomColor: C.border, paddingVertical: 10 }}>
              <T style={{ flex: 1 }}>{new Date(r.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</T>
              {r.time === best && <Chip label="Best" tone="accent" />}
              <T style={{ fontFamily: F.monoBold, width: 72, textAlign: 'right' }}>{r.time.toFixed(2)} s</T>
            </Row>
          ))}
        </>
      )}
    </Screen>
  );

  function result(run: PerfRun, b: number | null) {
    const dist = run.mode === 'quarter' ? null : run.distance;
    const rough = sampleRate(run) < 4;
    return (
      <Card tone="selected">
        <Row style={{ justifyContent: 'space-between' }}>
          <T v="label">{labels[modeIdx]}</T>
          {b != null && run.time <= b && <Chip label="New best" tone="accent" />}
        </Row>
        <T style={{ fontFamily: F.monoBold, fontSize: 48, lineHeight: 56, color: C.accent }}>{run.time.toFixed(2)} s</T>
        <Row style={{ gap: 24, marginTop: 6 }}>
          {dist != null && <View><T v="small">Distance</T><T style={{ fontFamily: F.mono }}>{imperial ? `${Math.round(dist * 3.28084)} ft` : `${Math.round(dist)} m`}</T></View>}
          {run.mode === 'quarter' && <View><T v="small">Trap speed</T><T style={{ fontFamily: F.mono }}>{Math.round(toSpeed(run.endSpeed, units))} {speedUnit(units)}</T></View>}
          <View><T v="small">Readings</T><T style={{ fontFamily: F.mono }}>{sampleRate(run).toFixed(1)}/s</T></View>
        </Row>
        {rough && <T v="small" style={{ marginTop: 8, color: C.muted }}>Few readings a second from this adapter, so this time could be a few tenths out.</T>}
      </Card>
    );
  }
}
