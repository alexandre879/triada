/* The website's "dark luxury" palette (src/styles.css) and type, for the app. */
export const C = {
  bg: '#0b0908', bg2: '#0f0c0a', surface: '#14100d', surface2: '#1b1612', surface3: '#241d18',
  ink: '#f3ece2', ink2: '#d3c8ba', muted: '#9a8e80', faint: '#6e6458',
  line: 'rgba(243,236,226,0.08)', line2: 'rgba(243,236,226,0.15)', line3: 'rgba(243,236,226,0.3)',
  gold: '#d6b37b', gold2: '#f1dcb4', gold3: '#a98450', ok: '#7cc38a', err: '#f07565',
  red: '#e5493c', blue: '#5068ff', green: '#6fcb4b'
};

// Georgian headings and labels are Mtavruli (same-height capitals) — "Triada Mtavruli" fonts, as on the website.
// Body text stays regular Georgian. Latin characters fall back to the system font.
export const F = {
  serif: 'TriadaSerif',      // headings (Mtavruli serif)
  caps: 'TriadaCaps',        // buttons, labels, tabs (Mtavruli sans)
  body: 'NotoGeorgian',
  bodyBold: 'NotoGeorgianSemiBold',
  price: 'Cormorant'         // prices, like the website
};

export const FONT_FILES = {
  TriadaSerif: require('../../assets/fonts/TriadaMtavruliSerif-Regular.ttf'),
  TriadaCaps: require('../../assets/fonts/TriadaMtavruliSans-SemiBold.ttf'),
  NotoGeorgian: require('../../assets/fonts/NotoSansGeorgian-Regular.ttf'),
  NotoGeorgianSemiBold: require('../../assets/fonts/NotoSansGeorgian-SemiBold.ttf'),
  Cormorant: require('../../assets/fonts/CormorantGaramond-Medium.ttf')
};

export const R = { sm: 12, md: 18, lg: 24, pill: 999 };

export const STATUS_COLORS = {
  new: '#8fa2ff', confirmed: '#d6b37b', in_production: '#e8a25c', shipped: '#7fc6e0', delivered: '#7cc38a', cancelled: '#f07565'
};

export const money = n => {
  const v = Number(n) || 0;
  return `${Number.isInteger(v) ? v : v.toFixed(2)} ₾`;
};
