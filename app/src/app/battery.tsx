import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import {
  meanVolts, overall, RUNNING_RPM, startCrankWatch, stepCrank, summaryLine, verdicts,
  type BatteryTest, type CrankWatch, type Sample, type Tone, type Verdict,
} from '../battery/batteryMath';
import { useBatteryTests } from '../state/battery';
import { useConnection } from '../state/connection';
import { demoCar } from '../transport/simulator';
import { Button, Card, Chip, IconButton, Notice, Row, Screen, T } from '../ui/components';
import { C, F } from '../ui/theme';

type Step = 'rest' | 'crank' | 'charge' | 'load' | 'done';
type Results = Omit<BatteryTest, 'id' | 'at'>;

const EMPTY: Results = { rest: null, crank: null, charging: null, load: null };
/** How long each steady reading is averaged over. */
const MEASURE_MS = 3000;
const PAUSE_MS = 150;

const TONE_COLOR: Record<Tone, string> = { ok: C.ok, warn: C.accent, bad: C.danger };
const TONE_CHIP: Record<Tone, 'ok' | 'info' | 'danger'> = { ok: 'ok', warn: 'info', bad: 'danger' };
const when = (ms: number) => new Date(ms).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function VerdictRow({ v }: { v: Verdict }) {
  return (
    <Row style={{ alignItems: 'flex-start', paddingVertical: 8 }} gap={10}>
      <View style={{ width: 10, height: 10, borderRadius: 5, marginTop: 6, backgroundColor: TONE_COLOR[v.tone] }} />
      <View style={{ flex: 1 }}>
        <T style={{ fontFamily: F.semibold }}>{v.title}</T>
        <T v="small">{v.detail}</T>
      </View>
    </Row>
  );
}

/** A guided check of the battery, the starter's pull on it and the alternator, from the voltage at the port. */
export default function BatteryScreen() {
  const { elm, status, adapter } = useConnection();
  const { tests, save, remove } = useBatteryTests();
  const [step, setStep] = useState<Step>('rest');
  const [results, setResults] = useState<Results>(EMPTY);
  const [live, setLive] = useState<Sample | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [watch, setWatchState] = useState<CrankWatch | null>(null);
  // The loop reads the watch from here; startedAt is the first reading after Watch was pressed.
  const watchRef = useRef<{ w: CrankWatch; startedAt: number | null } | null>(null);
  const setWatch = (w: CrankWatch | null) => { watchRef.current = w && { w, startedAt: null }; setWatchState(w); };
  // Readings for the steady measurement in progress, and what to do with their average. It runs
  // MEASURE_MS from its first reading.
  const collect = useRef<{ samples: Sample[]; done: (v: number | null) => void } | null>(null);
  const connected = status === 'connected' && elm != null;

  useEffect(() => {
    if (!connected) return;
    let stop = false;
    (async () => {
      while (!stop) {
        const volts = await elm.readVoltage().catch(() => null);
        const rpm = await elm.readPid(0x0c).catch(() => null);
        if (stop) break;
        const s: Sample = { at: Date.now(), volts, rpm };
        setLive(s);
        const cw = watchRef.current;
        if (cw) {
          const startedAt = cw.startedAt ?? s.at;
          const w = stepCrank(cw.w, s, startedAt);
          if (w.phase === 'done') {
            // The start has been seen: keep the lowest voltage and move on.
            watchRef.current = null;
            setWatchState(null);
            setResults((r) => ({ ...r, crank: w.min }));
            setStep('charge');
          } else {
            watchRef.current = { w, startedAt };
            setWatchState(w);
          }
        }
        const c = collect.current;
        if (c) {
          c.samples.push(s);
          if (s.at - c.samples[0].at >= MEASURE_MS) { collect.current = null; c.done(meanVolts(c.samples)); }
        }
        await new Promise((r) => setTimeout(r, PAUSE_MS));
      }
    })();
    return () => { stop = true; collect.current = null; watchRef.current = null; };
  }, [connected, elm]);

  if (!connected) {
    return <Screen title="Battery test" back><Notice text="Connect to your car to test its battery and charging." /></Screen>;
  }

  const running = (live?.rpm ?? 0) >= RUNNING_RPM;
  const demo = adapter?.kind === 'demo' ? demoCar() : null;

  const measure = (field: 'rest' | 'charging' | 'load', next: Step) => {
    setMeasuring(true);
    collect.current = {
      samples: [],
      done: (v) => {
        setMeasuring(false);
        setResults((r) => ({ ...r, [field]: v }));
        if (next === 'done') finish({ ...results, [field]: v });
        else setStep(next);
      },
    };
  };

  const finish = (r: Results) => {
    setStep('done');
    if (overall(r)) save({ at: Date.now(), ...r });
  };

  const restart = () => { setResults(EMPTY); setWatch(null); setStep('rest'); };

  const liveCard = (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <View>
          <T v="small">Voltage at the port</T>
          <T style={{ fontFamily: F.monoBold, fontSize: 40, lineHeight: 46 }}>{live?.volts != null ? live.volts.toFixed(1) : '—'} V</T>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T v="small">Engine</T>
          <T style={{ fontFamily: F.semibold, marginTop: 6 }}>{live?.rpm == null ? '—' : running ? `Running · ${Math.round(live.rpm)} rpm` : live.rpm > 0 ? 'Starting' : 'Off'}</T>
        </View>
      </Row>
    </Card>
  );

  const demoCard = demo && step !== 'done' && (
    <Card tone="info">
      <T v="small">Demo car only: on a real car you turn the key.</T>
      <Row style={{ marginTop: 8 }}>
        <Button small kind="ghost" label="Engine off" disabled={!running} onPress={() => demo.setEngine(false)} />
        <Button small kind="ghost" label="Start the engine" disabled={running || (live?.rpm ?? 0) > 0} onPress={() => demo.setEngine(true)} />
      </Row>
    </Card>
  );

  const stepNo = { rest: 1, crank: 2, charge: 3, load: 4, done: 4 }[step];

  return (
    <Screen title="Battery test" back>
      {step !== 'done' && <T v="label">Step {stepNo} of 4</T>}
      {step !== 'done' && liveCard}

      {step === 'rest' && (
        <Card>
          <T v="heading">Battery at rest</T>
          <T style={{ marginTop: 6 }}>Engine off, ignition on (dashboard lights lit), lights and heater off.</T>
          <T v="small" style={{ marginTop: 6 }}>Most accurate after the car has stood for an hour or more: just after a drive the battery reads high for a while.</T>
          {running && <Notice text="The engine is running. Turn it off, leaving the ignition on, or skip this step." />}
          <Button style={{ marginTop: 12 }} label={measuring ? 'Measuring…' : 'Measure'} busy={measuring} disabled={running || measuring} onPress={() => measure('rest', 'crank')} />
          <Button kind="ghost" label="Skip" disabled={measuring} onPress={() => setStep('crank')} />
        </Card>
      )}

      {step === 'crank' && (
        <Card>
          <T v="heading">Starting</T>
          {watch == null ? (
            <>
              <T style={{ marginTop: 6 }}>Press Watch, then start the engine. The app keeps the lowest voltage while the starter turns.</T>
              {running && <Notice text="The engine is already running. Turn it off first, or skip this step." />}
              <Button style={{ marginTop: 12 }} label="Watch the start" disabled={running} onPress={() => setWatch(startCrankWatch())} />
              <Button kind="ghost" label="Skip" onPress={() => setStep('charge')} />
            </>
          ) : watch.phase === 'timeout' ? (
            <>
              <Notice tone="danger" text="No start seen in 20 seconds." />
              <Button style={{ marginTop: 12 }} label="Try again" onPress={() => setWatch(startCrankWatch())} />
              <Button kind="ghost" label="Skip" onPress={() => { setWatch(null); setStep('charge'); }} />
            </>
          ) : (
            <>
              <T v="heading" style={{ marginTop: 10, color: C.accent }}>Start the engine now</T>
              <T v="small" style={{ marginTop: 6 }}>Lowest so far: {watch.min != null ? `${watch.min.toFixed(1)} V` : '—'}</T>
              <Button kind="ghost" label="Cancel" onPress={() => setWatch(null)} />
            </>
          )}
        </Card>
      )}

      {step === 'charge' && (
        <Card>
          <T v="heading">Charging at idle</T>
          <T style={{ marginTop: 6 }}>Let the engine idle with the lights and heater off.</T>
          {!running && <Notice text="Start the engine for this step, or skip it." />}
          <Button style={{ marginTop: 12 }} label={measuring ? 'Measuring…' : 'Measure'} busy={measuring} disabled={!running || measuring} onPress={() => measure('charging', 'load')} />
          <Button kind="ghost" label="Skip" disabled={measuring} onPress={() => setStep('load')} />
        </Card>
      )}

      {step === 'load' && (
        <Card>
          <T v="heading">Charging under load</T>
          <T style={{ marginTop: 6 }}>Still idling, turn on the headlights, the heater fan on full and the rear demister. Wait a few seconds, then measure.</T>
          {!running && <Notice text="Start the engine for this step, or finish without it." />}
          <Button style={{ marginTop: 12 }} label={measuring ? 'Measuring…' : 'Measure'} busy={measuring} disabled={!running || measuring} onPress={() => measure('load', 'done')} />
          <Button kind="ghost" label="Finish without it" disabled={measuring} onPress={() => finish(results)} />
        </Card>
      )}

      {step === 'done' && (() => {
        const o = overall(results);
        return (
          <>
            <Card tone="selected">
              <T v="heading" style={{ color: o ? TONE_COLOR[o.tone] : C.text }}>{o ? o.title : 'Nothing measured'}</T>
              {verdicts(results).map((v) => <VerdictRow key={v.title} v={v} />)}
              {o && <T v="small" style={{ marginTop: 6, color: C.muted }}>Saved below. Readings come a few times a second, so the starting figure is a guide.</T>}
            </Card>
            <Notice text="Turn the lights, fan and demister back off." />
            <Button label="Test again" onPress={restart} />
          </>
        );
      })()}

      {demoCard}

      {tests.length > 0 && (
        <>
          <T v="label" style={{ marginTop: 8 }}>Earlier tests</T>
          {tests.map((t) => {
            const o = overall(t);
            return (
              <Row key={t.id} style={{ borderBottomWidth: 1, borderBottomColor: C.border, paddingVertical: 10 }}>
                <View style={{ flex: 1 }}>
                  <T style={{ fontFamily: F.semibold }}>{when(t.at)}</T>
                  <T v="small" style={{ fontFamily: F.mono }}>{summaryLine(t)}</T>
                </View>
                {o && <Chip label={o.tone === 'ok' ? 'Healthy' : o.tone === 'warn' ? 'Watch' : 'Attention'} tone={TONE_CHIP[o.tone]} />}
                <IconButton name="trash" label="Delete this test" color={C.muted} onPress={() => remove(t.id)} />
              </Row>
            );
          })}
        </>
      )}
    </Screen>
  );
}
