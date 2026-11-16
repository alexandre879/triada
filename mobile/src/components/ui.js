import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useLang } from '../lib/i18n';
import { productImage, useShop } from '../lib/shop';
import { C, F, R, money } from '../lib/theme';
import Icon from './Icon';
import { Stars } from './Stars';

/* Text: body (regular Georgian), H (Mtavruli serif headings), Caps (Mtavruli sans labels), Price (Cormorant). */
export function T({ style, bold, muted, size = 15, color, ...props }) {
  return <Text style={[{ fontFamily: bold ? F.bodyBold : F.body, fontSize: size, lineHeight: size * 1.55, color: color || (muted ? C.muted : C.ink) }, style]} {...props} />;
}
export function H({ style, size = 26, color = C.ink, ...props }) {
  return <Text accessibilityRole="header" style={[{ fontFamily: F.serif, fontSize: size, lineHeight: size * 1.25, letterSpacing: 0.3, color }, style]} {...props} />;
}
export function Caps({ style, size = 12, color = C.gold, spacing = 1.6, ...props }) {
  return <Text style={[{ fontFamily: F.caps, fontSize: size, letterSpacing: spacing, color }, style]} {...props} />;
}
export function Price({ value, size = 22, style }) {
  return <Text style={[{ fontFamily: F.price, fontSize: size, color: C.gold2 }, style]}>{money(value)}</Text>;
}

export function Button({ title, onPress, variant = 'primary', icon, disabled, loading, style, small }) {
  const primary = variant === 'primary';
  const fg = primary ? '#0b0908' : C.ink;
  return (
    <Pressable onPress={onPress} disabled={disabled || loading} accessibilityRole="button" accessibilityState={{ disabled: !!(disabled || loading) }}
      style={({ pressed }) => [s.btn, small && s.btnSmall, primary ? s.btnPrimary : variant === 'outline' ? s.btnOutline : s.btnGhost,
        (disabled || loading) && { opacity: 0.45 }, pressed && { transform: [{ scale: 0.98 }], opacity: 0.9 }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon && <Icon name={icon} size={small ? 16 : 19} color={fg} />}
          <Caps size={small ? 12 : 14} color={fg} spacing={0.6}>{title}</Caps>
        </>
      )}
    </Pressable>
  );
}

export function Chip({ label, active, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!active }}
      style={[s.chip, active && { backgroundColor: C.ink, borderColor: C.ink }]}>
      <Caps size={12.5} spacing={0.5} color={active ? '#0b0908' : C.ink2}>{label}</Caps>
    </Pressable>
  );
}

export function Card({ children, style }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function Field({ label, error, style, prefix, ...input }) {
  return (
    <View style={[{ gap: 7 }, style]}>
      {label ? <Caps size={12} spacing={0.5} color={C.ink2}>{label}</Caps> : null}
      <View style={[s.inputWrap, error && { borderColor: C.err }]}>
        {prefix ? <T style={s.prefix} muted>{prefix}</T> : null}
        <TextInput placeholderTextColor={C.faint} selectionColor={C.gold} style={s.input} {...input} />
      </View>
      {error ? <T size={12.5} color={C.err}>{error}</T> : null}
    </View>
  );
}

export function Alert({ children, tone = 'error' }) {
  const ok = tone === 'ok';
  return (
    <View style={[s.alert, ok && { backgroundColor: 'rgba(124,195,138,0.08)', borderColor: 'rgba(124,195,138,0.35)' }]} accessibilityLiveRegion="polite">
      <T size={13.5} color={ok ? C.ok : '#ffb3a9'}>{children}</T>
    </View>
  );
}

export function SectionHead({ eyebrow, title, action, href }) {
  return (
    <View style={s.sectionHead}>
      <View style={{ flex: 1, gap: 6 }}>
        {eyebrow ? <Caps>{eyebrow}</Caps> : null}
        <H size={24}>{title}</H>
      </View>
      {href ? <Link href={href} asChild><Pressable hitSlop={10}><Caps size={12.5} color={C.ink2}>{action} →</Caps></Pressable></Link> : null}
    </View>
  );
}

export function Swatches({ colors, active, onPick, size = 26 }) {
  const { config } = useShop();
  const { L } = useLang();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {colors.map(k => (
        <Pressable key={k} onPress={() => onPick?.(k)} hitSlop={6} accessibilityRole="button" accessibilityLabel={L(config.colors[k]) || k}
          accessibilityState={{ selected: k === active }}
          style={[{ width: size + 8, height: size + 8, borderRadius: 99, padding: 3, borderWidth: 1.5, borderColor: k === active ? C.gold : 'transparent' }]}>
          <View style={{ flex: 1, borderRadius: 99, backgroundColor: config.colors[k]?.hex || '#555', borderWidth: 1, borderColor: C.line2 }} />
        </Pressable>
      ))}
    </View>
  );
}

export function ProductCard({ p, width }) {
  const { t, L } = useLang();
  const badge = p.badges?.[0];
  return (
    <View style={[s.pcard, { width }]}>
    <Link href={`/product/${p.id}`} asChild>
      <Pressable accessibilityLabel={`${L(p.name)}, ${money(p.price)}`}>
        <View style={s.pmedia}>
          <Image source={productImage(p, p.colors[0])} style={StyleSheet.absoluteFill} contentFit="contain" transition={200} />
          {badge ? <View style={[s.badge, BADGE_TONE[badge]]}><Caps size={10} spacing={0.6} color={BADGE_TONE[badge].color}>{t(`badge_${badge}`)}</Caps></View> : null}
        </View>
        <View style={{ padding: 12, gap: 6 }}>
          <Caps size={12.5} spacing={0.4} color={C.ink} numberOfLines={2} style={{ lineHeight: 18 }}>{L(p.name)}</Caps>
          {p.rating?.count > 0 ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><Stars value={p.rating.avg} size={11} /><T muted size={11.5}>({p.rating.count})</T></View> : null}
          <Price value={p.price} size={20} />
        </View>
      </Pressable>
    </Link>
    </View>
  );
}

/** Grid layout for the screen width: 2 columns on phones, 3 on small tablets, 4 on large ones. */
export function useGrid(gap = 12, padding = 16) {
  const { width } = useWindowDimensions();
  const columns = width >= 1000 ? 4 : width >= 640 ? 3 : 2;
  return { columns, cardWidth: Math.floor((width - padding * 2 - gap * (columns - 1)) / columns), wide: width >= 768 };
}

const BADGE_TONE = {
  promo: { borderColor: 'rgba(229,73,60,0.55)', color: '#ffb4a9' },
  bestseller: { borderColor: 'rgba(214,179,123,0.55)', color: C.gold2 },
  new: { borderColor: 'rgba(80,104,255,0.55)', color: '#bac5ff' },
  gift: { borderColor: 'rgba(111,203,75,0.5)', color: '#bfe8ad' }
};

export function Stepper({ value, onChange, min = 1 }) {
  return (
    <View style={s.stepper}>
      <Pressable onPress={() => onChange(value - 1)} disabled={value <= min && min > 0} hitSlop={6} style={s.stepBtn} accessibilityLabel="−"><Icon name="minus" size={16} /></Pressable>
      <T bold style={{ minWidth: 26, textAlign: 'center' }}>{value}</T>
      <Pressable onPress={() => onChange(value + 1)} hitSlop={6} style={s.stepBtn} accessibilityLabel="+"><Icon name="plus" size={16} /></Pressable>
    </View>
  );
}

export const s = StyleSheet.create({
  btn: { height: 52, paddingHorizontal: 24, borderRadius: R.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  btnSmall: { height: 38, paddingHorizontal: 16 },
  btnPrimary: { backgroundColor: C.ink },
  btnOutline: { borderWidth: 1, borderColor: C.line3 },
  btnGhost: {},
  chip: { height: 38, paddingHorizontal: 16, borderRadius: R.pill, borderWidth: 1, borderColor: C.line2, justifyContent: 'center' },
  card: { backgroundColor: C.surface, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, padding: 20, gap: 14 },
  inputWrap: { flexDirection: 'row', alignItems: 'center', minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: C.line2, backgroundColor: C.bg2 },
  prefix: { paddingLeft: 16, paddingRight: 6 },
  input: { flex: 1, paddingHorizontal: 16, paddingVertical: 12, color: C.ink, fontFamily: F.body, fontSize: 16 },
  alert: { padding: 14, borderRadius: 12, backgroundColor: 'rgba(240,117,101,0.1)', borderWidth: 1, borderColor: 'rgba(240,117,101,0.35)' },
  sectionHead: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, marginBottom: 16 },
  pcard: { backgroundColor: C.surface, borderRadius: R.md, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  pmedia: { aspectRatio: 1, backgroundColor: '#1d1712' },
  badge: { position: 'absolute', top: 10, left: 10, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99, borderWidth: 1, backgroundColor: 'rgba(11,9,8,0.7)' },
  stepper: { flexDirection: 'row', alignItems: 'center', height: 44, borderRadius: R.pill, borderWidth: 1, borderColor: C.line2, paddingHorizontal: 4 },
  stepBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }
});
