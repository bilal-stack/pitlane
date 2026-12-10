import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { CUSTOM_MODES, EXAMPLES, formatCustom, normalise, validate, type CustomMode, type Reading, type SensorDraft, type SensorErrors } from '../custom/customSensor';
import { compile, type Compiled } from '../custom/formula';
import { useConnection } from '../state/connection';
import { useCustomSensors } from '../state/customSensors';
import { Button, Card, Field, Screen, Segmented, T } from '../ui/components';
import { C, F } from '../ui/theme';

const MODE_NAMES: Record<CustomMode, string> = { '01': '01 standard', '21': '21', '22': '22 maker' };
const hex = (bytes: number[]) => bytes.map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');

/** Add, test or edit one custom sensor. */
export default function CustomSensorForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { sensors, save, remove } = useCustomSensors();
  const { elm, status } = useConnection();
  const existing = sensors.find((s) => s.id === id);
  const [d, setD] = useState<SensorDraft>(existing ?? { name: '', mode: '22', pid: '', header: '', formula: '', unit: '' });
  const [errors, setErrors] = useState<SensorErrors>({});
  const [test, setTest] = useState<{ busy: boolean; result: Reading | null }>({ busy: false, result: null });
  const set = (patch: Partial<SensorDraft>) => { setD((x) => ({ ...x, ...patch })); setTest({ busy: false, result: null }); };

  const onTest = async () => {
    const e = validate(d);
    setErrors(e);
    if (Object.keys(e).length || !elm) return;
    setTest({ busy: true, result: null });
    const n = normalise(d);
    const [r] = await elm.readCustom([{ sensor: { ...n, id: 'test' }, formula: compile(n.formula) as Compiled }]).catch(() => [{ kind: 'none', reason: 'The adapter did not answer.' } as Reading]);
    setTest({ busy: false, result: r });
  };

  const onSave = () => {
    const e = validate(d);
    setErrors(e);
    if (Object.keys(e).length) return;
    if (save(d, existing?.id)) router.back();
  };

  return (
    <Screen title={existing ? 'Edit sensor' : 'New custom sensor'} back>
      {!existing && (
        <View style={{ gap: 6 }}>
          <T v="label">Examples</T>
          {EXAMPLES.map((x) => (
            <Pressable key={x.name} accessibilityRole="button" onPress={() => set(x)}>
              <T v="small" style={{ color: C.accent }}>{x.name}: {x.mode} {x.pid}, {x.formula}</T>
            </Pressable>
          ))}
        </View>
      )}
      <Field label="Name" value={d.name} onChange={(name) => set({ name })} placeholder="e.g. Gearbox oil temperature" error={errors.name} />
      <View style={{ gap: 6 }}>
        <T v="label">Mode</T>
        <Segmented items={CUSTOM_MODES.map((m) => MODE_NAMES[m])} value={CUSTOM_MODES.indexOf(d.mode)} onChange={(i) => set({ mode: CUSTOM_MODES[i] })} />
        <T v="small">22 is what most makers use for their own readings since about 2008. 21 is for some older Toyota, Kia and Hyundai models.</T>
      </View>
      <Field label="Code (PID)" value={d.pid} onChange={(pid) => set({ pid })} placeholder={d.mode === '22' ? 'e.g. 1940' : 'e.g. 5C'} mono error={errors.pid} />
      <Field label="ECU address (optional)" value={d.header} onChange={(header) => set({ header })} placeholder="e.g. 7E1" mono error={errors.header}
        hint="Which computer to ask: often 7E0 for the engine and 7E1 for the gearbox. Empty asks every one." />
      <Field label="Formula" value={d.formula} onChange={(formula) => set({ formula })} placeholder="e.g. (A*256+B)/4" mono error={errors.formula}
        hint="A, B, C… are the answer's bytes. + - * / and brackets, signed(A), bit(A, 3)." />
      <Field label="Unit (optional)" value={d.unit} onChange={(unit) => set({ unit })} placeholder="e.g. °C" error={errors.unit} />

      {status === 'connected' && (
        <Card>
          <Button label="Test it now" kind="ghost" busy={test.busy} onPress={onTest} />
          {test.result?.kind === 'value' && (
            <View style={{ marginTop: 10 }}>
              <T style={{ fontFamily: F.monoBold, fontSize: 28 }}>{formatCustom(test.result.value)} <T v="small">{d.unit}</T></T>
              <T v="small" style={{ fontFamily: F.mono }}>Answer bytes: {hex(test.result.bytes) || 'none'}</T>
            </View>
          )}
          {test.result && test.result.kind !== 'value' && <T v="small" style={{ marginTop: 10, color: test.result.kind === 'refused' ? C.danger : C.muted }}>{test.result.reason}</T>}
        </Card>
      )}

      <Button label="Save" onPress={onSave} />
      {existing && <Button label="Delete sensor" kind="dangerGhost" onPress={() => { remove(existing.id); router.back(); }} />}
    </Screen>
  );
}
