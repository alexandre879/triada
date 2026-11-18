import { useState } from 'react';
import { COLORS, CONFIG, CORP_TIERS, FAQ, TIKTOK } from '../data.js';
import { useCatalog } from '../lib/catalog.jsx';
import { useLang } from '../lib/i18n.jsx';
import Icon from './Icon.jsx';
import ProductArt from './ProductArt.jsx';
import { photoProps } from '../lib/media.js';

export function Ticker() {
  const { t } = useLang();
  const items = t('ticker');
  return (
    <div className="ticker" aria-hidden="true">
      <div className="ticker-track">
        {[...items, ...items, ...items].map((x, i) => <span key={i}>{x}</span>)}
      </div>
    </div>
  );
}

export function PromoBand() {
  const { t } = useLang();
  return (
    <section className="promo" id="promo">
      <div className="wrap promo-grid">
        <div className="promo-copy" data-reveal>
          <p className="eyebrow light">{t('promo_eyebrow')}</p>
          <h2><span>{t('promo_title')}</span><b className="promo-price">25 ₾</b></h2>
          <p>{t('promo_text')}</p>
          <a className="btn btn-light btn-lg" href="/shop/belts">{t('promo_cta')} <Icon name="arrow" /></a>
        </div>
        <div className="promo-art" data-reveal>
          <ProductArt className="pa pa-1" type="beltCroc" color="espresso" />
          <ProductArt className="pa pa-2" type="belt" color="forest" />
          <ProductArt className="pa pa-3" type="beltBuffalo" color="cognac" />
        </div>
      </div>
    </section>
  );
}

const TEASER_COLORS = ['cognac', 'black', 'forest', 'burgundy', 'navy'];
const FONTS = ['classic', 'modern', 'block'];

export function PersonalizeTeaser() {
  const { t } = useLang();
  const [text, setText] = useState('GIORGI');
  const [color, setColor] = useState('cognac');
  const [font, setFont] = useState('block');

  return (
    <section className="section" id="personalize">
      <div className="wrap teaser-grid">
        <div className="teaser-stage" data-reveal>
          <ProductArt className="teaser-art" type="belt" color={color} text={text} font={font} />
          <div className="teaser-controls">
            <label className="field">
              <span>{t('pers_try')}</span>
              <input value={text} maxLength={CONFIG.maxEngraving} onChange={e => setText(e.target.value)} placeholder={t('personalize_ph')} />
            </label>
            <div className="teaser-row">
              <div className="swatches">
                {TEASER_COLORS.map(c => (
                  <button key={c} className={`swatch sm ${c === color ? 'is-active' : ''}`} style={{ '--sw': COLORS[c].hex }} onClick={() => setColor(c)} aria-label={COLORS[c].en} />
                ))}
              </div>
              <div className="fonts">
                {FONTS.map(f => (
                  <button key={f} className={`font-chip font-${f} ${f === font ? 'is-active' : ''}`} onClick={() => setFont(f)}>{t(`font_${f}`)}</button>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="teaser-copy" data-reveal>
          <p className="eyebrow">{t('pers_eyebrow')}</p>
          <h2>{t('pers_title')}</h2>
          <p className="lead">{t('pers_text')}</p>
          <ul className="checks">
            {t('pers_points').map(x => <li key={x}><Icon name="check" />{x}</li>)}
          </ul>
          <p className="fee">{t('pers_fee', CONFIG.engravingFee)}</p>
          <a className="btn btn-primary btn-lg" href={`/personalize?item=belt-classic&text=${encodeURIComponent(text)}`}>{t('pers_cta')} <Icon name="arrow" /></a>
        </div>
      </div>
    </section>
  );
}

const PILLAR_COLORS = ['var(--t-red)', 'var(--t-blue)', 'var(--t-green)'];

export function Pillars() {
  const { t } = useLang();
  return (
    <section className="section pillars-sec">
      <div className="wrap">
        <div className="section-head" data-reveal><div><p className="eyebrow">03 — {t('philosophy')}</p><h2>{t('pillars_title')}</h2></div></div>
        <div className="pillars">
          {t('pillars').map((p, i) => (
            <article key={p.t} className="pillar" style={{ '--c': PILLAR_COLORS[i] }} data-reveal>
              <span className="pillar-num">0{i + 1}</span>
              <h3>{p.t}</h3>
              <p>{p.d}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Home page teaser for the corporate page. */
export function CorporateBand() {
  const { t } = useLang();
  return (
    <section className="corp-hero" id="corporate">
      <div className="wrap corp-hero-grid">
        <div data-reveal>
          <p className="eyebrow light">{t('corp_eyebrow')}</p>
          <h2 className="corp-title">{t('corp_title')}</h2>
          <p className="lead">{t('corp_sub')}</p>
          <div className="tiers mini">
            {CORP_TIERS.map(x => <div key={x.qty} className="tier"><b>−{x.disc}</b><span>{x.qty} {t('tier_pcs')}</span></div>)}
          </div>
          <a className="btn btn-light btn-lg" href="/corporate">{t('learn_more')} <Icon name="arrow" /></a>
        </div>
        <div className="corp-art" data-reveal>
          <ProductArt className="ca-1" type="wallet" color="black" text="LOGO" font="block" />
          <ProductArt className="ca-2" type="cardholder" color="navy" text="LOGO" font="block" />
          <ProductArt className="ca-3" type="nardiCustom" color="wenge" text="YOUR BRAND" font="block" />
        </div>
      </div>
    </section>
  );
}

export function TikTokSection() {
  const { t, L } = useLang();
  return (
    <section className="section tt-sec" id="tiktok">
      <div className="wrap">
        <div className="tt-head" data-reveal>
          <div className="tt-id">
            <span className="tt-avatar"><img src="/img/logo-192.webp" alt="" width="66" height="66" /></span>
            <div>
              <h2>{t('tt_title')}</h2>
              <p>{t('tt_sub')}</p>
              <div className="tt-stats">
                <span><b>{CONFIG.stats.followers}</b> {t('stat_followers')}</span>
                <span><b>{CONFIG.stats.likes}</b> {t('stat_likes')}</span>
              </div>
            </div>
          </div>
          <a className="btn btn-tt btn-lg" href={CONFIG.tiktok} target="_blank" rel="noopener noreferrer"><Icon name="tiktok" /> {t('tt_follow')}</a>
        </div>
        <div className="tt-row">
          {TIKTOK.map(v => (
            <a key={v.id} className="tt-card" href={`${CONFIG.tiktok}/video/${v.id}`} target="_blank" rel="noopener noreferrer">
              <img {...photoProps(v.img)} alt="" loading="lazy" />
              <span className="tt-plays"><Icon name="play" /> {v.plays}</span>
              <span className="tt-play"><Icon name="play" /></span>
              <span className="tt-cap">{L(v)}</span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Story() {
  const { t } = useLang();
  return (
    <section className="section" id="story">
      <div className="wrap story-grid">
        <div className="story-photos" data-reveal>
          <figure><img src="/img/tt-machines.webp" alt="" loading="lazy" /></figure>
          <figure><img src="/img/tt-croc-hide.webp" alt="" loading="lazy" /></figure>
        </div>
        <div className="story-copy" data-reveal>
          <p className="eyebrow">{t('story_eyebrow')}</p>
          <h2>{t('story_title')}</h2>
          <p className="lead">{t('story_text')}</p>
          <blockquote className="motto">{t('motto')}</blockquote>
          <div className="btn-row">
            <a className="btn btn-primary btn-lg" href="/about">{t('story_cta')} <Icon name="arrow" /></a>
            <a className="btn btn-outline btn-lg" href={CONFIG.tiktok} target="_blank" rel="noopener noreferrer"><Icon name="tiktok" /> {CONFIG.tiktokHandle}</a>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Faq({ limit, more = false }) {
  const { t, L } = useLang();
  const items = limit ? FAQ.slice(0, limit) : FAQ;
  return (
    <section className="section faq-sec" id="faq">
      <div className="wrap">
        <div className="section-head center-head" data-reveal><div><p className="eyebrow">{t('help')}</p><h2>{t('faq_title')}</h2></div></div>
        <div className="faq-list" data-reveal>
          {items.map((f, i) => (
            <details key={i} className="acc" open={i === 0}>
              <summary>{L(f.q)}<Icon name="plus" /></summary>
              <div className="acc-body">{L(f.a)}</div>
            </details>
          ))}
        </div>
        {more && <div className="show-more"><a className="btn btn-outline" href="/help#faq">{t('faq_more')} <Icon name="arrow" /></a></div>}
      </div>
    </section>
  );
}

/** Right under the hero: the four reasons a first-time customer can buy with confidence. */
export function TrustBar() {
  const { t } = useLang();
  useCatalog(); // the free-delivery threshold comes from the server
  const items = [
    ['truck', CONFIG.freeShipFrom > 0 ? t('trust_free_ship', CONFIG.freeShipFrom) : t('trust_delivery')],
    ['card', t('trust_cod')],
    ['hand', t('trust_handmade')],
    ['ret', t('trust_returns')]
  ];
  return (
    <section className="trust-bar" aria-label={t('trust_label')}>
      <ul className="wrap">
        {items.map(([icon, text]) => <li key={icon}><Icon name={icon} /><span>{text}</span></li>)}
      </ul>
    </section>
  );
}
