import { useEffect } from 'react';
import { View } from 'react-native';
import { readinessSummary } from '../obd/dtc';
import { useConnection } from '../state/connection';
import { Card, Icon, Notice, Row, Screen, T } from '../ui/components';
import { C, F } from '../ui/theme';

export default function Readiness() {
  const { lastScan, scan, status } = useConnection();
  useEffect(() => { if (status === 'connected') scan(); }, [status, scan]);
  const r = lastScan?.readiness;
  const sum = r ? readinessSummary(r) : null;
  const allReady = sum && sum.ready === sum.total;

  return (
    <Screen title="Emissions readiness" back>
      {!r ? (
        <Notice text={status === 'connected' ? 'Reading the monitors…' : 'Connect to your car to check readiness.'} />
      ) : (
        <>
          <Card>
            <Row style={{ gap: 16 }}>
              <View style={{ width: 56, height: 56, borderRadius: 28, borderWidth: 3, borderColor: allReady ? C.ok : C.accent, alignItems: 'center', justifyContent: 'center' }}>
                <T style={{ fontFamily: F.monoBold, fontSize: 14, color: allReady ? C.ok : C.accent }}>{sum!.ready}/{sum!.total}</T>
              </View>
              <View style={{ flex: 1 }}>
                <T v="heading">{allReady ? 'Ready for inspection' : 'Not ready yet'}</T>
                <T v="small">{allReady ? 'Every supported monitor has finished.' : 'Some monitors have not finished. Drive normally for a few days, including some steady motorway driving.'}</T>
              </View>
            </Row>
            <T v="small" style={{ marginTop: 12 }}>Check engine light: {r.milOn ? 'ON' : 'off'} · {r.dtcCount} code{r.dtcCount === 1 ? '' : 's'} counted · {r.diesel ? 'diesel' : 'petrol'} monitors</T>
          </Card>
          {r.monitors.map((m) => (
            <Row key={m.name} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.border }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: m.state === 'complete' ? C.okDim : m.state === 'incomplete' ? C.accentDim : C.surface2 }}>
                {m.state === 'complete' && <Icon name="check" size={14} color={C.ok} stroke={3} />}
                {m.state === 'incomplete' && <Icon name="minus" size={14} color={C.accent} stroke={3} />}
              </View>
              <T style={{ flex: 1, color: m.state === 'unsupported' ? C.muted : C.text }}>{m.name}</T>
              <T v="small" style={{ color: m.state === 'complete' ? C.ok : m.state === 'incomplete' ? C.accent : C.muted }}>
                {m.state === 'complete' ? 'Complete' : m.state === 'incomplete' ? 'Incomplete' : 'Not supported'}
              </T>
            </Row>
          ))}
        </>
      )}
    </Screen>
  );
}
