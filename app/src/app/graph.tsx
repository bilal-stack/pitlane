import { useScreenOn } from '../ui/useScreenOn';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { PIDS } from '../obd/pids';
import { appendPoint, seriesPath, seriesStats, windowOf, type Point } from '../obd/series';
import { display } from '../obd/units';
import { useConnection } from '../state/connection';
import { useSettings } from '../state/settings';
import { useLiveData } from '../state/useLiveData';
import { Card, IconButton, Notice, Row, Screen, Segmented, T } from '../ui/components';
import { C, F } from '../ui/theme';

const SERIES_COLORS = [C.accent, C.info, C.ok, '#C084FC'];
const WINDOWS = [30, 60, 300];
const MAX_SERIES = 4;
const W = 288, H = 200;

// No ads here: it can be watched while driving.
export default function Graph() {
  useScreenOn();
  const params = useLocalSearchParams<{ pids?: string }>();
  const { info, status } = useConnection();
  const { units } = useSettings();
  const supported = (info?.supported ?? []).filter((p) => PIDS.has(p));
  const initial = (params.pids ?? '0c,0d').split(',').map((h) => parseInt(h, 16)).filter((p) => PIDS.has(p));
  const [pids, setPids] = useState<number[]>(initial.slice(0, MAX_SERIES));
  const [win, setWin] = useState(1);
  const [paused, setPaused] = useState(false);
  const [buffer, setBuffer] = useState<{ points: Point[]; seen: number }>({ points: [], seen: 0 });
  const { values, at } = useLiveData(status === 'connected' ? pids : []);

  // One point per finished read cycle, kept for the longest window. Added while rendering (not in
  // an effect), so the new point is drawn in the same pass that received it.
  if (at !== buffer.seen) {
    setBuffer({
      seen: at,
      points: paused || !at ? buffer.points : appendPoint(buffer.points, { t: at, v: { ...values } }, WINDOWS[WINDOWS.length - 1] * 1000),
    });
  }

  const toggle = (pid: number) => setPids((prev) =>
    prev.includes(pid) ? prev.filter((p) => p !== pid) : prev.length >= MAX_SERIES ? prev : [...prev, pid]);

  if (status !== 'connected') return <Screen title="Graph" back><Notice text="Connect to your car to graph live data." /></Screen>;

  const view = windowOf(buffer.points, WINDOWS[win] * 1000);
  const shown = view?.shown ?? [];

  return (
    <Screen title="Graph" back actions={<IconButton name={paused ? 'refresh' : 'pause'} label={paused ? 'Resume' : 'Pause'} onPress={() => setPaused(!paused)} />}>
      <Segmented items={['30 s', '60 s', '5 min']} value={win} onChange={setWin} />
      <Card>
        <Svg width={W} height={H}>
          {[0, 1, 2, 3, 4].map((i) => <Line key={i} x1={0} x2={W} y1={(i * H) / 4} y2={(i * H) / 4} stroke={C.border} strokeDasharray="3 5" />)}
          {view && pids.map((pid, i) => {
            const d = seriesPath(view.shown, pid, view.start, view.end, W, H);
            return d && <Path key={pid} d={d} stroke={SERIES_COLORS[i]} strokeWidth={2.5} fill="none" strokeLinejoin="round" />;
          })}
        </Svg>
        <Row style={{ justifyContent: 'space-between', marginTop: 6 }}>
          <T v="small" style={{ fontFamily: F.mono, fontSize: 11 }}>-{WINDOWS[win] >= 60 ? `${WINDOWS[win] / 60} min` : `${WINDOWS[win]} s`}</T>
          <T v="small" style={{ fontFamily: F.mono, fontSize: 11 }}>{paused ? 'paused' : 'now'}</T>
        </Row>
      </Card>
      {pids.map((pid, i) => {
        const def = PIDS.get(pid)!;
        const { min, avg, max } = seriesStats(shown, pid);
        const stat = (v: number | undefined) => display(def, v, units).text;
        const cur = display(def, values[pid], units);
        return (
          <Card key={pid}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Row gap={8}>
                <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: SERIES_COLORS[i] }} />
                <T style={{ fontFamily: F.semibold }}>{def.name}</T>
              </Row>
              <T style={{ fontFamily: F.monoBold, fontSize: 18 }}>{cur.text} <T v="small" style={{ fontFamily: F.mono }}>{cur.unit}</T></T>
            </Row>
            <Row style={{ marginTop: 8, gap: 24 }}>
              {([['Min', min], ['Avg', avg], ['Max', max]] as const).map(([k, v]) => (
                <View key={k}><T v="small" style={{ fontSize: 11 }}>{k}</T><T style={{ fontFamily: F.mono, fontSize: 13 }}>{stat(v)}</T></View>
              ))}
            </Row>
          </Card>
        );
      })}
      <T v="label">Sensors · up to {MAX_SERIES}</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {supported.map((pid) => {
          const on = pids.includes(pid);
          return (
            <Pressable key={pid} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => toggle(pid)}>
              <View style={{ paddingHorizontal: 12, height: 32, borderRadius: 16, justifyContent: 'center', backgroundColor: on ? C.accent : C.surface2 }}>
                <T style={{ fontFamily: F.semibold, fontSize: 13, color: on ? C.onAccent : C.muted }}>{PIDS.get(pid)!.short}</T>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </Screen>
  );
}
