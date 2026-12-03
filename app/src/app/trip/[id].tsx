import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Share, View } from 'react-native';
import { distanceUnit, economyText, economyUnit, speedUnit, toDistance, toSpeed } from '../../obd/units';
import { useSettings } from '../../state/settings';
import { useTrips } from '../../state/trips';
import { formatDuration, samplesToCsv } from '../../trips/tripMath';
import { Button, Card, Notice, Row, Screen, Sparkline, T } from '../../ui/components';
import { money } from '../../ui/money';
import { C, F } from '../../ui/theme';

export default function TripDetail() {
  const { units } = useSettings();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { allTrips: trips, remove } = useTrips();
  const [confirm, setConfirm] = useState(false);
  const trip = trips.find((t) => t.id === id);

  if (!trip) return <Screen title="Trip" back><Notice text="This trip is no longer on this phone." /></Screen>;
  const s = trip.stats;
  const when = new Date(trip.startedAt);
  const title = `Trip · ${when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;

  const exportCsv = async () => {
    const csv = samplesToCsv(trip.samples, trip.fuel);
    const name = `trip-${when.toISOString().slice(0, 16).replace(/[:T]/g, '-')}.csv`;
    if (Platform.OS === 'web') {
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url; a.download = name; a.click();
      URL.revokeObjectURL(url);
    } else {
      await Share.share({ title: name, message: csv }).catch(() => undefined);
    }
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
      {s.litres == null && <Notice text="This car reports neither air flow nor fuel rate, so fuel used cannot be worked out." />}
      {s.litres != null && trip.pricePerLitre == null && <Notice text="Set a fuel price on the Trips tab to see what each trip costs." />}
      <Row>
        <Button label="Export CSV" kind="ghost" small onPress={exportCsv} style={{ flex: 1 }} />
        {confirm
          ? <Button label="Delete for good" kind="danger" small onPress={async () => { await remove(trip.id); router.back(); }} style={{ flex: 1 }} />
          : <Button label="Delete trip" kind="dangerGhost" small onPress={() => setConfirm(true)} style={{ flex: 1 }} />}
      </Row>
    </Screen>
  );
}
