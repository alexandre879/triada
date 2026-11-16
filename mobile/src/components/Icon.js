import Svg, { Circle, Path, Rect } from 'react-native-svg';

/* The website's line icons (src/components/Icon.jsx), drawn with react-native-svg. */
const P = d => <Path d={d} />;
const PATHS = {
  home: <>{P('M4 11 12 4l8 7')}{P('M6 9.5V20h12V9.5')}{P('M10 20v-5h4v5')}</>,
  shop: <>{P('M4 8h16l-1.2 12H5.2L4 8Z')}{P('M9 8V6.5a3 3 0 0 1 6 0V8')}</>,
  search: <><Circle cx="11" cy="11" r="7" />{P('m20 20-3.5-3.5')}</>,
  bag: <>{P('M5 8h14l-1 12H6L5 8Z')}{P('M9 8V6a3 3 0 0 1 6 0v2')}</>,
  user: <><Circle cx="12" cy="8" r="4" />{P('M4.5 20c1.4-3.6 4.3-5.4 7.5-5.4s6.1 1.8 7.5 5.4')}</>,
  logout: <>{P('M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4')}{P('M10 8l-4 4 4 4M6 12h10')}</>,
  locate: <><Circle cx="12" cy="12" r="7" /><Circle cx="12" cy="12" r="2.5" />{P('M12 2v3M12 19v3M2 12h3M19 12h3')}</>,
  heart: P('M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z'),
  share: <>{P('M12 3v12')}{P('m7 8 5-5 5 5')}{P('M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6')}</>,
  close: P('M6 6l12 12M18 6 6 18'),
  plus: P('M12 5v14M5 12h14'),
  minus: P('M5 12h14'),
  arrow: P('M5 12h14M13 6l6 6-6 6'),
  back: P('M19 12H5M11 6l-6 6 6 6'),
  check: P('m5 12 5 5L20 7'),
  shield: <>{P('M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6l-7-3Z')}{P('m9 12 2 2 4-4')}</>,
  pin: <>{P('M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12Z')}<Circle cx="12" cy="9" r="2.5" /></>,
  phone: P('M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2'),
  clock: <><Circle cx="12" cy="12" r="9" />{P('M12 7v5l3 2')}</>,
  card: <><Rect x="3" y="5" width="18" height="14" rx="2" />{P('M3 10h18M7 15h3')}</>,
  tag: <>{P('M3 12V4h8l10 10-8 8L3 12Z')}<Circle cx="7.5" cy="8.5" r="1.5" /></>,
  truck: <>{P('M3 7h11v9H3zM14 10h4l3 3v3h-7z')}<Circle cx="7" cy="18" r="1.8" /><Circle cx="17" cy="18" r="1.8" /></>,
  sparkle: P('M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z'),
  globe: <><Circle cx="12" cy="12" r="9" />{P('M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z')}</>
};

export default function Icon({ name, size = 22, color = '#f3ece2', strokeWidth = 1.7 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {PATHS[name]}
    </Svg>
  );
}
