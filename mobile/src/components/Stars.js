import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { C } from '../lib/theme';

const STAR = 'M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8Z';
const Row = ({ size, fill }) => (
  <View style={{ flexDirection: 'row', gap: 1 }}>
    {[0, 1, 2, 3, 4].map(i => <Svg key={i} width={size} height={size} viewBox="0 0 24 24"><Path d={STAR} fill={fill} /></Svg>)}
  </View>
);

/** 0–5 stars, partly filled for averages like 4.6. */
export function Stars({ value = 0, size = 14 }) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  return (
    <View accessible accessibilityLabel={`${value} / 5`} style={{ alignSelf: 'flex-start' }}>
      <Row size={size} fill={C.line3} />
      <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct}%`, overflow: 'hidden' }}><Row size={size} fill={C.gold} /></View>
    </View>
  );
}

export function StarInput({ value, onChange, size = 34, label }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {[1, 2, 3, 4, 5].map(n => (
        <Pressable key={n} onPress={() => onChange(n)} hitSlop={4} accessibilityRole="radio" accessibilityState={{ checked: value === n }} accessibilityLabel={`${n}`}>
          <Svg width={size} height={size} viewBox="0 0 24 24"><Path d={STAR} fill={value >= n ? C.gold : C.line3} /></Svg>
        </Pressable>
      ))}
    </View>
  );
}
