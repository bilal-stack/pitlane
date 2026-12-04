import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { fillTime } from '../fuel/fuelMath';
import { CATEGORY_NAMES, EXPENSE_CATEGORIES, type ExpenseCategory } from '../costs/costMath';
import { formatDate, parseDate } from '../service/serviceMath';
import { useCosts } from '../state/costs';
import { useTrips } from '../state/trips';
import { Button, Field, Notice, Screen, T } from '../ui/components';
import { parseAmount } from '../ui/money';
import { C, F } from '../ui/theme';

/** Add or change one expense that is not fuel or a service: insurance, tax, parking… */
export default function CostItem() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { expenses, saveExpense, removeExpense } = useCosts();
  const { prefs } = useTrips();
  const existing = expenses.find((e) => e.id === id);
  const [category, setCategory] = useState<ExpenseCategory>(existing?.category ?? 'insurance');
  const [date, setDate] = useState(() => formatDate(existing?.at ?? Date.now()));
  const [amount, setAmount] = useState(existing ? String(existing.amount) : '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = () => {
    const e: Record<string, string> = {};
    const at = parseDate(date);
    if (at == null) e.date = 'Write it as 14/03/2026, and not in the future.';
    const a = parseAmount(amount);
    if (a == null || a === 0) e.amount = 'Type the amount, such as 45.90.';
    if (Object.keys(e).length) return setErrors(e);
    const when = fillTime(at!, existing?.at ?? null, Date.now());
    saveExpense({ id: existing?.id, at: when, category, amount: a!, note: note.trim().slice(0, 80) });
    router.back();
  };

  return (
    <Screen title={existing ? 'Change expense' : 'New expense'} back>
      <T v="label">What for</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {EXPENSE_CATEGORIES.map((c) => (
          <Pressable
            key={c}
            accessibilityRole="radio"
            accessibilityState={{ selected: c === category }}
            onPress={() => setCategory(c)}
            style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: c === category ? C.accent : C.border, backgroundColor: c === category ? C.accent : C.surface }}
          >
            <T style={{ fontFamily: F.semibold, color: c === category ? C.onAccent : C.text }}>{CATEGORY_NAMES[c]}</T>
          </Pressable>
        ))}
      </View>
      <Field label={`Amount (${prefs.currency})`} value={amount} onChange={setAmount} keyboard="decimal-pad" mono error={errors.amount} placeholder="45.90" />
      <Field label="Date" value={date} onChange={setDate} mono error={errors.date} placeholder="14/03/2026" />
      <Field label="Note" value={note} onChange={setNote} placeholder="Optional, such as the insurer" />
      <T v="small">Fill-ups come from the fuel log and services from the service log, so they are not added here.</T>
      {Object.keys(errors).length > 0 && <Notice tone="danger" text="Check the fields marked in red." />}
      <Button label="Save" onPress={save} />
      {existing && <Button label="Delete expense" kind="dangerGhost" onPress={() => { removeExpense(existing.id); router.back(); }} />}
    </Screen>
  );
}
