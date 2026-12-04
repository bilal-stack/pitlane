import { useEffect, useMemo, useState } from 'react';
import { Switch, View } from 'react-native';
import { chooseSource, speedOffset, steadyPair, type GpsStatus, type SpeedSource } from '../perf/gps';
import { perfInit, perfStep, sampleRate, type PerfMode, type PerfRun, type PerfState } from '../perf/perfMath';
import { loadRuns, saveRun, sameKind } from '../perf/store';
import { useGps } from '../perf/useGps';
import { toSpeed, speedUnit } from '../obd/units';
import { useConnection } from '../state/connection';
import { useSettings } from '../state/settings';
import { useLiveData } from '../state/useLiveData';
import { Button, Card, Chip, Notice, Row, Screen, Segmented, T } from '../ui/components';
import { useScreenOn } from '../ui/useScreenOn';
import { C, F } from '../ui/theme';

const MODES: PerfMode[] = ['accel', 'brake', 'quarter'];
const MPH_60 = 96.56064;
const MAX_PAIRS = 300;

function gpsText(s: GpsStatus): { text: string; tone: 'ok' | 'muted' | 'info' } {
  if (s.kind === 'off') return { text: 'Off', tone: 'muted' };
  if (s.kind === 'searching') return { text: 'Searching for a signal…', tone: 'info' };
  const acc = s.accuracy != null ? `±${Math.round(s.accuracy)} m, ` : '';
  return s.kind === 'good'
    ? { text: `Good: ${acc}${s.rate.toFixed(1)} a second`, tone: 'ok' }
    : { text: `Weak: ${acc}${s.rate.toFixed(1)} a second. Timing uses the car's speed until it improves.`, tone: 'info' };
}

// No ads here: it is used while driving.
export default function Performance() {
  useScreenOn();
  const { status, adapter } = useConnection();
  const { units, perfGps, update } = useSettings();
  const imperial = units.distance === 'mi';
  const target = imperial ? MPH_60 : 100;
  const top = imperial ? '60' : '100';
  const labels = [`0-${top}`, `${top}-0`, '¼ mile'];
  const [modeIdx, setModeIdx] = useState(0);
  const mode = MODES[modeIdx];
  const connected = status === 'connected';
  const gps = useGps(perfGps && connected, adapter?.kind === 'demo');
  const source: SpeedSource = chooseSource(perfGps, gps.status);
  const [runs, setRuns] = useState<PerfRun[]>([]);
  const { values, at } = useLiveData(connected ? [0x0d] : []);
  const carSpeed = values[0x0d];
  const fix = gps.fixes[gps.fixes.length - 1];
  const speed = source === 'gps' ? fix?.speed ?? null : carSpeed ?? null;

  useEffect(() => { loadRuns().then(setRuns); }, []);

  // The run, its previous reading, and pairs of car and GPS speed for the comparison, in one
  // state, moved on while rendering as each new reading arrives (React's way to adjust state from
  // changed input, as the graph does). Each run is timed from one source: a change of mode,
  // target or source re-arms, and calls off a run under way.
  const armKey = `${mode}|${target}|${source}`;
  const [track, setTrack] = useState(() => ({
    perf: perfInit(mode, target), key: armKey, last: undefined as { t: number; v: number } | undefined,
    seen: 0, fixSeen: 0, pairs: [] as { car: number; gps: number }[],
  }));
  let next = track;
  if (next.key !== armKey) {
    next = { ...next, key: armKey, last: undefined, perf: next.perf.phase.kind === 'running' ? { ...next.perf, phase: { kind: 'aborted', reason: 'signal' } } : perfInit(mode, target) };
  }
  const reading = source === 'gps'
    ? (fix && fix.speed != null ? { t: fix.t, v: fix.speed } : null)
    : (at && carSpeed != null ? { t: at, v: carSpeed } : null);
  if (reading && reading.t !== next.seen) {
    next = { ...next, perf: perfStep(next.perf, reading.t, reading.v, next.last), last: reading, seen: reading.t };
  }
  if (fix && fix.t !== next.fixSeen) {
    const pair = steadyPair(gps.fixes[gps.fixes.length - 2], fix, at && carSpeed != null ? { t: at, v: carSpeed } : null);
    next = { ...next, fixSeen: fix.t, pairs: pair ? [...next.pairs.slice(-MAX_PAIRS + 1), pair] : next.pairs };
  }
  if (next !== track) setTrack(next);
  const state: PerfState = next.perf;
  const pairs = next.pairs;
  const arm = () => setTrack({ ...next, perf: perfInit(mode, target), last: undefined });

  // Saved once per finished run (keyed on its time), never from inside a state update.
  const doneAt = state.phase.kind === 'done' ? state.phase.run.at : 0;
  useEffect(() => {
    if (state.phase.kind === 'done') saveRun({ ...state.phase.run, source }).then(setRuns);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doneAt]);

  const kind = useMemo(() => runs.filter((r) => sameKind(r, mode, mode === 'quarter' ? 0 : target)), [runs, mode, target]);
  const best = kind.length ? Math.min(...kind.map((r) => r.time)) : null;
  const offset = speedOffset(pairs);

  if (!connected) return <Screen title="Performance" back><Notice text="Connect to your car to time a run." /></Screen>;

  const p = state.phase;
  const speedText = speed == null ? '—' : Math.round(toSpeed(speed, units)).toString();
  const prompt =
    p.kind === 'wait' ? (mode === 'brake' ? `Get up to ${top} ${speedUnit(units)}` : 'Stop the car') :
    p.kind === 'ready' ? (mode === 'brake' ? 'Brake to a stop' : 'Ready. Go when it is safe') :
    p.kind === 'running' ? `${((at - p.t0) / 1000).toFixed(1)} s` :
    p.kind === 'done' ? 'Done' :
    p.reason === 'lifted' ? 'Called off: you lifted' : p.reason === 'sped_up' ? 'Called off: the car sped up' :
    p.reason === 'signal' ? 'Called off: the GPS signal changed' : 'Called off: over a minute';
  const g = gpsText(gps.status);

  return (
    <Screen title="Performance" back>
      <Segmented items={labels} value={modeIdx} onChange={setModeIdx} />
      <Card style={{ alignItems: 'center', paddingVertical: 28 }}>
        <T style={{ fontFamily: F.monoBold, fontSize: 72, lineHeight: 80, color: p.kind === 'running' ? C.accent : C.text }}>{speedText}</T>
        <T v="small" style={{ fontFamily: F.mono }}>{speedUnit(units)} · {source === 'gps' ? 'GPS' : 'car'}</T>
        <T v="heading" style={{ marginTop: 16, color: p.kind === 'aborted' ? C.danger : p.kind === 'ready' ? C.ok : C.text }}>{prompt}</T>
      </Card>
      {p.kind === 'done' && result(p.run, best)}
      {(p.kind === 'done' || p.kind === 'aborted') && <Button label="Again" onPress={arm} />}

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: F.semibold }}>Use the phone&apos;s GPS</T>
            <T v="small">GPS speed is not thrown off by tyre size or wheelspin. Used when its signal is good, otherwise the car&apos;s own speed.</T>
          </View>
          <Switch accessibilityLabel="Use the phone's GPS" value={perfGps} onValueChange={(v) => update({ perfGps: v })} trackColor={{ true: C.accent, false: C.surface2 }} thumbColor={C.text} />
        </Row>
        {perfGps && (
          <Row style={{ marginTop: 10 }} gap={8}>
            <Chip label="GPS" tone={g.tone} dot />
            <T v="small" style={{ flex: 1 }}>{g.text}</T>
          </Row>
        )}
        {gps.problem && <T v="small" style={{ marginTop: 8, color: C.danger }}>{gps.problem}</T>}
        {perfGps && offset != null && (
          <T v="small" style={{ marginTop: 8 }}>
            The car&apos;s speed reading is {Math.abs(offset) < 0.5 ? 'within half a percent of GPS' : `${Math.abs(offset).toFixed(1)}% ${offset > 0 ? 'higher' : 'lower'} than GPS`}. (The dashboard speedometer usually reads higher still.)
          </T>
        )}
      </Card>

      <Notice text="Only on a track or a closed road, where it is legal and safe. Times come from speed readings a few times a second, so they are a guide, not a timing slip." />
      {kind.length > 0 && (
        <>
          <T v="label">{labels[modeIdx]} · {kind.length} run{kind.length === 1 ? '' : 's'}</T>
          {kind.slice(0, 10).map((r) => (
            <Row key={r.at} style={{ borderBottomWidth: 1, borderBottomColor: C.border, paddingVertical: 10 }}>
              <T style={{ flex: 1 }}>{new Date(r.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</T>
              {r.source === 'gps' && <Chip label="GPS" tone="muted" />}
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
    const rough = sampleRate(run) < (source === 'gps' ? 0.8 : 4);
    return (
      <Card tone="selected">
        <Row style={{ justifyContent: 'space-between' }}>
          <T v="label">{labels[modeIdx]} · {source === 'gps' ? 'GPS' : "car's speed"}</T>
          {b != null && run.time <= b && <Chip label="New best" tone="accent" />}
        </Row>
        <T style={{ fontFamily: F.monoBold, fontSize: 48, lineHeight: 56, color: C.accent }}>{run.time.toFixed(2)} s</T>
        <Row style={{ gap: 24, marginTop: 6 }}>
          {dist != null && <View><T v="small">Distance</T><T style={{ fontFamily: F.mono }}>{imperial ? `${Math.round(dist * 3.28084)} ft` : `${Math.round(dist)} m`}</T></View>}
          {run.mode === 'quarter' && <View><T v="small">Trap speed</T><T style={{ fontFamily: F.mono }}>{Math.round(toSpeed(run.endSpeed, units))} {speedUnit(units)}</T></View>}
          <View><T v="small">Readings</T><T style={{ fontFamily: F.mono }}>{sampleRate(run).toFixed(1)}/s</T></View>
        </Row>
        {rough && <T v="small" style={{ marginTop: 8, color: C.muted }}>Few readings a second, so this time could be a few tenths out.</T>}
      </Card>
    );
  }
}
