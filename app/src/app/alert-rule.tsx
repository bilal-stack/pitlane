import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { describeRule, limitText, parseLimit, type AlertOp } from '../alerts/alertMath';
import { PIDS } from '../obd/pids';
import { unitFor } from '../obd/units';
import { useAlerts } from '../state/alerts';
import { useConnection } from '../state/connection';
import { useSettings } from '../state/settings';
import { Button, Field, Notice, Screen, Segmented, T } from '../ui/components';
import { C, F } from '../ui/theme';

const OPS: AlertOp[] = ['above', 'below'];

/** Make or change one alert: a sensor, above or below, and a limit in the chosen units. */
export default function AlertRuleScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { rules, saveRule, removeRule } = useAlerts();
  const { info } = useConnection();
  const { units } = useSettings();
  const existing = rules.find((r) => r.id === id);
  // The car's own sensors when connected; every sensor the app knows otherwise.
  const choices = (info?.supported.length ? info.supported : [...PIDS.keys()]).filter((p) => PIDS.has(p));
  const [pid, setPid] = useState<number | null>(existing?.pid ?? null);
  const [op, setOp] = useState<AlertOp>(existing?.op ?? 'above');
  const [limit, setLimit] = useState(existing && PIDS.get(existing.pid) ? limitText(PIDS.get(existing.pid)!, existing.value, units) : '');
  const [error, setError] = useState<string | null>(null);
  const def = pid == null ? undefined : PIDS.get(pid);

  const save = () => {
    if (!def) return setError('Choose a sensor.');
    const r = parseLimit(def, limit, units);
    if ('error' in r) return setError(r.error);
    if (!saveRule({ id: existing?.id, pid: def.pid, op, value: r.value, enabled: existing?.enabled ?? true })) {
      return setError('You have as many alerts as the app watches. Delete one first.');
    }
    router.back();
  };

  return (
    <Screen title={existing ? 'Change alert' : 'New alert'} back>
      <T v="label">Sensor</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {choices.map((p) => {
          const on = p === pid;
          return (
            <Pressable key={p} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { setPid(p); setError(null); }}>
              <View style={{ paddingHorizontal: 12, height: 32, borderRadius: 16, justifyContent: 'center', backgroundColor: on ? C.accent : C.surface2 }}>
                <T style={{ fontFamily: F.semibold, fontSize: 13, color: on ? C.onAccent : C.muted }}>{PIDS.get(p)!.short}</T>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
      {def && <T v="small">{def.name}</T>}
      <T v="label" style={{ marginTop: 4 }}>Alert when it goes</T>
      <Segmented items={['Above', 'Below']} value={OPS.indexOf(op)} onChange={(i) => setOp(OPS[i])} />
      <Field
        label={def ? `Limit (${unitFor(def, units)})` : 'Limit'}
        value={limit}
        onChange={(t) => { setLimit(t); setError(null); }}
        keyboard="decimal-pad"
        mono
        placeholder="105"
      />
      {def && !error && limit.trim() !== '' && 'value' in parseLimit(def, limit, units) && (
        <T v="small">{describeRule({ pid: def.pid, op, value: (parseLimit(def, limit, units) as { value: number }).value }, units)}</T>
      )}
      {error && <Notice tone="danger" text={error} />}
      <Button label="Save" onPress={save} />
      {existing && <Button label="Delete alert" kind="dangerGhost" onPress={() => { removeRule(existing.id); router.back(); }} />}
    </Screen>
  );
}
