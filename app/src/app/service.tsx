import { router } from 'expo-router';
import { useState } from 'react';
import { Switch, View } from 'react-native';
import { askToNotify, NOTIFY_SUPPORTED } from '../notify/notify';
import { distanceUnit, fromDistance, toDistance } from '../obd/units';
import { byUrgency, formatDate, parseWhole, type Due } from '../service/serviceMath';
import { useGarage } from '../state/garage';
import { useService } from '../state/service';
import { useSettings } from '../state/settings';
import { useTrips } from '../state/trips';
import { Button, Card, Chip, Field, Row, Screen, T } from '../ui/components';
import { money } from '../ui/money';
import { C, F } from '../ui/theme';
import { useNow } from '../ui/useNow';

export default function Service() {
  const { items, records, odo, addReading, removeRecord } = useService();
  const { current } = useGarage();
  const { units, serviceReminders, update } = useSettings();
  const [notifyError, setNotifyError] = useState<string | null>(null);
  const setNotify = async (on: boolean) => {
    setNotifyError(null);
    if (!on) return update({ serviceReminders: false });
    if (await askToNotify()) update({ serviceReminders: true });
    else setNotifyError('Notifications are blocked for Pitlane. Allow them in the phone’s settings, then try again.');
  };
  const { prefs } = useTrips();
  const now = useNow(60_000);
  const [editingOdo, setEditingOdo] = useState(false);
  const [odoText, setOdoText] = useState('');
  const [odoError, setOdoError] = useState<string | null>(null);
  const dist = (km: number) => `${Math.round(toDistance(km, units)).toLocaleString('en-US')} ${distanceUnit(units)}`;
  const list = byUrgency(items, odo, now);

  const saveOdo = () => {
    const v = parseWhole(odoText);
    if (v == null) return setOdoError('Type the number on the dashboard, digits only.');
    const km = fromDistance(v, units);
    if (odo != null && km < odo - 50) return setOdoError(`That is less than the ${dist(odo)} already known. Check the number.`);
    addReading(km);
    setEditingOdo(false);
    setOdoError(null);
  };

  return (
    <Screen title="Service" back>
      {current && <T v="small">{current.name}</T>}
      <Card>
        <T v="label">Odometer</T>
        {editingOdo ? (
          <View style={{ gap: 12, marginTop: 8 }}>
            <Field label={`Reading (${distanceUnit(units)})`} value={odoText} onChange={setOdoText} keyboard="number-pad" mono error={odoError} placeholder="e.g. 84 250" />
            <Row><Button label="Save" small onPress={saveOdo} /><Button label="Cancel" small kind="ghost" onPress={() => { setEditingOdo(false); setOdoError(null); }} /></Row>
          </View>
        ) : (
          <Row style={{ justifyContent: 'space-between', marginTop: 6 }}>
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: F.monoBold, fontSize: 28 }}>{odo == null ? '—' : dist(odo)}</T>
              <T v="small">{odo == null ? 'Enter the reading from the dashboard. Recorded trips are added to it.' : 'Last reading plus the trips recorded since.'}</T>
            </View>
            <Button label={odo == null ? 'Enter' : 'Update'} small kind="ghost" onPress={() => { setOdoText(''); setEditingOdo(true); }} />
          </Row>
        )}
      </Card>

      <Row style={{ justifyContent: 'space-between' }}>
        <T v="label">Reminders</T>
      </Row>
      {NOTIFY_SUPPORTED && list.length > 0 && (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: F.semibold }}>Notify me</T>
              <T v="small">A notification when a job is due soon and when it is due: by date, even with the app closed, and by distance after a trip.</T>
            </View>
            <Switch accessibilityLabel="Notify me about service" value={serviceReminders} onValueChange={setNotify} trackColor={{ true: C.accent, false: C.surface2 }} thumbColor={C.text} />
          </Row>
          {notifyError && <T v="small" style={{ marginTop: 8, color: C.danger }}>{notifyError}</T>}
        </Card>
      )}
      {list.length === 0 && <Card><T>No reminders yet. Add the jobs your car’s service book lists, such as an oil change every 15,000 km or 12 months.</T></Card>}
      {list.map(({ item, due }) => (
        <Card key={item.id} onPress={() => router.push({ pathname: '/service-item', params: { id: item.id } })}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T style={{ fontFamily: F.semibold, flex: 1 }}>{item.name}</T>
            <DueChip due={due} />
          </Row>
          <T v="small" style={{ marginTop: 4 }}>{dueText(due, dist)}</T>
        </Card>
      ))}
      <Button label="Add a reminder" kind="ghost" onPress={() => router.push('/service-item')} />

      <T v="label" style={{ marginTop: 8 }}>History</T>
      {records.length === 0 && <T v="small">Work done on the car appears here.</T>}
      {records.map((r) => (
        <Row key={r.id} style={{ borderBottomWidth: 1, borderBottomColor: C.border, paddingVertical: 10, alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: F.semibold }}>{r.name}</T>
            <T v="small">{[formatDate(r.date), r.km != null ? dist(r.km) : null, r.note || null].filter(Boolean).join(' · ')}</T>
          </View>
          {r.cost != null && <T style={{ fontFamily: F.mono }}>{money(r.cost, prefs.currency)}</T>}
          <Button label="Delete" small kind="dangerGhost" onPress={() => removeRecord(r.id)} />
        </Row>
      ))}
      <Button label="Add a record" kind="ghost" onPress={() => router.push('/service-done')} />
    </Screen>
  );
}

function DueChip({ due }: { due: Due }) {
  if (due.state === 'due') return <Chip label="Due" tone="danger" dot />;
  if (due.state === 'soon') return <Chip label="Soon" tone="accent" dot />;
  if (due.state === 'ok') return <Chip label="OK" tone="ok" />;
  return <Chip label="Set last done" />;
}

function dueText(due: Due, dist: (km: number) => string): string {
  const parts: string[] = [];
  if (due.kmLeft != null) parts.push(due.kmLeft <= 0 ? `${dist(-due.kmLeft)} overdue` : `in ${dist(due.kmLeft)}`);
  if (due.daysLeft != null) {
    const d = due.daysLeft;
    parts.push(d <= 0 ? (d === 0 ? 'due today' : `${-d} day${d === -1 ? '' : 's'} overdue`) : d < 60 ? `in ${d} day${d === 1 ? '' : 's'}` : `in ${Math.round(d / 30.4)} months`);
  }
  return parts.length ? parts.join(' or ') : 'Tap to say when it was last done.';
}
