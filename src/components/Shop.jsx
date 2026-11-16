import { useState } from 'react';
import { CATEGORIES, COLORS, CONFIG } from '../data.js';
import { useCatalog } from '../lib/catalog.jsx';
import { useLang } from '../lib/i18n.jsx';
import { money, useStore } from '../lib/store.jsx';
import Icon from './Icon.jsx';
import ProductArt from './ProductArt.jsx';
import ProductVisual from './ProductVisual.jsx';
import { Stars } from './Stars.jsx';

export const productUrl = (id, color) => `/product/${id}${color ? `?color=${color}` : ''}`;

export const SORTS = {
  popular: (a, b) => b.pop - a.pop,
  new: (a, b) => b.added - a.added,
  price_asc: (a, b) => a.price - b.price,
  price_desc: (a, b) => b.price - a.price
};

export function ProductCard({ p, initialColor }) {
  const { t, L } = useLang();
  const { add, wish, toggleWish } = useStore();
  const [color, setColor] = useState(initialColor && p.colors.includes(initialColor) ? initialColor : p.colors[0]);
  const [picking, setPicking] = useState(false);
  const wished = wish.includes(p.id);
  const badge = p.badges[0];
  const href = productUrl(p.id, color !== p.colors[0] ? color : '');

  return (
    <article className="card">
      <a className="card-media" href={href}>
        <ProductVisual p={p} color={color} label={L(p.name)} />
        {badge && <span className={`badge badge-${badge}`}>{t(`badge_${badge}`)}</span>}
      </a>
      <button className={`wish ${wished ? 'is-active' : ''}`} onClick={() => toggleWish(p.id)} aria-label={t('wishlist')} aria-pressed={wished}>
        <Icon name="heart" />
      </button>

      {picking && (
        <div className="size-pop">
          <div className="size-pop-head">
            <span>{t('choose_size')}</span>
            <button className="icon-btn" onClick={() => setPicking(false)} aria-label={t('close')}><Icon name="close" /></button>
          </div>
          <div className="size-pop-grid">
            {CONFIG.beltSizes.map(s => (
              <button key={s} onClick={() => { add({ id: p.id, color, size: s }); setPicking(false); }}>{s}</button>
            ))}
          </div>
          <a className="size-pop-link" href="/help#size">{t('size_guide')} →</a>
        </div>
      )}

      <div className="card-body">
        <div className="card-swatches">
          {p.colors.slice(0, 5).map(k => (
            <button key={k} className={`dot ${k === color ? 'is-active' : ''}`} style={{ '--sw': COLORS[k].hex }} onClick={() => setColor(k)} aria-label={L(COLORS[k])} title={L(COLORS[k])} />
          ))}
          {p.colors.length > 5 && <span className="more">+{p.colors.length - 5}</span>}
        </div>
        <a className="card-title" href={href}>{L(p.name)}</a>
        {p.rating?.count > 0 && <span className="card-rating"><Stars value={p.rating.avg} size={12} label={`${p.rating.avg} / 5`} /> <small>{p.rating.avg.toFixed(1)} ({p.rating.count})</small></span>}
        <div className="card-foot">
          <span className="price">{money(p.price)}</span>
          <button className="quick" onClick={() => (p.sizes ? setPicking(v => !v) : add({ id: p.id, color }))}>
            {p.sizes ? t('choose_options') : <><Icon name="plus" /> {t('quick_add')}</>}
          </button>
        </div>
      </div>
    </article>
  );
}

export function Categories({ eyebrow = true }) {
  const { t, L } = useLang();
  const { products } = useCatalog();
  const fromPrice = cat => {
    const prices = products.filter(p => p.cat === cat).map(p => p.price);
    return prices.length ? Math.min(...prices) : null;
  };
  return (
    <section className="section" id="categories">
      <div className="wrap">
        <div className="section-head" data-reveal>
          <div>{eyebrow && <p className="eyebrow">01 — {t('collection')}</p>}<h2>{t('cats_title')}</h2></div>
          <p className="section-sub">{t('cats_sub')}</p>
        </div>
        <div className="cat-grid">
          {CATEGORIES.map(c => (
            <a key={c.id} className={`cat-tile cat-${c.id}`} href={`/shop/${c.id}`} data-reveal>
              <ProductArt className="cat-art" type={c.art} color={c.color} label={L(c)} />
              <div className="cat-label">
                <span>{L(c)}</span>
                <small>{fromPrice(c.id) != null && t('from_price', fromPrice(c.id))}</small>
              </div>
              <Icon name="arrow" className="cat-arrow" />
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Home page: the eight most popular pieces, with a link to the full shop. */
export default function Featured() {
  const { t } = useLang();
  const { products } = useCatalog();
  const top = [...products].sort(SORTS.popular).slice(0, 8);
  return (
    <section className="section shop-sec" id="shop">
      <div className="wrap">
        <div className="section-head" data-reveal>
          <div><p className="eyebrow">02 — {t('bestsellers')}</p><h2>{t('best_title')}</h2><p className="section-sub">{t('best_sub')}</p></div>
          <a className="btn btn-outline" href="/shop">{t('view_all')} ({products.length}) <Icon name="arrow" /></a>
        </div>
        <div className="products">
          {top.map(p => <ProductCard key={p.id} p={p} />)}
        </div>
      </div>
    </section>
  );
}
