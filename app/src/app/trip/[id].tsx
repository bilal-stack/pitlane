import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { distanceUnit, economyText, economyUnit, speedUnit, toDistance, toSpeed } from '../../obd/units';
import { useSettings } from '../../state/settings';
import { useTrips } from '../../state/trips';
import { drivingStyle, HIGH_RPM, scoreWord } from '../../trips/drivingStyle';
import { formatDuration, samplesToCsv } from '../../trips/tripMath';
import { Button, Card, Notice, Row, Screen, Sparkline, T } from '../../ui/components';
import { money } from '../../ui/money';
import { shareCsv } from '../../ui/shareFile';
import { stampedName } from '../../logs/logMath';
import { C, F } from '../../ui/theme';

const scoreColor = (n: number) => (n >= 80 ? C.ok : n >= 60 ? C.accent : C.danger);

export default function TripDetail() {
  const { units } = useSettings();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { allTrips: trips, remove } = useTrips();
  const [confirm, setConfirm] = useState(false);
  const [exportError, setExportError] = useState(false);
  const trip = trips.find((t) => t.id === id);

  if (!trip) return <Screen title="Trip" back><Notice text="This trip is no longer on this phone." /></Screen>;
  const s = trip.stats;
  const style = drivingStyle(trip.samples, s);
  const when = new Date(trip.startedAt);
  const title = `Trip · ${when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;

  const exportCsv = async () => {
    const csv = samplesToCsv(trip.samples, trip.fuel);
    const name = stampedName('trip', trip.startedAt);
    setExportError(false);
    await shareCsv(name, csv).catch(() => setExportError(true));
  };

  const stats: [string, string][] = [
    [toDistance(s.distanceKm, units).toFixed(1), distanceUnit(units)],
    [formatDuration(s.durationS), 'time'],
    [s.avgSpeed ? toSpeed(s.avgSpeed, units).toFixed(0) : '—', `avg ${speedUnit(units)}`],
    [toSpeed(s.maxSpeed, units).toFixed(0), `max ${speedUnit(units)}`],
    [s.litres == null ? '—' : s.litres.toFixed(2), 'litres'],
    [economyText(s.economy, units), economyUnit(units)],
    [s.cost == null ? '—' : money(s.cost, trip.currency), 'fuel cost'],
    [formatDuration(s.idleS), 'idling'],
  ];

  return (
    <Screen title={title} back>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {stats.map(([v, u]) => (
          <Card key={u} style={{ flexGrow: 1, flexBasis: '22%', paddingHorizontal: 8, paddingVertical: 12 }}>
            <T style={{ fontFamily: F.monoBold, fontSize: 15 }} numberOfLines={1}>{v}</T>
            <T v="small" style={{ fontSize: 10 }}>{u}</T>
          </Card>
        ))}
      </View>
      <T v="label">Speed</T>
      <Card>
        <Sparkline data={trip.speedSeries} width={288} height={110} color={C.info} min={0} />
        <Row style={{ justifyContent: 'space-between', marginTop: 6 }}>
          <T v="small" style={{ fontFamily: F.mono, fontSize: 11 }}>start</T>
          <T v="small" style={{ fontFamily: F.mono, fontSize: 11 }}>end</T>
        </Row>
      </Card>
      <T v="label">Driving style</T>
      <Card>
        {style.score == null ? (
          <T v="small">Too short to score: trips need at least 1 km and 2 minutes.</T>
        ) : (
          <Row style={{ alignItems: 'baseline' }} gap={8}>
            <T style={{ fontFamily: F.monoBold, fontSize: 40, lineHeight: 46, color: scoreColor(style.score) }}>{style.score}</T>
            <T v="small">/ 100 · {scoreWord(style.score)}</T>
          </Row>
        )}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 10 }}>
          <View><T style={{ fontFamily: F.mono }}>{style.harshAccels}</T><T v="small" style={{ fontSize: 11 }}>hard starts</T></View>
          <View><T style={{ fontFamily: F.mono }}>{style.harshBrakes}</T><T v="small" style={{ fontSize: 11 }}>hard stops</T></View>
          <View><T style={{ fontFamily: F.mono }}>{Math.round(style.idleShare * 100)}%</T><T v="small" style={{ fontSize: 11 }}>idling</T></View>
          <View><T style={{ fontFamily: F.mono }}>{style.highRevShare == null ? '—' : `${Math.round(style.highRevShare * 100)}%`}</T><T v="small" style={{ fontSize: 11 }}>over {HIGH_RPM} rpm</T></View>
        </View>
        {style.tips.map((t) => <T key={t} v="small" style={{ marginTop: 8 }}>• {t}</T>)}
        {style.score === 100 && <T v="small" style={{ marginTop: 8 }}>Smooth all the way.</T>}
      </Card>
      {s.litres == null && <Notice text="This car reports neither air flow nor fuel rate, so fuel used cannot be worked out." />}
      {s.litres != null && trip.pricePerLitre == null && <Notice text="Set a fuel price on the Trips tab to see what each trip costs." />}
      {exportError && <Notice tone="danger" text="Could not export the trip." />}
      <Row>
        <Button label="Export CSV" kind="ghost" small onPress={exportCsv} style={{ flex: 1 }} />
        {confirm
          ? <Button label="Delete for good" kind="danger" small onPress={async () => { await remove(trip.id); router.back(); }} style={{ flex: 1 }} />
          : <Button label="Delete trip" kind="dangerGhost" small onPress={() => setConfirm(true)} style={{ flex: 1 }} />}
      </Row>
    </Screen>
  );
}
