/* ==========================================================================
   TRIADA — product illustrations
   Every product is drawn as SVG so colour and personalisation preview live.
   Replace with real photography later via product.images if you like.
   ========================================================================== */
const Art = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hexToRgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgbToHex = (r, g, b) => '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  const shade = (hex, amt) => {
    const [r, g, b] = hexToRgb(hex);
    const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
    return rgbToHex(r + (t - r) * p, g + (t - g) * p, b + (t - b) * p);
  };
  const lum = hex => { const [r, g, b] = hexToRgb(hex).map(v => v / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const FONTS = {
    classic: { family: "'Cormorant Garamond','Noto Serif Georgian',Georgia,serif", weight: 600, style: 'italic', spacing: 1, upper: false },
    modern: { family: "'Inter','Noto Sans Georgian',system-ui,sans-serif", weight: 600, style: 'normal', spacing: 2, upper: false },
    block: { family: "'Inter','Noto Sans Georgian',system-ui,sans-serif", weight: 800, style: 'normal', spacing: 4, upper: true }
  };

  /* Debossed / foil text. Dark leather gets gold foil so it stays readable. */
  function engrave(text, x, y, size, base, fontKey = 'classic', extra = '') {
    if (!text) return '';
    const f = FONTS[fontKey] || FONTS.classic;
    const str = esc(f.upper ? text.toUpperCase() : text);
    const dark = lum(base) < 0.21; // dark leathers get gold foil, lighter ones a blind deboss
    const fill = dark ? 'url(#foil)' : shade(base, -0.5);
    const hi = dark ? 'rgba(0,0,0,.55)' : shade(base, 0.35);
    const common = `x="${x}" text-anchor="middle" dominant-baseline="middle" font-family="${f.family}" font-weight="${f.weight}" font-style="${f.style}" font-size="${size}" letter-spacing="${f.spacing}" ${extra}`;
    return `<text ${common} y="${y + 1}" fill="${hi}" opacity=".55">${str}</text><text ${common} y="${y}" fill="${fill}">${str}</text>`;
  }

  // contact shadow — tuned for the dark storefront
  const shadow = (cx, cy, rx, ry = 14, o = 0.6) =>
    `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#000" opacity="${o}" filter="url(#soft)"/>`;

  const stitch = (d, base, w = 1.6) =>
    `<path d="${d}" fill="none" stroke="${shade(base, lum(base) < 0.12 ? 0.32 : 0.42)}" stroke-width="${w}" stroke-dasharray="5 4" stroke-linecap="round" opacity=".9"/>`;

  /* The triad mark, debossed */
  const mark = (x, y, s, base) =>
    `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${shade(base, -0.45)}" stroke-width="2.4" stroke-linecap="round" opacity=".7">
      <path d="M-9 7 L-1 -8"/><path d="M2 -8 L10 6"/><path d="M-6 11 L8 11"/></g>`;

  /* ---------------- BELTS ---------------- */
  function belt(o, variant = 'classic') {
    const c = o.hex, d = shade(c, -0.38);
    const h = variant === 'buffalo' ? 58 : 50;
    const y0 = 200 - h / 2, y1 = 200 + h / 2;
    const strap = `M64 ${y0} H330 C350 ${y0} 368 ${y0 + h * 0.3} 376 200 C368 ${y1 - h * 0.3} 350 ${y1} 330 ${y1} H64 Z`;
    const st = `M66 ${y0 + 7} H330 C346 ${y0 + 7} 360 ${y0 + h * 0.34} 366 200 C360 ${y1 - h * 0.34} 346 ${y1 - 7} 330 ${y1 - 7} H66`;
    const stB = `M66 ${y1 - 7} H330`;
    const metal = variant === 'buffalo' ? 'url(#brassAntique)' : (variant === 'croc' ? 'url(#steel)' : 'url(#brass)');
    const prong = variant === 'croc' ? '#bdbab4' : (variant === 'buffalo' ? '#8c6a3a' : '#c9a25a');
    const holes = [262, 282, 302, 322].map(x => `<circle cx="${x}" cy="200" r="3.6" fill="${shade(c, -0.7)}"/><circle cx="${x}" cy="200.8" r="3.6" fill="none" stroke="${shade(c, 0.3)}" stroke-opacity=".35"/>`).join('');
    const tex = variant === 'croc' ? `<path d="${strap}" fill="url(#croc)" opacity=".75"/>` : '';
    const grain = variant === 'buffalo' ? 'grainCoarse' : 'grain';
    return `
      ${shadow(205, 318, 150, 16)}
      <g transform="rotate(-22 200 200)">
        <path d="${strap}" fill="${c}" filter="url(#${grain})"/>
        ${tex}
        <path d="${strap}" fill="url(#sheen)"/>
        ${stitch(st, c)}
        ${holes}
        <!-- strap end behind buckle -->
        <rect x="26" y="${y0 + 4}" width="44" height="${h - 8}" rx="4" fill="${d}" filter="url(#${grain})"/>
        <!-- buckle -->
        <rect x="20" y="${y0 - 14}" width="52" height="${h + 28}" rx="13" fill="none" stroke="${metal}" stroke-width="9"/>
        <rect x="20" y="${y0 - 14}" width="52" height="${h + 28}" rx="13" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="1.5"/>
        <line x1="26" y1="200" x2="80" y2="200" stroke="${prong}" stroke-width="5" stroke-linecap="round"/>
        <!-- keeper -->
        <rect x="88" y="${y0 - 4}" width="18" height="${h + 8}" rx="4" fill="${d}" filter="url(#${grain})"/>
        <rect x="88" y="${y0 - 4}" width="18" height="${h + 8}" rx="4" fill="url(#sheen)"/>
        ${engrave(o.text, 188, 200, variant === 'buffalo' ? 22 : 20, c, o.font)}
      </g>`;
  }

  /* ---------------- WALLETS ---------------- */
  function wallet(o, croc = false) {
    const c = o.hex;
    const body = 'M108 116 H300 Q314 116 314 130 V276 Q314 290 300 290 H108 Q96 290 96 278 V128 Q96 116 108 116 Z';
    return `
      ${shadow(205, 312, 120, 14)}
      <g transform="rotate(-7 205 205)">
        <!-- interior peeking -->
        <rect x="104" y="108" width="206" height="172" rx="14" fill="${shade(c, 0.12)}" filter="url(#grain)"/>
        <rect x="118" y="104" width="120" height="10" rx="3" fill="${shade(c, 0.22)}"/>
        <rect x="126" y="100" width="98" height="8" rx="3" fill="${shade(c, 0.3)}"/>
        <path d="${body}" fill="${c}" filter="url(#grain)"/>
        ${croc ? `<path d="${body}" fill="url(#croc)" opacity=".75"/>` : ''}
        <path d="${body}" fill="url(#sheen)"/>
        <rect x="96" y="116" width="22" height="174" rx="11" fill="url(#fold)"/>
        ${stitch('M124 125 H298 Q305 125 305 132 V274 Q305 281 298 281 H124', c)}
        ${mark(276, 256, 1, c)}
        ${engrave(o.text, 212, 202, 24, c, o.font)}
      </g>`;
  }

  function walletLong(o) {
    const c = o.hex, d = shade(c, -0.25);
    const body = 'M76 132 H316 Q330 132 330 146 V262 Q330 276 316 276 H76 Q62 276 62 262 V146 Q62 132 76 132 Z';
    return `
      ${shadow(205, 300, 150, 14)}
      <g transform="rotate(-6 200 205)">
        <path d="${body}" fill="${c}" filter="url(#grain)"/>
        <path d="${body}" fill="url(#sheen)"/>
        ${stitch('M74 141 H318 Q321 141 321 144 V264 Q321 267 318 267 H74 Q71 267 71 264 V144 Q71 141 74 141 Z', c)}
        <path d="M290 172 H344 A32 32 0 0 1 344 236 H290 Z" fill="${d}" filter="url(#grain)"/>
        <path d="M290 172 H344 A32 32 0 0 1 344 236 H290 Z" fill="url(#sheen)"/>
        ${stitch('M292 180 H344 A24 24 0 0 1 344 228 H292', d, 1.4)}
        <circle cx="342" cy="204" r="11" fill="url(#steel)"/><circle cx="342" cy="204" r="4" fill="#8d8a84"/>
        ${mark(100, 248, 1, c)}
        ${engrave(o.text, 180, 205, 24, c, o.font)}
      </g>`;
  }

  function cardholder(o) {
    const c = o.hex, d = shade(c, -0.18);
    return `
      ${shadow(202, 312, 105, 13)}
      <g transform="rotate(-6 200 210)">
        <!-- card -->
        <rect x="142" y="86" width="124" height="80" rx="8" fill="#efe9de"/>
        <rect x="142" y="104" width="124" height="14" fill="#2d2a27" opacity=".85"/>
        <rect x="156" y="128" width="20" height="15" rx="3" fill="#d4b26a"/>
        <rect x="126" y="96" width="124" height="80" rx="8" fill="#2c48dc" opacity=".92"/>
        <rect x="138" y="140" width="22" height="16" rx="3" fill="#e6c77a"/>
        <!-- holder -->
        <rect x="114" y="126" width="176" height="166" rx="16" fill="${c}" filter="url(#grain)"/>
        <rect x="114" y="126" width="176" height="166" rx="16" fill="url(#sheen)"/>
        <path d="M114 186 H170 A32 32 0 0 0 234 186 H290 V276 Q290 292 274 292 H130 Q114 292 114 276 Z" fill="${d}" filter="url(#grain)"/>
        <path d="M114 186 H170 A32 32 0 0 0 234 186 H290 V276 Q290 292 274 292 H130 Q114 292 114 276 Z" fill="url(#sheen)"/>
        ${stitch('M123 135 V276 Q123 283 130 283 H274 Q281 283 281 276 V135', c)}
        ${engrave(o.text, 202, 254, 22, d, o.font)}
      </g>`;
  }

  function passport(o) {
    const c = o.hex;
    const body = 'M128 78 H286 Q300 78 300 92 V310 Q300 324 286 324 H128 Q114 324 114 310 V92 Q114 78 128 78 Z';
    return `
      ${shadow(208, 338, 105, 12)}
      <g transform="rotate(-5 207 200)">
        <rect x="120" y="72" width="186" height="248" rx="14" fill="${shade(c, 0.1)}"/>
        <path d="${body}" fill="${c}" filter="url(#grain)"/>
        <path d="${body}" fill="url(#sheen)"/>
        <rect x="114" y="78" width="16" height="246" rx="8" fill="url(#fold)"/>
        ${stitch('M134 87 H284 Q291 87 291 94 V308 Q291 315 284 315 H134', c)}
        <g transform="translate(207 168)" fill="none" stroke="${lum(c) < 0.09 ? 'url(#foil)' : shade(c, -0.45)}" stroke-width="2.2" opacity=".85">
          <circle r="30"/><circle r="24" stroke-width="1"/>
          ${borjgaliArms(0.42)}
        </g>
        ${engrave(o.text, 207, 262, 22, c, o.font)}
      </g>`;
  }

  function keychain(o) {
    const c = o.hex;
    return `
      ${shadow(204, 340, 60, 10)}
      <g transform="rotate(10 200 200)">
        <circle cx="200" cy="86" r="38" fill="none" stroke="url(#steel)" stroke-width="7"/>
        <circle cx="200" cy="86" r="38" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="1.2"/>
        <rect x="192" y="116" width="16" height="30" rx="8" fill="none" stroke="url(#steel)" stroke-width="5"/>
        <rect x="160" y="134" width="80" height="200" rx="40" fill="${c}" filter="url(#grain)"/>
        <rect x="160" y="134" width="80" height="200" rx="40" fill="url(#sheen)"/>
        <circle cx="200" cy="164" r="8" fill="${shade(c, -0.7)}"/>
        <circle cx="200" cy="164" r="11" fill="none" stroke="url(#steel)" stroke-width="3"/>
        ${stitch('M169 178 V294 A31 31 0 0 0 231 294 V178', c)}
        ${engrave(o.text, 200, 252, 20, c, o.font, 'transform="rotate(-90 200 252)"')}
      </g>`;
  }

  function bag(o) {
    const c = o.hex, d = shade(c, -0.12);
    const flap = 'M100 186 Q100 166 122 166 H278 Q300 166 300 186 V246 Q300 266 280 268 Q200 278 120 268 Q100 266 100 246 Z';
    return `
      ${shadow(200, 342, 120, 14)}
      <path d="M116 178 C100 40 300 40 284 178" fill="none" stroke="${shade(c, -0.2)}" stroke-width="14" stroke-linecap="round" filter="url(#grain)"/>
      <path d="M116 178 C100 40 300 40 284 178" fill="none" stroke="${shade(c, 0.35)}" stroke-width="1.3" stroke-dasharray="5 4" opacity=".7"/>
      <rect x="104" y="172" width="20" height="16" rx="5" fill="none" stroke="url(#brass)" stroke-width="4"/>
      <rect x="276" y="172" width="20" height="16" rx="5" fill="none" stroke="url(#brass)" stroke-width="4"/>
      <rect x="92" y="170" width="216" height="158" rx="24" fill="${c}" filter="url(#grain)"/>
      <rect x="92" y="170" width="216" height="158" rx="24" fill="url(#sheen)"/>
      ${stitch('M101 196 V306 Q101 319 114 319 H286 Q299 319 299 306 V196', c)}
      <path d="${flap}" fill="${d}" filter="url(#grain)"/>
      <path d="${flap}" fill="url(#sheen)"/>
      ${stitch('M108 186 Q108 174 122 174 H278 Q292 174 292 186 V244 Q292 258 278 260 Q200 270 122 260 Q108 258 108 244 Z', d)}
      <rect x="188" y="254" width="24" height="24" rx="5" fill="url(#brass)"/>
      <rect x="194" y="260" width="12" height="12" rx="2" fill="${shade(c, -0.5)}"/>
      ${engrave(o.text, 200, 218, 22, d, o.font)}`;
  }

  /* ---------------- NARDI ---------------- */
  function borjgaliArms(scale = 1, fill = 'none') {
    let s = '';
    for (let i = 0; i < 7; i++) {
      s += `<path transform="rotate(${(360 / 7) * i}) scale(${scale})" d="M0 -9 C12 -20 30 -30 24 -52 C17 -38 4 -28 -7 -16 Z" fill="${fill}"/>`;
    }
    return s + `<circle r="${7 * scale}" fill="${fill}"/>`;
  }

  function nardi(o, custom = false) {
    const c = o.hex;
    const inlay = '#ecd7aa';
    const corner = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})" fill="${inlay}" opacity=".9"><path d="M0 0 L14 0 Q8 4 4 14 L0 14 Z"/><circle cx="18" cy="4" r="2.2"/><circle cx="4" cy="18" r="2.2"/></g>`;
    const dots = custom ? Array.from({ length: 26 }, (_, i) => `<circle cx="${84 + i * 9.3}" cy="118" r="1.6"/><circle cx="${84 + i * 9.3}" cy="282" r="1.6"/>`).join('') : '';
    return `
      ${shadow(200, 330, 160, 14)}
      <g transform="rotate(-4 200 200)">
        <rect x="54" y="112" width="292" height="210" rx="10" fill="${shade(c, -0.35)}"/>
        <rect x="54" y="96" width="292" height="210" rx="10" fill="${c}" filter="url(#wood)"/>
        <rect x="54" y="96" width="292" height="210" rx="10" fill="url(#sheen)"/>
        <rect x="68" y="110" width="264" height="182" rx="4" fill="none" stroke="${shade(c, -0.4)}" stroke-width="2.5"/>
        <rect x="72" y="114" width="256" height="174" rx="3" fill="none" stroke="${inlay}" stroke-opacity=".55" stroke-width="1"/>
        <g fill="${inlay}" opacity=".8">${dots}</g>
        ${corner(76, 122, 0)}${corner(324, 122, 90)}${corner(324, 280, 180)}${corner(76, 280, 270)}
        <g transform="translate(200 ${custom ? 180 : 196})" stroke="${inlay}" fill="none" stroke-width="2.4">
          <circle r="${custom ? 46 : 62}" />
          <circle r="${custom ? 40 : 55}" stroke-width="1"/>
          <g fill="${inlay}" stroke="none">${borjgaliArms(custom ? 0.68 : 0.92, inlay)}</g>
        </g>
        ${o.text ? engraveWood(o.text, 200, custom ? 256 : 274, custom ? 26 : 16, o.font) : ''}
      </g>`;
  }

  function engraveWood(text, x, y, size, fontKey) {
    const f = FONTS[fontKey] || FONTS.classic;
    const str = esc(f.upper ? text.toUpperCase() : text);
    return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle" font-family="${f.family}" font-weight="${f.weight}" font-style="${f.style}" font-size="${size}" letter-spacing="${f.spacing}" fill="#ecd7aa">${str}</text>`;
  }

  /* ---------------- GIFT SET ---------------- */
  function giftset(o) {
    // open kraft gift box: back rim → items → front face (so items sit inside)
    return `
      ${shadow(200, 350, 170, 14)}
      <path d="M46 238 L70 206 H330 L354 238 Z" fill="#9b7650"/>
      <path d="M58 238 L76 214 H324 L342 238 Z" fill="#6f5235"/>
      <g transform="translate(-40 6) scale(.9)">${wallet({ ...o, text: o.text })}</g>
      <g transform="translate(178 78) scale(.6)">${cardholder({ ...o, text: '' })}</g>
      <g transform="translate(262 92) scale(.5)">${keychain({ ...o, text: '' })}</g>
      <rect x="38" y="236" width="324" height="104" rx="8" fill="#c9a77c"/>
      <rect x="38" y="236" width="324" height="104" rx="8" fill="url(#sheen)"/>
      <rect x="38" y="236" width="324" height="10" rx="4" fill="#dcbf97"/>
      <rect x="188" y="236" width="24" height="104" fill="#7a2230"/>
      <rect x="188" y="236" width="24" height="104" fill="url(#sheen)"/>
      <g transform="translate(200 288)" fill="none" stroke="#7a5a3a" stroke-width="2" opacity=".55">
        <path d="M-150 -18 L-138 -30"/><path d="M138 -30 L150 -18"/>
      </g>`;
  }

  /* ---------------- LOGO (Triad mark) ---------------- */
  function logo(size = 40, title = 'Triada') {
    return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="${esc(title)}">
      <g stroke-linecap="round">
        <path d="M14 70 L39 22" stroke="#171310" stroke-width="17"/>
        <path d="M61 22 L86 70" stroke="#171310" stroke-width="17"/>
        <path d="M24 86 L76 86" stroke="#171310" stroke-width="17"/>
        <path d="M14 70 L39 22" stroke="#e03a2b" stroke-width="13"/>
        <path d="M61 22 L86 70" stroke="#2c48dc" stroke-width="13"/>
        <path d="M24 86 L76 86" stroke="#6fd630" stroke-width="13"/>
      </g>
      <path d="M38 44 L50 30 L58 46 Z" fill="#7f2620"/>
      <path d="M33 74 L41 52 L45 74 Z" fill="#46801f"/>
      <path d="M55 74 L66 58 L72 74 Z" fill="#1c2b80"/>
      <path d="M41 42 L66 57 L41 72 Z" fill="#171310" stroke="#f4f1ec" stroke-width="3.2" stroke-linejoin="round"/>
      <path d="M43 44 L55 69" stroke="#f4f1ec" stroke-width="1.8"/>
      <circle cx="48.5" cy="55.5" r="3.6" fill="#171310" stroke="#f4f1ec" stroke-width="1.8"/>
    </svg>`;
  }

  const RENDER = {
    belt: o => belt(o, 'classic'),
    beltCroc: o => belt(o, 'croc'),
    beltBuffalo: o => belt(o, 'buffalo'),
    wallet: o => wallet(o, false),
    walletCroc: o => wallet(o, true),
    walletLong, cardholder, passport, keychain, bag,
    nardi: o => nardi(o, false),
    nardiCustom: o => nardi(o, true),
    giftset
  };

  // zoomed "detail" crops per art type
  const DETAIL = {
    belt: '10 90 190 190', beltCroc: '150 120 170 170', beltBuffalo: '10 90 190 190',
    wallet: '170 170 150 150', walletCroc: '150 140 170 170', walletLong: '250 140 130 130',
    cardholder: '110 150 180 180', passport: '140 110 140 140', keychain: '140 40 140 140',
    bag: '140 180 130 130', nardi: '120 110 160 160', nardiCustom: '110 120 180 180', giftset: '40 60 220 220'
  };

  function render(type, opts = {}) {
    const fn = RENDER[type] || RENDER.belt;
    const vb = opts.view === 'detail' ? (DETAIL[type] || '0 0 400 400') : '0 0 400 400';
    const label = esc(opts.label || type);
    return `<svg class="art" viewBox="${vb}" role="img" aria-label="${label}" preserveAspectRatio="xMidYMid meet">${fn({ hex: opts.hex || '#8c4b22', text: (opts.text || '').trim(), font: opts.font || 'classic' })}</svg>`;
  }

  return { render, logo, shade, lum };
})();

export default Art;
