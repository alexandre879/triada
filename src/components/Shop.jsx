import { useEffect, useMemo, useState } from 'react';
import { CATEGORIES, COLORS, CONFIG } from '../data.js';
import { useCatalog } from '../lib/catalog.jsx';
import { useLang } from '../lib/i18n.jsx';
import { money, useStore } from '../lib/store.jsx';
import Icon from './Icon.jsx';
import ProductArt from './ProductArt.jsx';

export function ProductCard({ p, initialColor }) {
  const { t, L } = useLang();
  const { add, wish, toggleWish, setQuickView } = useStore();
  const [color, setColor] = useState(initialColor && p.colors.includes(initialColor) ? initialColor : p.colors[0]);
  const [picking, setPicking] = useState(false);
  const wished = wish.includes(p.id);
  const badge = p.badges[0];
  const open = () => setQuickView({ id: p.id, color });

  return (
    <article className="card" id={`p-${p.id}`}>
      <button className="card-media" onClick={open} aria-label={L(p.name)}>
        <ProductArt type={p.art} color={color} label={L(p.name)} />
        {badge && <span className={`badge badge-${badge}`}>{t(`badge_${badge}`)}</span>}
      </button>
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
        </div>
      )}

      <div className="card-body">
        <div className="card-swatches">
          {p.colors.slice(0, 6).map(k => (
            <button key={k} className={`dot ${k === color ? 'is-active' : ''}`} style={{ '--sw': COLORS[k].hex }} onClick={() => setColor(k)} aria-label={L(COLORS[k])} title={L(COLORS[k])} />
          ))}
          {p.colors.length > 6 && <span className="more">+{p.colors.length - 6}</span>}
        </div>
        <button className="card-title" onClick={open}>{L(p.name)}</button>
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

export function Categories() {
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
          <div><p className="eyebrow">01 — {t('collection')}</p><h2>{t('cats_title')}</h2></div>
          <p className="section-sub">{t('cats_sub')}</p>
        </div>
        <div className="cat-grid">
          {CATEGORIES.map(c => (
            <a key={c.id} className={`cat-tile cat-${c.id}`} href={`#shop-${c.id}`} data-reveal>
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

const SORTS = {
  popular: (a, b) => b.pop - a.pop,
  new: (a, b) => b.added - a.added,
  price_asc: (a, b) => a.price - b.price,
  price_desc: (a, b) => b.price - a.price
};

export default function Shop() {
  const { t, L } = useLang();
  const { products } = useCatalog();
  const [cat, setCat] = useState('all');
  const [sort, setSort] = useState('popular');

  // #shop-belts style links (category tiles, menu) pick a category and scroll here
  useEffect(() => {
    const onHash = () => {
      const m = location.hash.match(/^#shop-(\w+)$/);
      if (m && CATEGORIES.some(c => c.id === m[1])) {
        setCat(m[1]);
        document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' });
      }
    };
    onHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const [showAll, setShowAll] = useState(false);
  const list = useMemo(
    () => products.filter(p => cat === 'all' || p.cat === cat).sort(SORTS[sort]),
    [products, cat, sort]
  );
  const visible = cat === 'all' && !showAll ? list.slice(0, 8) : list;

  return (
    <section className="section shop-sec" id="shop">
      <div className="wrap">
        <div className="section-head" data-reveal>
          <div><p className="eyebrow">02 — {t('bestsellers')}</p><h2>{t('best_title')}</h2><p className="section-sub">{t('best_sub')}</p></div>
          <label className="select">
            <span>{t('sort')}</span>
            <select value={sort} onChange={e => setSort(e.target.value)}>
              <option value="popular">{t('sort_popular')}</option>
              <option value="new">{t('sort_new')}</option>
              <option value="price_asc">{t('sort_price_asc')}</option>
              <option value="price_desc">{t('sort_price_desc')}</option>
            </select>
          </label>
        </div>
        <div className="chips shop-chips" role="tablist">
          {[{ id: 'all' }, ...CATEGORIES].map(c => (
            <button key={c.id} role="tab" aria-selected={cat === c.id} className={`chip ${cat === c.id ? 'is-active' : ''}`} onClick={() => setCat(c.id)}>
              {c.id === 'all' ? t('cat_all') : L(c)}
              <span className="chip-count">{c.id === 'all' ? products.length : products.filter(p => p.cat === c.id).length}</span>
            </button>
          ))}
        </div>
        <div className="products">
          {visible.map(p => <ProductCard key={p.id} p={p} />)}
        </div>
        {visible.length < list.length && (
          <div className="show-more">
            <button className="btn btn-outline btn-lg" onClick={() => setShowAll(true)}>
              {t('view_all')} ({list.length}) <Icon name="arrow" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
