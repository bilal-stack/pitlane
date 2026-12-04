import { useState } from 'react';
import { Platform, View } from 'react-native';
import { carName } from '../obd/dtc';
import { distanceUnit, toDistance } from '../obd/units';
import { sharePdf } from '../report/sharePdf';
import { useConnection } from '../state/connection';
import { useSettings } from '../state/settings';
import { Button, Card, Field, Notice, Row, Screen, T } from '../ui/components';
import { C, F } from '../ui/theme';
import { usedCarHtml } from '../usedcar/usedCarHtml';
import { CANNOT_SEE, cleanVin, usedCarCheck, verdict, type Flag, type Tone, type UsedCarInput } from '../usedcar/usedCarCheck';

const TONE_COLOR: Record<Tone, string> = { ok: C.ok, warn: C.accent, bad: C.danger, unknown: C.muted };

interface Result { input: UsedCarInput; flags: Flag[]; at: number }

/** Before buying: what the engine computer says that the seller might not. */
export default function UsedCar() {
  const { status, elm, vin, scan } = useConnection();
  const { units } = useSettings();
  const [paper, setPaper] = useState('');
  const [paperError, setPaperError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const km = (n: number) => `${Math.round(toDistance(n, units)).toLocaleString('en-US')} ${distanceUnit(units)}`;

  if (status !== 'connected' || !elm) {
    return <Screen title="Used car check" back><Notice text="Plug the adapter into the car you are looking at, and connect to it, to check it." /></Screen>;
  }

  const run = async () => {
    const typed = paper.trim();
    const paperVin = typed ? cleanVin(typed) : null;
    if (typed && !paperVin) { setPaperError('A VIN is 17 letters and digits, without I, O or Q.'); return; }
    setPaperError(undefined);
    setBusy(true);
    setError(null);
    try {
      // A fresh scan, so a code cleared a minute ago is not hidden by the one made at connection.
      const s = await scan();
      const read = (pid: number) => elm.readPid(pid).catch(() => null);
      const input: UsedCarInput = {
        vin: vin ?? (await elm.readVin().catch(() => null)),
        paperVin,
        codes: s?.codes ?? { stored: [], pending: [], permanent: [] },
        readiness: s?.readiness ?? null,
        kmSinceClear: await read(0x31),
        warmupsSinceClear: await read(0x30),
        minutesSinceClear: await read(0x4e),
        kmWithLight: await read(0x21),
        minutesWithLight: await read(0x4d),
        voltage: await elm.readVoltage().catch(() => null),
        rpm: await read(0x0c),
      };
      setResult({ input, flags: usedCarCheck(input, km), at: Date.now() });
    } catch {
      setError('Could not read the car. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const facts = (i: UsedCarInput): [string, string][] => {
    const out: [string, string][] = [];
    if (i.vin) out.push(['VIN (engine computer)', i.vin]);
    if (i.paperVin) out.push(['VIN (papers)', i.paperVin]);
    if (i.kmSinceClear != null) out.push(['Distance since codes cleared', km(i.kmSinceClear)]);
    if (i.warmupsSinceClear != null) out.push(['Warm-ups since codes cleared', String(i.warmupsSinceClear)]);
    if (i.minutesSinceClear != null) {
      const m = i.minutesSinceClear;
      out.push(['Engine running since codes cleared', m < 120 ? `${m} min` : `${Math.round(m / 60).toLocaleString('en-US')} h`]);
    }
    return out;
  };

  const share = async () => {
    if (!result) return;
    setSharing(true);
    setError(null);
    try {
      await sharePdf(usedCarHtml(verdict(result.flags), result.flags, { car: carName(result.input.vin), at: result.at, facts: facts(result.input) }), 'Used car check');
    } catch (e) {
      setError(e instanceof Error && /Sharing/.test(e.message) ? e.message : 'Could not make the PDF.');
    } finally {
      setSharing(false);
    }
  };

  if (!result) {
    return (
      <Screen title="Used car check" back>
        <Card>
          <T v="heading">Before you buy</T>
          <T style={{ marginTop: 6 }}>
            Checks what the engine computer remembers: whether fault codes were cleared shortly before your visit (a common way to
            hide a fault), whether the warning light was on earlier, unfinished self-tests, fault codes, the battery and whether the
            VIN matches the papers.
          </T>
          <T v="small" style={{ marginTop: 6 }}>Ignition on is enough; with the engine running the charging is checked too.</T>
        </Card>
        <Field label="VIN on the papers (optional)" value={paper} onChange={setPaper} mono error={paperError} placeholder="17 characters" hint="From the registration document, to compare with the car's own." />
        {error && <Notice tone="danger" text={error} />}
        <Button label="Check this car" busy={busy} onPress={run} />
        <T v="small" style={{ color: C.muted }}>{CANNOT_SEE}</T>
      </Screen>
    );
  }

  const v = verdict(result.flags);
  return (
    <Screen title="Used car check" back>
      <Card tone="selected">
        <T v="small">{carName(result.input.vin)}</T>
        <T v="heading" style={{ color: TONE_COLOR[v.tone], marginTop: 4 }}>{v.title}</T>
        <T v="small" style={{ marginTop: 4 }}>{v.detail}</T>
      </Card>
      {result.flags.map((f) => (
        <Card key={f.title}>
          <Row gap={10} style={{ alignItems: 'flex-start' }}>
            <View style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, backgroundColor: TONE_COLOR[f.tone] }} />
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: F.semibold }}>{f.title}</T>
              <T v="small" style={{ marginTop: 2 }}>{f.detail}</T>
            </View>
          </Row>
        </Card>
      ))}
      {facts(result.input).map(([k, val]) => (
        <Row key={k} style={{ justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: C.border, paddingVertical: 10 }}>
          <T v="small">{k}</T><T style={{ fontFamily: F.mono, flexShrink: 1, textAlign: 'right' }}>{val}</T>
        </Row>
      ))}
      <Notice text={CANNOT_SEE} />
      {error && <Notice tone="danger" text={error} />}
      <Button label={Platform.OS === 'web' ? 'Print or save as PDF' : 'Share as PDF'} onPress={share} busy={sharing} />
      <Button label="Check again" kind="ghost" onPress={run} busy={busy} />
      <Button label="Change the VIN from the papers" kind="ghost" onPress={() => setResult(null)} />
    </Screen>
  );
}
