import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Switch, TextInput, View } from 'react-native';
import { BACKGROUND_SUPPORTED } from '../../../modules/trip-service';
import { askToNotify } from '../../notify/notify';
import { useConnection } from '../../state/connection';
import { useTrips } from '../../state/trips';
import { distanceUnit, economyText, economyUnit, speedUnit, toDistance, toSpeed } from '../../obd/units';
import { useSettings } from '../../state/settings';
import { monthTotals, type Trip } from '../../trips/store';
import { averageScore, drivingStyle } from '../../trips/drivingStyle';
import { formatDuration } from '../../trips/tripMath';
import { Button, Card, Chip, Icon, Notice, Row, Screen, Segmented, Sparkline, T } from '../../ui/components';
import { money, parsePrice } from '../../ui/money';
import { C, F } from '../../ui/theme';
import { useNow } from '../../ui/useNow';

const dayLabel = (ms: number) => {
  const d = new Date(ms), today = new Date();
  const y = new Date(); y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
};
const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export default function Trips() {
  const { status, adapter } = useConnection();
  const { trips, prefs, recording, start, stop, setPrefs } = useTrips();
  const { units, backgroundTrips, update } = useSettings();
  // The demo car records with the app open: it has no Bluetooth link to keep alive.
  const background = BACKGROUND_SUPPORTED && backgroundTrips && adapter?.kind !== 'demo';
  // The notification that shows a trip is recording needs permission on Android 13 and later.
  // Asked when it is first useful, from a tap; recording works without it.
  const askOnce = () => { if (background) askToNotify().catch(() => undefined); };
  const now = useNow();
  const du = distanceUnit(units);
  const [note, setNote] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [price, setPrice] = useState(prefs.pricePerLitre?.toString() ?? '');
  const month = monthTotals(trips);
  // Worked out from each trip's samples, so trips recorded before scoring existed get one too.
  const scores = useMemo(() => new Map(trips.map((t) => [t.id, drivingStyle(t.samples, t.stats).score])), [trips]);
  const monthScore = averageScore(month.trips.map((t) => ({ score: scores.get(t.id) ?? null, km: t.stats.distanceKm })));

  const onStop = async () => {
    const saved = await stop();
    setNote(saved ? null : 'That trip was under a minute, so it was not saved.');
    if (saved) router.push({ pathname: '/trip/[id]', params: { id: saved.id } });
  };

  // Group by day, newest first.
  const groups: [string, Trip[]][] = [];
  for (const t of trips) {
    const label = dayLabel(t.startedAt);
    const g = groups.find(([l]) => l === label);
    if (g) g[1].push(t); else groups.push([label, [t]]);
  }

  return (
    <Screen title="Trips">
      {recording ? (
        <Card tone="selected">
          <Row style={{ justifyContent: 'space-between' }}>
            <Chip dot tone="danger" label="Recording" />
            <T v="small">{formatDuration((now - recording.startedAt) / 1000)}</T>
          </Row>
          <Row style={{ marginTop: 12, justifyContent: 'space-between' }}>
            <Stat value={toDistance(recording.stats.distanceKm, units).toFixed(1)} unit={du} />
            <Stat value={recording.lastSpeed == null ? '—' : String(Math.round(toSpeed(recording.lastSpeed, units)))} unit={`${speedUnit(units)} now`} />
            <Stat value={recording.stats.litres == null ? '—' : recording.stats.litres.toFixed(2)} unit="litres" />
          </Row>
          {recording.auto && <T v="small" style={{ marginTop: 10 }}>Started by itself. It stops half a minute after the engine is switched off.</T>}
          <Button label="Stop and save" kind="danger" onPress={onStop} style={{ marginTop: 14 }} />
          <T v="small" style={{ marginTop: 8 }}>{background
            ? 'It keeps recording with the screen off or another app open. A notification shows it is running.'
            : 'Keep the app open: the phone pauses it in the background. The screen stays on while recording.'}</T>
        </Card>
      ) : status === 'connected' ? (
        <>
          <Button label="Start recording a trip" onPress={() => { setNote(null); askOnce(); start(); }} />
          {prefs.autoTrips && <T v="small">Automatic trips are on: a trip starts by itself when the car moves off.</T>}
        </>
      ) : (
        <Notice text="Connect to your car to record a trip." />
      )}
      {note && <Notice text={note} />}

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: F.semibold }}>Record trips automatically</T>
            <T v="small">{background
              ? 'Starts when the car moves off and stops when the engine is switched off, while connected, even with the screen off.'
              : 'Starts when the car moves off and stops when the engine is switched off, while the app is open and connected.'}</T>
          </View>
          <Switch accessibilityLabel="Record trips automatically" value={prefs.autoTrips} onValueChange={(v) => { if (v) askOnce(); setPrefs({ ...prefs, autoTrips: v }); }} trackColor={{ true: C.accent, false: C.surface2 }} thumbColor={C.text} />
        </Row>
        {BACKGROUND_SUPPORTED && (
          <Row style={{ justifyContent: 'space-between', marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.border }}>
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: F.semibold }}>Keep recording in the background</T>
              <T v="small">With the screen off or another app open, such as a map. Uses a little more battery while connected.</T>
            </View>
            <Switch accessibilityLabel="Keep recording in the background" value={backgroundTrips} onValueChange={(v) => update({ backgroundTrips: v })} trackColor={{ true: C.accent, false: C.surface2 }} thumbColor={C.text} />
          </Row>
        )}
      </Card>

      <Card>
        <T v="label">This month</T>
        <Row style={{ marginTop: 10, justifyContent: 'space-between' }}>
          <Stat value={toDistance(month.km, units).toFixed(0)} unit={du} />
          <Stat value={formatDuration(month.durationS)} unit="driving" />
          <Stat value={economyText(month.economy, units)} unit={economyUnit(units)} />
          <Stat value={month.cost == null ? '—' : money(month.cost, prefs.currency)} unit="fuel" />
          <Stat value={monthScore == null ? '—' : String(monthScore)} unit="style" />
        </Row>
      </Card>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: F.semibold }}>Fuel</T>
            <T v="small">{prefs.fuel === 'petrol' ? 'Petrol' : 'Diesel'} · {prefs.pricePerLitre ? `${money(prefs.pricePerLitre, prefs.currency)} per litre` : 'no price set'}</T>
          </View>
          <Button label={editing ? 'Done' : 'Edit'} kind="ghost" small onPress={() => {
            if (editing) setPrefs({ ...prefs, pricePerLitre: parsePrice(price) });
            setEditing(!editing);
          }} style={{ paddingHorizontal: 18 }} />
        </Row>
        {editing && (
          <View style={{ gap: 12, marginTop: 14 }}>
            <Segmented items={['Petrol', 'Diesel']} value={prefs.fuel === 'petrol' ? 0 : 1} onChange={(i) => setPrefs({ ...prefs, fuel: i ? 'diesel' : 'petrol' })} />
            <Segmented items={['EUR', 'SEK', 'GBP', 'PKR']} value={Math.max(0, ['EUR', 'SEK', 'GBP', 'PKR'].indexOf(prefs.currency))} onChange={(i) => setPrefs({ ...prefs, currency: ['EUR', 'SEK', 'GBP', 'PKR'][i] })} />
            <TextInput
              value={price}
              onChangeText={setPrice}
              keyboardType="decimal-pad"
              placeholder="Price per litre, e.g. 1.85"
              placeholderTextColor={C.muted}
              style={{ backgroundColor: C.surface2, color: C.text, borderRadius: 12, height: 48, paddingHorizontal: 14, fontFamily: F.mono, fontSize: 16 }}
            />
            <T v="small">Fuel used is worked out from the engine’s air flow, so it is an estimate within about 10%.</T>
          </View>
        )}
      </Card>

      {groups.length === 0 && !recording && (
        <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 28 }}>
          <Icon name="route" size={32} color={C.muted} />
          <T v="heading">No trips yet</T>
          <T v="small" style={{ textAlign: 'center' }}>Record a drive to see distance, time, fuel and cost. Trips stay on this phone.</T>
        </Card>
      )}
      {groups.map(([label, list]) => (
        <View key={label} style={{ gap: 8 }}>
          <T v="label">{label}</T>
          {list.map((t) => (
            <Card key={t.id} onPress={() => router.push({ pathname: '/trip/[id]', params: { id: t.id } })} style={{ paddingVertical: 12 }}>
              <Row>
                <Sparkline data={t.speedSeries} width={56} height={32} />
                <View style={{ flex: 1 }}>
                  <T style={{ fontFamily: F.semibold }}>{clock(t.startedAt)} → {clock(t.endedAt)}</T>
                  <T v="small" style={{ fontFamily: F.mono, fontSize: 12 }}>
                    {toDistance(t.stats.distanceKm, units).toFixed(1)} {du} · {formatDuration(t.stats.durationS)}{t.stats.economy != null ? ` · ${economyText(t.stats.economy, units)} ${economyUnit(units)}` : ''}
                  </T>
                </View>
                {scores.get(t.id) != null && <Chip label={String(scores.get(t.id))} tone={scores.get(t.id)! >= 80 ? 'ok' : scores.get(t.id)! >= 60 ? 'accent' : 'danger'} />}
                <Icon name="right" size={20} color={C.muted} />
              </Row>
            </Card>
          ))}
        </View>
      ))}
    </Screen>
  );
}

function Stat({ value, unit }: { value: string; unit: string }) {
  return (
    <View>
      <T style={{ fontFamily: F.monoBold, fontSize: 18 }}>{value}</T>
      <T v="small" style={{ fontSize: 11 }}>{unit}</T>
    </View>
  );
}
