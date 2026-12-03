import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Switch, View } from 'react-native';
import { checkOrder, fillTime, parseLitres } from '../fuel/fuelMath';
import { distanceUnit, fromDistance, toDistance } from '../obd/units';
import { formatDate, parseDate, parseWhole } from '../service/serviceMath';
import { useFuel } from '../state/fuel';
import { useService } from '../state/service';
import { useSettings } from '../state/settings';
import { useTrips } from '../state/trips';
import { Button, Field, Notice, Row, Screen, T } from '../ui/components';
import { parseAmount } from '../ui/money';
import { C, F } from '../ui/theme';

function Toggle({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <View style={{ flex: 1 }}>
        <T style={{ fontFamily: F.semibold }}>{label}</T>
        <T v="small">{hint}</T>
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: C.accent, false: C.surface2 }} thumbColor={C.text} />
    </Row>
  );
}

/** Add or change one fill-up. */
export default function FuelFill() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { fills, saveFill, removeFill } = useFuel();
  const { odo, addReading } = useService();
  const { prefs } = useTrips();
  const { units } = useSettings();
  const existing = fills.find((f) => f.id === id);
  const du = distanceUnit(units);
  const [date, setDate] = useState(() => formatDate(existing?.at ?? Date.now()));
  const [km, setKm] = useState(() => {
    const v = existing?.odoKm ?? odo;
    return v == null ? '' : String(Math.round(toDistance(v, units)));
  });
  const [litres, setLitres] = useState(existing ? String(existing.litres) : '');
  const [total, setTotal] = useState(existing?.total != null ? String(existing.total) : '');
  const [full, setFull] = useState(existing?.full ?? true);
  const [missed, setMissed] = useState(existing?.missed ?? false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = () => {
    const e: Record<string, string> = {};
    const at = parseDate(date);
    if (at == null) e.date = 'Write it as 14/03/2026, and not in the future.';
    const odoTyped = parseWhole(km);
    if (odoTyped == null || odoTyped === 0) e.km = 'Type the number on the dashboard, digits only.';
    const l = parseLitres(litres);
    if (l == null) e.litres = 'Type the litres from the pump, such as 42.5.';
    const paid = total.trim() ? parseAmount(total) : null;
    if (total.trim() && paid == null) e.total = 'Type the amount paid, such as 75.40, or leave it empty.';
    if (Object.keys(e).length) return setErrors(e);
    const odoKm = fromDistance(odoTyped!, units);
    const when = fillTime(at!, existing?.at ?? null, Date.now());
    const order = checkOrder({ id: existing?.id ?? '', at: when, odoKm }, fills);
    if (order) return setErrors({ km: order });
    setErrors({});
    saveFill({ id: existing?.id, at: when, odoKm, litres: l!, total: paid, full, missed, note: existing?.note });
    // Today's reading is the newest the app knows: it updates the odometer estimate too.
    if (!existing && formatDate(when) === formatDate(Date.now()) && (odo == null || odoKm > odo)) addReading(odoKm);
    router.back();
  };

  return (
    <Screen title={existing ? 'Change fill-up' : 'New fill-up'} back>
      <Field label="Date" value={date} onChange={setDate} mono error={errors.date} placeholder="14/03/2026" />
      <Field label={`Odometer (${du})`} value={km} onChange={setKm} keyboard="number-pad" mono error={errors.km} placeholder="84 250" />
      <Field label="Litres" value={litres} onChange={setLitres} keyboard="decimal-pad" mono error={errors.litres} placeholder="42.5" />
      <Field label={`Paid (${prefs.currency})`} value={total} onChange={setTotal} keyboard="decimal-pad" mono error={errors.total} placeholder="75.40" hint="Optional. The price per litre is worked out from it." />
      <Toggle label="Filled to the brim" hint="Consumption is measured from one full tank to the next." value={full} onChange={setFull} />
      <Toggle label="I missed one before this" hint="A fill-up since the last one here was not logged." value={missed} onChange={setMissed} />
      {Object.keys(errors).length > 0 && <Notice tone="danger" text="Check the fields marked in red." />}
      <Button label="Save" onPress={save} />
      {existing && <Button label="Delete fill-up" kind="dangerGhost" onPress={() => { removeFill(existing.id); router.back(); }} />}
    </Screen>
  );
}
