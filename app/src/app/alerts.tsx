import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Switch } from 'react-native';
import { describeRule, durationText, eventText, MAX_RULES, PRESETS } from '../alerts/alertMath';
import { useAlerts } from '../state/alerts';
import { useConnection } from '../state/connection';
import { useSettings } from '../state/settings';
import { Button, Card, Chip, Notice, Row, Screen, T } from '../ui/components';
import { C, F } from '../ui/theme';

const when = (ms: number) => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function Alerts() {
  const { rules, events, active, saveRule, clearLog } = useAlerts();
  const { status, info } = useConnection();
  const { units } = useSettings();
  const [confirmClear, setConfirmClear] = useState(false);
  const supported = info?.supported ?? [];
  const has = (pid: number) => !supported.length || supported.includes(pid);
  const presets = PRESETS.filter((p) => has(p.pid) && !rules.some((r) => r.pid === p.pid && r.op === p.op));
  const past = events.filter((e) => e.clearedAt != null);
  const full = rules.length >= MAX_RULES;

  return (
    <Screen title="Alerts" back>
      <T v="small">
        Your phone buzzes and a banner shows on any screen when a sensor stays past its limit for three seconds.
        Alerts are watched while the app is open and connected.
      </T>
      {status !== 'connected' && rules.length > 0 && <Notice text="Not watching: connect to your car to start." />}

      {active.length > 0 && (
        <>
          <T v="label">On now</T>
          {active.map((e) => {
            const t = eventText(e, units);
            return (
              <Card key={e.id} tone="danger">
                <T v="heading" style={{ color: C.danger }}>{t.title}</T>
                <T v="small" style={{ marginTop: 2 }}>{t.detail} · since {when(e.at)}</T>
              </Card>
            );
          })}
        </>
      )}

      <T v="label">Your alerts · {rules.length} of up to {MAX_RULES}</T>
      {rules.length === 0 && <Card><T v="small">No alerts yet. Start with one of these, or make your own.</T></Card>}
      {rules.map((r) => {
        const missing = status === 'connected' && !has(r.pid);
        return (
          <Card key={r.id}>
            <Row style={{ justifyContent: 'space-between' }}>
              {/* Only the words open the editor, so a tap on the switch never does both. */}
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Change this alert"
                style={{ flex: 1 }}
                onPress={() => router.push({ pathname: '/alert-rule', params: { id: r.id } })}
              >
                <T style={{ fontFamily: F.semibold, color: r.enabled ? C.text : C.muted }}>{describeRule(r, units)}</T>
                {missing && <T v="small" style={{ marginTop: 2 }}>This car does not report this sensor.</T>}
              </Pressable>
              <Switch
                accessibilityLabel={`${describeRule(r, units)}: ${r.enabled ? 'on' : 'off'}`}
                value={r.enabled}
                onValueChange={(enabled) => { saveRule({ ...r, enabled }); }}
                trackColor={{ true: C.accent, false: C.surface2 }}
                thumbColor={C.text}
              />
            </Row>
          </Card>
        );
      })}

      {presets.length > 0 && !full && (
        <Row style={{ flexWrap: 'wrap' }} gap={8}>
          {presets.map((p) => (
            <Button key={p.name} small kind="ghost" label={`+ ${p.name}`} onPress={() => saveRule({ pid: p.pid, op: p.op, value: p.value, enabled: true })} />
          ))}
        </Row>
      )}
      <Button label="Make an alert" onPress={() => router.push('/alert-rule')} disabled={full} />

      {past.length > 0 && (
        <>
          <Row style={{ justifyContent: 'space-between', marginTop: 8 }}>
            <T v="label">Log</T>
            {confirmClear ? (
              <Row gap={8}>
                <Button small kind="ghost" label="Keep" onPress={() => setConfirmClear(false)} />
                <Button small kind="dangerGhost" label="Clear log" onPress={() => { clearLog(); setConfirmClear(false); }} />
              </Row>
            ) : (
              <Button small kind="ghost" label="Clear" onPress={() => setConfirmClear(true)} />
            )}
          </Row>
          {past.map((e) => {
            const t = eventText(e, units);
            return (
              <Card key={e.id}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T style={{ fontFamily: F.semibold, flex: 1 }}>{t.title}</T>
                  <Chip label={durationText(e)} />
                </Row>
                <T v="small" style={{ marginTop: 2 }}>{t.detail} · {when(e.at)}</T>
              </Card>
            );
          })}
        </>
      )}
    </Screen>
  );
}
