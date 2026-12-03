import { router } from 'expo-router';
import { View } from 'react-native';
import { checkEstimate, pricePerLitre, segments, summarise } from '../fuel/fuelMath';
import { distanceUnit, economyText, economyUnit, fromDistance, toDistance } from '../obd/units';
import { useFuel } from '../state/fuel';
import { useGarage } from '../state/garage';
import { useSettings } from '../state/settings';
import { useTrips } from '../state/trips';
import { Button, Card, Chip, Notice, Row, Screen, T } from '../ui/components';
import { money } from '../ui/money';
import { C, F } from '../ui/theme';

const day = (at: number) => new Date(at).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <View style={{ flex: 1 }}>
      <T v="small" style={{ fontSize: 11 }}>{label}</T>
      <T style={{ fontFamily: F.monoBold, fontSize: 20 }}>{value}{unit ? <T v="small" style={{ fontFamily: F.mono }}> {unit}</T> : null}</T>
    </View>
  );
}

/** Fill-ups of the current car, the consumption they measure, and what fuel costs. */
export default function Fuel() {
  const { fills } = useFuel();
  const { current } = useGarage();
  const { trips, prefs } = useTrips();
  const { units } = useSettings();
  const cur = prefs.currency;
  const s = summarise(fills);
  const segs = segments(fills);
  const check = checkEstimate(fills, trips.map((t) => ({ startedAt: t.startedAt, distanceKm: t.stats.distanceKm, litres: t.stats.litres })));
  const perDist = s.costPerKm == null ? null : s.costPerKm * fromDistance(1, units);
  const du = distanceUnit(units);
  const ends = (f: { at: number; odoKm: number }) => segs.find((g) => g.toAt === f.at && g.toKm === f.odoKm);

  return (
    <Screen title="Fuel log" back>
      {current && <T v="small">{current.name}</T>}
      {fills.length === 0 ? (
        <Card>
          <T v="heading">Log what you put in the tank</T>
          <T v="small" style={{ marginTop: 6 }}>
            Each time you fill up, note the litres, the price and the odometer. Fill to the brim when you can: the real
            consumption is measured from one full tank to the next. Partial fills are added in.
          </T>
        </Card>
      ) : (
        <Card>
          <Row>
            <Stat label="Average" value={economyText(s.avgLPer100, units)} unit={s.avgLPer100 == null ? undefined : economyUnit(units)} />
            <Stat label="Last full tank" value={economyText(s.last?.lPer100 ?? null, units)} unit={s.last ? economyUnit(units) : undefined} />
          </Row>
          <Row style={{ marginTop: 12 }}>
            <Stat label={`Cost per ${du}`} value={perDist == null ? '—' : money(perDist, cur)} />
            <Stat label="Spent this month" value={money(s.spentThisMonth, cur)} />
          </Row>
          {s.avgLPer100 == null && (
            <T v="small" style={{ marginTop: 10 }}>Consumption shows after two full tanks with every fill-up between them logged.</T>
          )}
          {s.measuredKm > 0 && (
            <T v="small" style={{ marginTop: 10 }}>
              Measured over {Math.round(toDistance(s.measuredKm, units)).toLocaleString('en-US')} {du}
              {s.best && s.worst ? ` · best ${economyText(s.best.lPer100, units)}, worst ${economyText(s.worst.lPer100, units)}` : ''}.
            </T>
          )}
        </Card>
      )}

      {check && (
        <Notice
          tone={Math.abs(check.offPct) > 15 ? 'danger' : 'info'}
          text={
            Math.abs(check.offPct) <= 3
              ? `Your recorded trips agree with the pump: ${economyText(check.estimatedLPer100, units)} estimated, ${economyText(check.realLPer100, units)} real (${economyUnit(units)}).`
              : `Your recorded trips read ${Math.abs(check.offPct)}% ${check.offPct > 0 ? 'high' : 'low'} compared with the pump: ${economyText(check.estimatedLPer100, units)} estimated, ${economyText(check.realLPer100, units)} real (${economyUnit(units)}).`
          }
        />
      )}

      <Button label="Add a fill-up" onPress={() => router.push('/fuel-fill')} />

      {fills.length > 0 && <T v="label">Fill-ups</T>}
      {fills.map((f) => {
        const seg = ends(f);
        const ppl = pricePerLitre(f);
        return (
          <Card key={f.id} onPress={() => router.push({ pathname: '/fuel-fill', params: { id: f.id } })}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T style={{ fontFamily: F.semibold }}>{day(f.at)}</T>
              <Row gap={6}>
                {f.missed && <Chip label="After a gap" tone="muted" />}
                <Chip label={f.full ? 'Full' : 'Partial'} tone={f.full ? 'accent' : 'muted'} />
              </Row>
            </Row>
            <T v="small" style={{ marginTop: 4, fontFamily: F.mono }}>
              {Math.round(toDistance(f.odoKm, units)).toLocaleString('en-US')} {du} · {f.litres.toFixed(2)} L
              {f.total != null ? ` · ${money(f.total, cur)}` : ''}{ppl != null ? ` (${money(ppl, cur)}/L)` : ''}
            </T>
            {seg && (
              <T style={{ marginTop: 6, color: C.accent, fontFamily: F.semibold }}>
                {economyText(seg.lPer100, units)} {economyUnit(units)} over {Math.round(toDistance(seg.km, units)).toLocaleString('en-US')} {du}
              </T>
            )}
          </Card>
        );
      })}
    </Screen>
  );
}
