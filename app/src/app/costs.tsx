import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import {
  CATEGORY_NAMES, collectEntries, distanceIn, monthlyTotals, monthShort, PERIOD_NAMES, PERIODS, periodRange, summariseCosts,
  type CostCategory,
} from '../costs/costMath';
import { distanceUnit, fromDistance } from '../obd/units';
import { useCosts } from '../state/costs';
import { useFuel } from '../state/fuel';
import { useGarage } from '../state/garage';
import { useService } from '../state/service';
import { useSettings } from '../state/settings';
import { useTrips } from '../state/trips';
import { Button, Card, Row, Screen, Segmented, T } from '../ui/components';
import { money } from '../ui/money';
import { C, F } from '../ui/theme';
import { useNow } from '../ui/useNow';

const COLORS: Record<CostCategory, string> = {
  fuel: C.accent, service: C.info, insurance: '#A78BFA', tax: '#F472B6', repair: C.danger,
  tyres: '#94A3B8', parking: '#34D399', tolls: '#FBBF24', wash: '#38BDF8', other: C.muted,
};
const day = (at: number) => new Date(at).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });

/** What the current car costs to run: fuel, services and every other expense, by category and month. */
export default function Costs() {
  const { expenses } = useCosts();
  const { fills } = useFuel();
  const { records, readings } = useService();
  const { current } = useGarage();
  const { prefs } = useTrips();
  const { units } = useSettings();
  const now = useNow(60_000);
  const [periodIdx, setPeriodIdx] = useState(1);
  const period = PERIODS[periodIdx];
  const cur = prefs.currency;

  const entries = collectEntries(fills, records, expenses);
  const range = periodRange(period, now);
  const sum = summariseCosts(entries, range);
  const months = monthlyTotals(entries, now);
  const top = Math.max(1, ...months.map((m) => m.amount));
  const odo = [
    ...fills.map((f) => ({ at: f.at, km: f.odoKm })),
    ...records.filter((r) => r.km != null).map((r) => ({ at: r.date, km: r.km! })),
    ...readings,
  ];
  const km = distanceIn(odo, range);
  const du = distanceUnit(units);
  const perDist = km == null ? null : (sum.total / km) * fromDistance(1, units);
  const shown = entries.filter((e) => e.at >= range.from && e.at < range.to).slice(0, 40);

  return (
    <Screen title="Running costs" back>
      {current && <T v="small">{current.name}</T>}
      <Segmented items={PERIODS.map((p) => PERIOD_NAMES[p])} value={periodIdx} onChange={setPeriodIdx} />
      <Card>
        <T v="small">Spent · {PERIOD_NAMES[period].toLowerCase()}</T>
        <T style={{ fontFamily: F.monoBold, fontSize: 36, lineHeight: 42 }}>{money(sum.total, cur)}</T>
        <T v="small" style={{ marginTop: 4 }}>
          {perDist != null ? `${money(perDist, cur)} per ${du} over ${Math.round(km! / fromDistance(1, units)).toLocaleString('en-US')} ${du}` : `Cost per ${du} shows once the odometer readings in this period are ${Math.round(300 / fromDistance(1, units))} ${du} or more apart.`}
        </T>
        {sum.byCategory.length > 0 && (
          <>
            <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', marginTop: 14 }}>
              {sum.byCategory.map((c) => <View key={c.category} style={{ flex: c.share, backgroundColor: COLORS[c.category] }} />)}
            </View>
            {sum.byCategory.map((c) => (
              <Row key={c.category} style={{ marginTop: 10 }} gap={10}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS[c.category] }} />
                <T style={{ flex: 1 }}>{CATEGORY_NAMES[c.category]}</T>
                <T v="small" style={{ fontFamily: F.mono, width: 44, textAlign: 'right' }}>{Math.round(c.share * 100)}%</T>
                <T style={{ fontFamily: F.mono, width: 96, textAlign: 'right' }}>{money(c.amount, cur)}</T>
              </Row>
            ))}
          </>
        )}
      </Card>

      <T v="label">Last 12 months</T>
      <Card>
        <Row style={{ alignItems: 'flex-end', height: 96 }} gap={4}>
          {months.map((m) => (
            <View key={m.key} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
              <View style={{ width: '70%', height: `${Math.max(m.amount > 0 ? 3 : 0, (m.amount / top) * 100)}%`, backgroundColor: C.accent, borderRadius: 3 }} />
            </View>
          ))}
        </Row>
        <Row style={{ marginTop: 6 }} gap={4}>
          {months.map((m) => <T key={m.key} v="small" style={{ flex: 1, textAlign: 'center', fontSize: 9 }}>{monthShort(m.key).slice(0, 1)}</T>)}
        </Row>
        {months.some((m) => m.amount > 0) && <T v="small" style={{ marginTop: 6 }}>Highest month: {money(top, cur)}</T>}
      </Card>

      <Button label="Add an expense" onPress={() => router.push('/cost-item')} />
      <T v="small">Insurance, tax, repairs, tyres, parking, tolls, washing. Fuel and services come from their own logs.</T>

      {shown.length > 0 && <T v="label">In this period</T>}
      {shown.map((e, i) => (
        <Card key={`${e.at}-${i}`} onPress={e.expenseId ? () => router.push({ pathname: '/cost-item', params: { id: e.expenseId } }) : undefined} style={{ paddingVertical: 10 }}>
          <Row gap={10}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS[e.category] }} />
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: F.semibold }} numberOfLines={1}>{e.category === 'fuel' || e.category === 'service' ? `${CATEGORY_NAMES[e.category]} · ${e.label}` : e.label === CATEGORY_NAMES[e.category] ? e.label : `${CATEGORY_NAMES[e.category]} · ${e.label}`}</T>
              <T v="small">{day(e.at)}</T>
            </View>
            <T style={{ fontFamily: F.mono }}>{money(e.amount, cur)}</T>
          </Row>
        </Card>
      ))}
      {entries.length === 0 && (
        <Card>
          <T v="heading">Nothing spent yet</T>
          <T v="small" style={{ marginTop: 6 }}>Fill-ups with a price, services with a cost and the expenses you add here all count.</T>
        </Card>
      )}
    </Screen>
  );
}
