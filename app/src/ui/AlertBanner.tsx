import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { eventText } from '../alerts/alertMath';
import { useAlerts } from '../state/alerts';
import { useSettings } from '../state/settings';
import { Icon, T } from './components';
import { C, F, S } from './theme';

/** Over every screen while an alert is on. Tap for the alerts screen; the cross hides it until it clears. */
export function AlertBanner() {
  const { active, dismissed, dismiss } = useAlerts();
  const { units } = useSettings();
  const insets = useSafeAreaInsets();
  const shown = active.filter((e) => !dismissed.includes(e.id));
  if (!shown.length) return null;
  const first = eventText(shown[0], units);
  const more = shown.length - 1;

  return (
    <View pointerEvents="box-none" style={[st.wrap, { top: insets.top + 8 }]}>
      <Pressable
        accessibilityRole="alert"
        accessibilityLabel={`Alert: ${first.title}. ${first.detail}`}
        onPress={() => router.push('/alerts')}
        style={st.card}
      >
        <Icon name="alert" color={C.onAccent} />
        <View style={{ flex: 1 }}>
          <T style={st.title} numberOfLines={1}>{first.title}</T>
          <T style={st.detail} numberOfLines={1}>{first.detail}{more ? ` · ${more} more` : ''}</T>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Hide alert" hitSlop={12} onPress={() => dismiss(shown.map((e) => e.id))}>
          <Icon name="x" color={C.onAccent} />
        </Pressable>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { position: 'absolute', left: S.gutter, right: S.gutter, zIndex: 50 },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12,
    borderRadius: S.radius, backgroundColor: C.danger,
    shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 8,
  },
  title: { fontFamily: F.bold, fontSize: 15, color: C.onAccent },
  detail: { fontFamily: F.medium, fontSize: 13, color: C.onAccent },
});
