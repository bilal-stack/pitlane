import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { distanceUnit, fromDistance, toDistance } from '../obd/units';
import { formatDate, parseDate, parseWhole, PRESETS } from '../service/serviceMath';
import { useService } from '../state/service';
import { useSettings } from '../state/settings';
import { Button, Field, Notice, Screen, T } from '../ui/components';
import { C, F } from '../ui/theme';

/** Add or edit a reminder. */
export default function ServiceItemScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { items, saveItem, removeItem } = useService();
  const { units } = useSettings();
  const existing = items.find((i) => i.id === id);
  const show = (km: number | null) => (km == null ? '' : String(Math.round(toDistance(km, units))));
  const [name, setName] = useState(existing?.name ?? '');
  const [everyKm, setEveryKm] = useState(show(existing?.everyKm ?? null));
  const [everyMonths, setEveryMonths] = useState(existing?.everyMonths != null ? String(existing.everyMonths) : '');
  const [lastKm, setLastKm] = useState(show(existing?.lastKm ?? null));
  const [lastDate, setLastDate] = useState(existing?.lastDate != null ? formatDate(existing.lastDate) : '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const u = distanceUnit(units);

  const pick = (p: (typeof PRESETS)[number]) => {
    setName(p.name);
    setEveryKm(show(p.everyKm));
    setEveryMonths(p.everyMonths != null ? String(p.everyMonths) : '');
  };

  const save = () => {
    const e: Record<string, string> = {};
    const num = (t: string, key: string, max: number) => {
      if (!t.trim()) return null;
      const v = parseWhole(t);
      if (v == null || v === 0 || v > max) { e[key] = 'Enter a whole number.'; return null; }
      return v;
    };
    if (!name.trim()) e.name = 'Give it a name.';
    const ek = num(everyKm, 'everyKm', 1_000_000);
    const em = num(everyMonths, 'everyMonths', 240);
    const lk = lastKm.trim() ? parseWhole(lastKm) : null;
    if (lastKm.trim() && lk == null) e.lastKm = 'Enter a whole number.';
    const ld = lastDate.trim() ? parseDate(lastDate) : null;
    if (lastDate.trim() && ld == null) e.lastDate = 'Write it as 14/03/2026, and not in the future.';
    if (!e.everyKm && !e.everyMonths && ek == null && em == null) e.everyKm = 'Set a distance, a number of months, or both.';
    setErrors(e);
    if (Object.keys(e).length) return;
    saveItem({
      id: existing?.id, name: name.trim(),
      everyKm: ek == null ? null : fromDistance(ek, units), everyMonths: em,
      lastKm: lk == null ? null : fromDistance(lk, units), lastDate: ld,
    });
    router.back();
  };

  return (
    <Screen title={existing ? 'Edit reminder' : 'New reminder'} back>
      {!existing && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {PRESETS.map((p) => (
            <Pressable key={p.name} accessibilityRole="button" onPress={() => pick(p)}>
              <View style={{ paddingHorizontal: 12, height: 32, borderRadius: 16, justifyContent: 'center', backgroundColor: name === p.name ? C.accent : C.surface2 }}>
                <T style={{ fontFamily: F.semibold, fontSize: 13, color: name === p.name ? C.onAccent : C.muted }}>{p.name}</T>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      )}
      <Field label="Name" value={name} onChange={setName} placeholder="Oil and filter" error={errors.name} />
      <T v="label" style={{ marginTop: 4 }}>Every</T>
      <Field label={`Distance (${u})`} value={everyKm} onChange={setEveryKm} keyboard="number-pad" mono error={errors.everyKm} placeholder="15 000" />
      <Field label="Months" value={everyMonths} onChange={setEveryMonths} keyboard="number-pad" mono error={errors.everyMonths} placeholder="12" hint="Whichever comes first." />
      <T v="label" style={{ marginTop: 4 }}>Last done</T>
      <Field label={`At (${u})`} value={lastKm} onChange={setLastKm} keyboard="number-pad" mono error={errors.lastKm} placeholder="Odometer then" />
      <Field label="On" value={lastDate} onChange={setLastDate} mono error={errors.lastDate} placeholder="14/03/2026" />
      {Object.keys(errors).length > 0 && <Notice tone="danger" text="Check the fields marked in red." />}
      <Button label="Save" onPress={save} />
      {existing && <Button label="Mark as done now" kind="ghost" onPress={() => router.replace({ pathname: '/service-done', params: { item: existing.id } })} />}
      {existing && <Button label="Delete reminder" kind="dangerGhost" onPress={() => { removeItem(existing.id); router.back(); }} />}
    </Screen>
  );
}
