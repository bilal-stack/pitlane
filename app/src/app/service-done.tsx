import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { distanceUnit, fromDistance, toDistance } from '../obd/units';
import { formatDate, parseDate, parseWhole } from '../service/serviceMath';
import { useService } from '../state/service';
import { useSettings } from '../state/settings';
import { useTrips } from '../state/trips';
import { Button, Field, Screen, T } from '../ui/components';
import { parseAmount } from '../ui/money';

/** Log work done, for a reminder (`item`) or on its own. */
export default function ServiceDone() {
  const { item: itemId } = useLocalSearchParams<{ item?: string }>();
  const { items, odo, markDone } = useService();
  const { units } = useSettings();
  const { prefs } = useTrips();
  const item = items.find((i) => i.id === itemId) ?? null;
  const [name, setName] = useState(item?.name ?? '');
  const [date, setDate] = useState(() => formatDate(Date.now()));
  const [km, setKm] = useState(odo != null ? String(Math.round(toDistance(odo, units))) : '');
  const [cost, setCost] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = () => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'What was done?';
    const d = parseDate(date);
    if (d == null) e.date = 'Write it as 14/03/2026, and not in the future.';
    const k = km.trim() ? parseWhole(km) : null;
    if (km.trim() && k == null) e.km = 'Enter a whole number.';
    const c = cost.trim() ? parseAmount(cost) : null;
    if (cost.trim() && c == null) e.cost = 'Enter an amount such as 120 or 120.50.';
    setErrors(e);
    if (Object.keys(e).length || d == null) return;
    markDone(item?.id ?? null, name.trim(), { date: d, km: k == null ? null : fromDistance(k, units), cost: c, note: note.trim() });
    router.back();
  };

  return (
    <Screen title={item ? item.name : 'Add a record'} back>
      {!item && <Field label="What was done" value={name} onChange={setName} placeholder="New brake pads" error={errors.name} />}
      <Field label="Date" value={date} onChange={setDate} mono error={errors.date} />
      <Field label={`Odometer (${distanceUnit(units)})`} value={km} onChange={setKm} keyboard="number-pad" mono error={errors.km} hint={item ? 'The next reminder counts from here.' : undefined} />
      <Field label={`Cost (${prefs.currency})`} value={cost} onChange={setCost} keyboard="decimal-pad" mono error={errors.cost} placeholder="Optional" />
      <Field label="Note" value={note} onChange={setNote} placeholder="Garage, parts, anything to remember" />
      <Button label="Save" onPress={save} />
      {item && <T v="small" style={{ textAlign: 'center' }}>Saved to the history, and the reminder starts again.</T>}
    </Screen>
  );
}
