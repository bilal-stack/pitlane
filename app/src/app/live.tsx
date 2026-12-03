import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { PIDS, type Category } from '../obd/pids';
import { display } from '../obd/units';
import { useConnection } from '../state/connection';
import { useSettings } from '../state/settings';
import { useLiveData } from '../state/useLiveData';
import { Chip, Row, Screen, Sparkline, T } from '../ui/components';
import { C, F } from '../ui/theme';

const FILTERS: [string, Category | null][] = [['All', null], ['Engine', 'engine'], ['Fuel', 'fuel'], ['Air', 'air'], ['O2', 'o2'], ['Power', 'power']];

export default function LiveData() {
  const { info, status } = useConnection();
  const { units } = useSettings();
  const [filter, setFilter] = useState(0);
  const supported = (info?.supported ?? []).filter((p) => PIDS.has(p));
  const cat = FILTERS[filter][1];
  const pids = supported.filter((p) => !cat || PIDS.get(p)!.category === cat);
  const { values, history } = useLiveData(status === 'connected' ? pids : []);

  return (
    <Screen title="Live data" back>
      <T v="small">{status === 'connected' ? `${supported.length} sensors supported by this car` : 'Not connected'}</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {FILTERS.map(([label], i) => (
          <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: i === filter }} onPress={() => setFilter(i)}>
            <View style={{ paddingHorizontal: 14, height: 32, borderRadius: 16, justifyContent: 'center', backgroundColor: i === filter ? C.accent : C.surface2 }}>
              <T style={{ fontFamily: F.semibold, fontSize: 13, color: i === filter ? C.onAccent : C.muted }}>{label}</T>
            </View>
          </Pressable>
        ))}
      </ScrollView>
      {pids.map((pid) => {
        const def = PIDS.get(pid)!;
        return (
          <Pressable key={pid} accessibilityRole="button" accessibilityLabel={`Graph ${def.name}`} onPress={() => router.push({ pathname: '/graph', params: { pids: pid.toString(16) } })}>
          <Row style={{ borderBottomWidth: 1, borderBottomColor: C.border, paddingVertical: 12 }}>
            <T style={{ flex: 1, fontSize: 14 }} numberOfLines={2}>{def.name}</T>
            <Sparkline data={history[pid] ?? []} width={56} height={20} color={C.muted} />
            <T style={{ fontFamily: F.monoBold, fontSize: 16, width: 72, textAlign: 'right' }}>{display(def, values[pid], units).text}</T>
            <T v="small" style={{ fontFamily: F.mono, fontSize: 11, width: 40 }}>{display(def, values[pid], units).unit}</T>
          </Row>
          </Pressable>
        );
      })}
      {status === 'connected' && pids.length === 0 && <Chip label="No sensors in this group" />}
    </Screen>
  );
}
