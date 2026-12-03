import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { logFileName, logToCsv, MAX_ROWS, MAX_SENSORS } from '../logs/logMath';
import { PIDS } from '../obd/pids';
import { display } from '../obd/units';
import { useConnection } from '../state/connection';
import { useLogger } from '../state/logger';
import { useSettings } from '../state/settings';
import { formatDuration } from '../trips/tripMath';
import { Button, Card, Notice, Row, Screen, T } from '../ui/components';
import { shareCsv } from '../ui/shareCsv';
import { useNow } from '../ui/useNow';
import { C, F } from '../ui/theme';

const when = (ms: number) => new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function Logger() {
  const now = useNow();
  const { status, info } = useConnection();
  const { units, dashboardTiles } = useSettings();
  const { logs, recording, endReason, start, stop, remove, load } = useLogger();
  const supported = (info?.supported ?? []).filter((p) => PIDS.has(p));
  const [chosen, setChosen] = useState<number[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, tick] = useState(0);

  // Start with the dashboard's sensors, plus revs and speed, once the car's list is known.
  useEffect(() => {
    if (chosen.length || !supported.length) return;
    const pick = [0x0c, 0x0d, ...dashboardTiles].filter((p, i, a) => supported.includes(p) && a.indexOf(p) === i);
    setChosen(pick.slice(0, MAX_SENSORS));
  }, [supported.join(','), dashboardTiles.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  // The elapsed time moves on between rows too.
  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [recording]);

  const toggle = (pid: number) => setChosen((c) => (c.includes(pid) ? c.filter((p) => p !== pid) : c.length < MAX_SENSORS ? [...c, pid] : c));

  const exportLog = async (id: string) => {
    setBusy(id); setError(null);
    try {
      const log = await load(id);
      if (!log) { setError('This log could not be read.'); return; }
      await shareCsv(logFileName(log.startedAt), logToCsv(log));
    } catch {
      setError('Could not export the log.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen title="Data logger" back>
      {recording ? (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row gap={8}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.danger }} />
              <T v="heading">Recording</T>
            </Row>
            <T style={{ fontFamily: F.monoBold, fontSize: 18 }}>{formatDuration((now - recording.startedAt) / 1000)}</T>
          </Row>
          <T v="small" style={{ marginTop: 4 }}>
            {recording.rowCount.toLocaleString('en-US')} rows · {recording.rate.toFixed(1)} a second · stops by itself after {MAX_ROWS / 3600} hours
          </T>
          <View style={{ marginTop: 12 }}>
            {recording.columns.map((c, i) => {
              const def = PIDS.get(c.pid)!;
              const d = display(def, recording.last[i], units);
              return (
                <Row key={c.pid} style={{ justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.border }}>
                  <T>{def.name}</T>
                  <T style={{ fontFamily: F.mono }}>{d.text} {d.unit}</T>
                </Row>
              );
            })}
          </View>
          <Button label="Stop and save" kind="danger" onPress={() => stop()} style={{ marginTop: 14 }} />
        </Card>
      ) : status !== 'connected' ? (
        <Notice text="Connect to your car to record a log." />
      ) : (
        <>
          <T v="small">Reads the sensors you choose about once a second and saves them as a table you can open in a spreadsheet. It keeps going while you use other screens.</T>
          <T v="label">Sensors · {chosen.length} of up to {MAX_SENSORS}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {supported.map((pid) => {
              const on = chosen.includes(pid);
              const full = !on && chosen.length >= MAX_SENSORS;
              return (
                <Pressable key={pid} accessibilityRole="button" accessibilityState={{ selected: on, disabled: full }} onPress={() => toggle(pid)} disabled={full}>
                  <View style={{ paddingHorizontal: 12, height: 32, borderRadius: 16, justifyContent: 'center', backgroundColor: on ? C.accent : C.surface2, opacity: full ? 0.4 : 1 }}>
                    <T style={{ fontFamily: F.semibold, fontSize: 13, color: on ? C.onAccent : C.muted }}>{PIDS.get(pid)!.short}</T>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <Button label="Start recording" onPress={() => start(chosen)} disabled={!chosen.length} />
        </>
      )}

      {endReason === 'lost' && <Notice tone="danger" text="The connection dropped, so the log stopped. What was recorded is saved below." />}
      {endReason === 'full' && <Notice text={`The log reached ${MAX_ROWS / 3600} hours and stopped. It is saved below; start a new one to carry on.`} />}
      {error && <Notice tone="danger" text={error} />}

      <T v="label" style={{ marginTop: 8 }}>Saved logs</T>
      {!logs.length && <T v="small">No logs yet. The newest 20 are kept on this phone.</T>}
      {logs.map((m) => (
        <Card key={m.id}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: F.semibold }}>{when(m.startedAt)}</T>
              <T v="small" style={{ marginTop: 2 }}>
                {formatDuration((m.endedAt - m.startedAt) / 1000)} · {m.rowCount.toLocaleString('en-US')} rows
              </T>
              <T v="small" style={{ marginTop: 2 }} numberOfLines={2}>{m.columns.map((c) => c.short).join(', ')}</T>
            </View>
          </Row>
          {confirm === m.id ? (
            <Row style={{ marginTop: 12 }}>
              <Button label="Delete" kind="danger" small onPress={() => { setConfirm(null); remove(m.id); }} style={{ flex: 1 }} />
              <Button label="Keep" kind="ghost" small onPress={() => setConfirm(null)} style={{ flex: 1 }} />
            </Row>
          ) : (
            <Row style={{ marginTop: 12 }}>
              <Button label="Export CSV" small busy={busy === m.id} onPress={() => exportLog(m.id)} style={{ flex: 1 }} />
              <Button label="Delete" kind="ghost" small onPress={() => setConfirm(m.id)} style={{ flex: 1 }} />
            </Row>
          )}
        </Card>
      ))}
    </Screen>
  );
}
