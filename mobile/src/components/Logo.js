import Svg, { Circle, G, Path } from 'react-native-svg';

/* The Triada mark (backend/shop/static/shop/logo.svg). */
export default function Logo({ size = 36 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityLabel="ტრიადა • Triad">
      <G strokeLinecap="round">
        <Path d="M14 70 L39 22" stroke="#171310" strokeWidth={17} /><Path d="M61 22 L86 70" stroke="#171310" strokeWidth={17} />
        <Path d="M24 86 L76 86" stroke="#171310" strokeWidth={17} />
        <Path d="M14 70 L39 22" stroke="#e03a2b" strokeWidth={13} /><Path d="M61 22 L86 70" stroke="#2c48dc" strokeWidth={13} />
        <Path d="M24 86 L76 86" stroke="#6fd630" strokeWidth={13} />
      </G>
      <Path d="M38 44 L50 30 L58 46 Z" fill="#7f2620" /><Path d="M33 74 L41 52 L45 74 Z" fill="#46801f" />
      <Path d="M55 74 L66 58 L72 74 Z" fill="#1c2b80" />
      <Path d="M41 42 L66 57 L41 72 Z" fill="#171310" stroke="#f4f1ec" strokeWidth={3.2} strokeLinejoin="round" />
      <Path d="M43 44 L55 69" stroke="#f4f1ec" strokeWidth={1.8} />
      <Circle cx={48.5} cy={55.5} r={3.6} fill="#171310" stroke="#f4f1ec" strokeWidth={1.8} />
    </Svg>
  );
}
