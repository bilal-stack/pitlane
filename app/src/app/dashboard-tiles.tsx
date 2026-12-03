import { Pressable, View } from 'react-native';
import { PIDS } from '../obd/pids';
import { useConnection } from '../state/connection';
import { DEFAULT_TILES, useSettings } from '../state/settings';
import { Button, Icon, Row, Screen, T } from '../ui/components';
import { C, F } from '../ui/theme';

const MAX = 6;
/** Speed, RPM and load already have their own places on the dashboard. */
const FIXED = [0x0c, 0x0d, 0x04];

export default function DashboardTiles() {
  const { info } = useConnection();
  const { dashboardTiles: tiles, update } = useSettings();
  const pool = (info?.supported.length ? info.supported : [...PIDS.keys()]).filter((p) => PIDS.has(p) && !FIXED.includes(p));
  const set = (next: number[]) => update({ dashboardTiles: next });
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= tiles.length) return;
    const next = [...tiles];
    [next[i], next[j]] = [next[j], next[i]];
    set(next);
  };

  return (
    <Screen title="Dashboard gauges" back>
      <T v="label">Shown · {tiles.length} of {MAX}</T>
      {tiles.map((pid, i) => (
        <Row key={pid} style={{ borderBottomWidth: 1, borderBottomColor: C.border, paddingVertical: 8 }}>
          <T style={{ flex: 1 }}>{PIDS.get(pid)?.name ?? pid}</T>
          <Arrow label="Move up" up disabled={i === 0} onPress={() => move(i, -1)} />
          <Arrow label="Move down" disabled={i === tiles.length - 1} onPress={() => move(i, 1)} />
          <Button label="Remove" small kind="dangerGhost" onPress={() => set(tiles.filter((p) => p !== pid))} />
        </Row>
      ))}
      <T v="label" style={{ marginTop: 8 }}>{tiles.length >= MAX ? 'Remove one to add another' : info ? 'Your car reports' : 'Sensors'}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {pool.filter((p) => !tiles.includes(p)).map((pid) => (
          <Pressable key={pid} accessibilityRole="button" accessibilityState={{ disabled: tiles.length >= MAX }} disabled={tiles.length >= MAX} onPress={() => set([...tiles, pid])}>
            <View style={{ paddingHorizontal: 12, height: 32, borderRadius: 16, justifyContent: 'center', backgroundColor: C.surface2, opacity: tiles.length >= MAX ? 0.4 : 1 }}>
              <T style={{ fontFamily: F.semibold, fontSize: 13, color: C.muted }}>+ {PIDS.get(pid)!.short}</T>
            </View>
          </Pressable>
        ))}
      </View>
      <Button label="Back to the default six" kind="ghost" onPress={() => set(DEFAULT_TILES)} />
    </Screen>
  );
}

function Arrow({ label, up, disabled, onPress }: { label: string; up?: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} hitSlop={6} style={{ padding: 6, opacity: disabled ? 0.25 : 1, transform: [{ rotate: up ? '-90deg' : '90deg' }] }}>
      <Icon name="right" color={C.text} />
    </Pressable>
  );
}
