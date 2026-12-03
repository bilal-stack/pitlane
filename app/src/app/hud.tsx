import { useScreenOn } from '../ui/useScreenOn';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { PIDS } from '../obd/pids';
import { display, toSpeed, speedUnit } from '../obd/units';
import { useConnection } from '../state/connection';
import { useSettings } from '../state/settings';
import { useLiveData } from '../state/useLiveData';
import { C, F } from '../ui/theme';

const RPM_MAX = 7000;
const REDLINE = 6000;

/**
 * Head-up display: lay the phone flat under the windscreen and read the reflection.
 * Mirrored by default, because the windscreen flips it back. Tap anywhere to leave,
 * the mirror button to switch.
 */
export default function Hud() {
  useScreenOn();
  const { status } = useConnection();
  const { units } = useSettings();
  const [mirror, setMirror] = useState(true);
  const { values } = useLiveData(status === 'connected' ? [0x0d, 0x0c, 0x05] : []);
  const speed = values[0x0d];
  const rpm = values[0x0c] ?? 0;
  const coolant = display(PIDS.get(0x05)!, values[0x05], units);
  const rpmPct = Math.min(1, rpm / RPM_MAX);
  const hot = rpm >= REDLINE;

  return (
    <Pressable accessibilityLabel="Leave HUD mode" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ flex: 1, backgroundColor: '#000' }}>
      <StatusBar hidden />
      <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 32, transform: mirror ? [{ scaleX: -1 }] : [] }}>
        <Text style={{ fontFamily: F.monoBold, fontSize: 180, color: C.accent, textAlign: 'center', lineHeight: 200 }}>
          {speed == null ? '—' : Math.round(toSpeed(speed, units))}
        </Text>
        <Text style={{ fontFamily: F.mono, fontSize: 28, color: C.muted, textAlign: 'center' }}>{speedUnit(units)}</Text>
        <View style={{ height: 16, borderRadius: 8, backgroundColor: C.surface2, marginTop: 48, overflow: 'hidden' }}>
          <View style={{ width: `${rpmPct * 100}%`, height: '100%', backgroundColor: hot ? C.danger : C.ok }} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 }}>
          <Text style={{ fontFamily: F.mono, fontSize: 20, color: C.text }}>{Math.round(rpm).toLocaleString('en-US')} rpm</Text>
          <Text style={{ fontFamily: F.mono, fontSize: 20, color: C.text }}>{coolant.text} {coolant.unit}</Text>
        </View>
        {status !== 'connected' && <Text style={{ fontFamily: F.semibold, fontSize: 18, color: C.danger, textAlign: 'center', marginTop: 24 }}>Not connected</Text>}
      </View>
      <View style={{ alignItems: 'center', paddingBottom: 40, gap: 10 }}>
        <Pressable accessibilityRole="button" onPress={(e) => { e.stopPropagation(); setMirror(!mirror); }} style={{ paddingHorizontal: 18, height: 36, borderRadius: 18, backgroundColor: C.surface2, justifyContent: 'center' }}>
          <Text style={{ fontFamily: F.semibold, fontSize: 13, color: C.muted }}>{mirror ? 'Mirror on' : 'Mirror off'}</Text>
        </Pressable>
        <Text style={{ fontFamily: F.regular, fontSize: 12, color: C.muted }}>Tap anywhere to leave</Text>
      </View>
    </Pressable>
  );
}
