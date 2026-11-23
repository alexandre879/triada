import { useEffect, useState } from 'react';
import { COLORS, CONFIG } from '../data.js';
import { byId, useCatalog } from '../lib/catalog.jsx';
import { useLang } from '../lib/i18n.jsx';
import { money } from '../lib/store.jsx';
import Icon from './Icon.jsx';
import ProductArt from './ProductArt.jsx';

/** The shop's social accounts, as they appear in the hero (each opens in its own app or tab). */
const socials = () => [
  { id: 'tiktok', name: 'TikTok', href: CONFIG.tiktok },
  { id: 'instagram', name: 'Instagram', href: CONFIG.instagram },
  { id: 'facebook', name: 'Facebook', href: CONFIG.facebook },
  { id: 'whatsapp', name: 'WhatsApp', href: CONFIG.whatsapp ? `https://wa.me/${CONFIG.whatsapp}` : '' }
].filter(s => s.href);

// products shown on the hero "pedestal", cycling every few seconds
const SHOWCASE = [
  { id: 'belt-classic', color: 'cognac', text: 'TRIADA', font: 'block' },
  { id: 'wallet-croc', color: 'espresso', text: '' },
  { id: 'nardi-borjgali', color: 'walnut', text: '' },
  { id: 'bag-cross', color: 'burgundy', text: '' }
];
const INTERVAL = 4200;

export default function Hero() {
  const { t, L } = useLang();
  useCatalog(); // subscribe: re-render when live prices arrive from the API
  const slides = SHOWCASE.filter(s => byId(s.id));
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || paused || slides.length < 2) return undefined;
    const id = setInterval(() => setI(n => (n + 1) % slides.length), INTERVAL);
    return () => clearInterval(id);
  }, [paused, slides.length]);

  const current = slides[i % Math.max(slides.length, 1)];
  const product = current && byId(current.id);

  return (
    <section className="hero">
      <div className="hero-bg" aria-hidden="true" />
      <div className="wrap hero-grid">
        <div className="hero-copy" data-reveal>
          <p className="eyebrow">{t('hero_eyebrow')}</p>
          {/* hero_title holds a <br> and <em> from our own copy in data.js */}
          <h1 className="display" dangerouslySetInnerHTML={{ __html: t('hero_title') }} />
          <p className="lead">{t('hero_sub')}</p>
          <div className="hero-ctas">
            <a className="btn btn-primary btn-lg" href="/shop">{t('hero_cta')} <Icon name="arrow" /></a>
            <a className="btn btn-outline btn-lg" href="/personalize"><Icon name="sparkle" /> {t('hero_cta2')}</a>
          </div>
          <div className="hero-social" role="group" aria-label={t('social_follow')}>
            <div className="hs-icons">
              {socials().map(s => (
                <a key={s.id} className={`hs-ic hs-${s.id}`} href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.name} title={s.name}>
                  <Icon name={s.id} />
                </a>
              ))}
            </div>
            <div className="hs-text">
              <b>{t('social_follow')}</b>
              <span>{socials().map(s => s.name).join(' · ')}</span>
            </div>
          </div>
        </div>

        <div className="hero-stage" data-reveal onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
          <div className="stage-glow" aria-hidden="true" />
          <div className="stage-ring" aria-hidden="true" />
          <div className="stage-floor" aria-hidden="true" />
          {slides.map((s, n) => {
            const p = byId(s.id);
            return (
              <a key={s.id} className={`stage-slide ${n === i ? 'is-active' : ''}`} tabIndex={n === i ? 0 : -1}
                aria-hidden={n !== i} href={`/product/${s.id}?color=${s.color}`} aria-label={[L(p.name), s.text].filter(Boolean).join(' — ')}>
                <ProductArt type={p.art} color={s.color} text={s.text} font={s.font} label={L(p.name)} />
              </a>
            );
          })}
          {product && (
            <div className="stage-caption" key={current.id}>
              <span className="stage-name">{L(product.name)}</span>
              <span className="stage-meta">{L(COLORS[current.color])} · <b>{money(product.price)}</b></span>
            </div>
          )}
          <div className="stage-dots" role="tablist" aria-label={t('hero_cta')}>
            {slides.map((s, n) => (
              <button key={s.id} role="tab" aria-selected={n === i} className={n === i ? 'is-active' : ''}
                onClick={() => setI(n)} aria-label={L(byId(s.id).name)} />
            ))}
          </div>
        </div>
      </div>
      <a className="hero-scroll" href="#categories" aria-label={t('cats_title')}><span /></a>
    </section>
  );
}
