import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Path, SvgXml } from 'react-native-svg';
import { ICONS, type IconName } from './icons';
import { C, F, S } from './theme';

// ---------- text ----------
type TV = 'title' | 'heading' | 'body' | 'small' | 'label' | 'value' | 'valueL';
const TSTYLE: Record<TV, TextStyle> = {
  title: { fontFamily: F.bold, fontSize: 26, color: C.text },
  heading: { fontFamily: F.bold, fontSize: 18, color: C.text },
  body: { fontFamily: F.regular, fontSize: 15, color: C.text, lineHeight: 21 },
  small: { fontFamily: F.regular, fontSize: 13, color: C.muted, lineHeight: 18 },
  label: { fontFamily: F.semibold, fontSize: 11, color: C.muted, letterSpacing: 1.2, textTransform: 'uppercase' },
  value: { fontFamily: F.monoBold, fontSize: 28, color: C.text },
  valueL: { fontFamily: F.monoBold, fontSize: 44, color: C.text },
};
export function T({ v = 'body', style, children, numberOfLines }: { v?: TV; style?: StyleProp<TextStyle>; children: ReactNode; numberOfLines?: number }) {
  return <Text style={[TSTYLE[v], style]} numberOfLines={numberOfLines}>{children}</Text>;
}

// ---------- icons ----------
export function Icon({ name, size = 24, color = C.text, stroke = 2 }: { name: IconName; size?: number; color?: string; stroke?: number }) {
  const xml = `<svg viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return <SvgXml xml={xml} width={size} height={size} />;
}

// ---------- layout ----------
export function Screen({ children, scroll = true, title, back, actions, padBottom = 24, footer }: {
  children: ReactNode; scroll?: boolean; title?: string; back?: boolean; actions?: ReactNode; padBottom?: number;
  /** Fixed under the content, outside the scroll (the ad banner on parked screens). */
  footer?: ReactNode;
}) {
  const header = title ? (
    <View style={st.header}>
      {back && (
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={12} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={st.back}>
          <Icon name="left" />
        </Pressable>
      )}
      <T v={back ? 'heading' : 'title'} style={{ flex: 1 }} numberOfLines={1}>{title}</T>
      <View style={st.actions}>{actions}</View>
    </View>
  ) : null;
  return (
    <SafeAreaView style={st.screen} edges={['top']}>
      {header}
      {scroll ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: S.gutter, paddingBottom: padBottom, gap: S.gap }}>{children}</ScrollView>
      ) : (
        <View style={{ flex: 1, paddingHorizontal: S.gutter, gap: S.gap }}>{children}</View>
      )}
      {footer}
    </SafeAreaView>
  );
}

export function IconButton({ name, onPress, label, color = C.text }: { name: IconName; onPress: () => void; label: string; color?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={10} onPress={onPress} style={{ padding: 6 }}>
      <Icon name={name} color={color} />
    </Pressable>
  );
}

export function Card({ children, style, onPress, tone }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; tone?: 'info' | 'danger' | 'selected' }) {
  const toneStyle = tone === 'info' ? { backgroundColor: C.infoDim } : tone === 'danger' ? { backgroundColor: C.dangerDim } : tone === 'selected' ? { backgroundColor: '#1F1A0E', borderColor: C.accent, borderWidth: 2 } : null;
  // A tappable card is the Pressable itself, so width and flex styles apply to it directly.
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [st.card, toneStyle, style, { opacity: pressed ? 0.7 : 1 }]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[st.card, toneStyle, style]}>{children}</View>;
}

export function Row({ children, style, gap = 12 }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}

// ---------- controls ----------
type BK = 'primary' | 'ghost' | 'danger' | 'dangerGhost';
export function Button({ label, onPress, kind = 'primary', busy, disabled, style, small }: {
  label: string; onPress: () => void; kind?: BK; busy?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; small?: boolean;
}) {
  const bg = kind === 'primary' ? C.accent : kind === 'danger' ? C.danger : kind === 'ghost' ? C.surface2 : 'transparent';
  const fg = kind === 'primary' ? C.onAccent : kind === 'danger' ? '#FFFFFF' : kind === 'dangerGhost' ? C.danger : C.text;
  const border = kind === 'ghost' ? C.border : kind === 'dangerGhost' ? C.danger : 'transparent';
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [st.button, { backgroundColor: bg, borderColor: border, height: small ? 48 : 52, opacity: off ? 0.5 : pressed ? 0.8 : 1 }, style]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={{ fontFamily: F.bold, fontSize: 16, color: fg }}>{label}</Text>}
    </Pressable>
  );
}

export function Chip({ label, tone = 'muted', dot }: { label: string; tone?: 'ok' | 'danger' | 'accent' | 'muted' | 'info'; dot?: boolean }) {
  const map = { ok: [C.ok, C.okDim], danger: [C.danger, C.dangerDim], accent: [C.accent, C.accentDim], muted: [C.muted, C.surface2], info: [C.info, C.infoDim] } as const;
  const [fg, bg] = map[tone];
  return (
    <View style={[st.chip, { backgroundColor: bg }]}>
      {dot && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: fg }} />}
      <Text style={{ fontFamily: F.semibold, fontSize: 12, color: fg }}>{label}</Text>
    </View>
  );
}

export function Segmented({ items, value, onChange }: { items: string[]; value: number; onChange: (i: number) => void }) {
  return (
    <View style={st.segmented}>
      {items.map((it, i) => (
        <Pressable key={it} accessibilityRole="button" accessibilityState={{ selected: i === value }} onPress={() => onChange(i)} style={[st.segment, i === value && { backgroundColor: C.accent }]}>
          <Text style={{ fontFamily: F.semibold, fontSize: 13, color: i === value ? C.onAccent : C.muted }}>{it}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function ListRow({ title, sub, right, icon, onPress, iconColor = C.accent, last }: {
  title: string; sub?: string; right?: string; icon?: IconName; onPress?: () => void; iconColor?: string; last?: boolean;
}) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={({ pressed }) => [st.listRow, !last && st.divider, { opacity: pressed ? 0.7 : 1 }]}>
      {icon && <View style={st.iconBox}><Icon name={icon} color={iconColor} /></View>}
      <View style={{ flex: 1 }}>
        <T style={{ fontFamily: F.semibold }}>{title}</T>
        {sub ? <T v="small">{sub}</T> : null}
      </View>
      {right ? <T v="small" style={{ fontFamily: F.mono }}>{right}</T> : null}
      {onPress && <Icon name="right" size={20} color={C.muted} />}
    </Pressable>
  );
}

export function Notice({ text, tone = 'info' }: { text: string; tone?: 'info' | 'danger' }) {
  return (
    <Card tone={tone}>
      <Row style={{ alignItems: 'flex-start' }}>
        <Icon name={tone === 'info' ? 'info' : 'alert'} size={20} color={tone === 'info' ? C.info : C.danger} />
        <T v="body" style={{ flex: 1, fontSize: 14 }}>{text}</T>
      </Row>
    </Card>
  );
}

// ---------- gauge & charts ----------
const arc = (cx: number, cy: number, r: number, a0: number, a1: number) => {
  const p = (a: number) => [cx + r * Math.cos((a * Math.PI) / 180), cy + r * Math.sin((a * Math.PI) / 180)];
  const [x0, y0] = p(a0), [x1, y1] = p(a1);
  return `M${x0} ${y0} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}`;
};

/** 270° dial. pct is clamped to 0..1, so a reading past the scale pins at the end. */
export function Gauge({ size, pct, color = C.accent, stroke, ticks, needle, red }: {
  size: number; pct: number; color?: string; stroke?: number; ticks?: number; needle?: boolean; red?: number;
}) {
  const p = Math.max(0, Math.min(1, Number.isFinite(pct) ? pct : 0));
  const sw = stroke ?? Math.max(5, size * 0.07);
  const r = size / 2 - sw, c = size / 2, a0 = 135, sweep = 270;
  const tickEls = [];
  if (ticks) for (let i = 0; i <= ticks; i++) {
    const a = ((a0 + (sweep * i) / ticks) * Math.PI) / 180, r1 = r - sw - 4, r2 = r - sw - (i % 2 ? 8 : 13);
    tickEls.push(<Line key={i} x1={c + r1 * Math.cos(a)} y1={c + r1 * Math.sin(a)} x2={c + r2 * Math.cos(a)} y2={c + r2 * Math.sin(a)} stroke={C.muted} strokeWidth={1.5} />);
  }
  const na = ((a0 + sweep * p) * Math.PI) / 180, rn = r - sw - 16;
  return (
    <Svg width={size} height={size}>
      <Path d={arc(c, c, r, a0, a0 + sweep)} stroke={C.surface2} strokeWidth={sw} fill="none" strokeLinecap="round" />
      {red ? <Path d={arc(c, c, r, a0 + sweep * red, a0 + sweep)} stroke={C.danger} strokeOpacity={0.45} strokeWidth={sw} fill="none" /> : null}
      {p > 0.002 ? <Path d={arc(c, c, r, a0, a0 + sweep * p)} stroke={color} strokeWidth={sw} fill="none" strokeLinecap="round" /> : null}
      {tickEls}
      {needle ? <><Line x1={c} y1={c} x2={c + rn * Math.cos(na)} y2={c + rn * Math.sin(na)} stroke={color} strokeWidth={3} strokeLinecap="round" /><Circle cx={c} cy={c} r={6} fill={color} /></> : null}
    </Svg>
  );
}

export function Sparkline({ data, width, height, color = C.accent, min, max }: { data: number[]; width: number; height: number; color?: string; min?: number; max?: number }) {
  if (data.length < 2) return <View style={{ width, height }} />;
  const lo = min ?? Math.min(...data), hi = max ?? Math.max(...data), span = hi - lo || 1;
  const d = data.map((v, i) => `${i ? 'L' : 'M'}${(i * width) / (data.length - 1)} ${height - ((v - lo) / span) * height}`).join(' ');
  return <Svg width={width} height={height}><Path d={d} stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>;
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: S.gutter, paddingTop: 8, paddingBottom: 12, minHeight: 56 },
  back: { marginLeft: -8, marginRight: 6, padding: 4 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  card: { backgroundColor: C.surface, borderColor: C.border, borderWidth: 1, borderRadius: S.radius, padding: 16 },
  button: { borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 28, borderRadius: 14, alignSelf: 'flex-start' },
  segmented: { flexDirection: 'row', backgroundColor: C.surface2, borderRadius: 10, padding: 3 },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 30, borderRadius: 8 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, minHeight: 56 },
  divider: { borderBottomWidth: 1, borderBottomColor: C.border },
  iconBox: { width: 40, height: 40, borderRadius: 12, backgroundColor: C.surface2, alignItems: 'center', justifyContent: 'center' },
});

/** A labelled text field. `error` shows under it and marks the box. */
export function Field({ label, value, onChange, placeholder, keyboard = 'default', error, mono, hint }: {
  label: string; value: string; onChange: (t: string) => void; placeholder?: string;
  keyboard?: 'default' | 'number-pad' | 'decimal-pad'; error?: string | null; mono?: boolean; hint?: string;
}) {
  return (
    <View style={{ gap: 6 }}>
      <T v="label">{label}</T>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={C.muted}
        keyboardType={keyboard}
        accessibilityLabel={label}
        style={{ backgroundColor: C.surface2, color: C.text, borderRadius: 12, height: 48, paddingHorizontal: 14, fontFamily: mono ? F.mono : F.regular, fontSize: 16, borderWidth: 1, borderColor: error ? C.danger : 'transparent' }}
      />
      {error ? <T v="small" style={{ color: C.danger }}>{error}</T> : hint ? <T v="small">{hint}</T> : null}
    </View>
  );
}
