import { useEffect, useMemo, useState } from 'react';
import { CATEGORIES, COLORS } from '../data.js';
import Icon from '../components/Icon.jsx';
import { ProductCard, SORTS } from '../components/Shop.jsx';
import { useCatalog } from '../lib/catalog.jsx';
import { useLang } from '../lib/i18n.jsx';
import { setQuery, useRoute } from '../lib/router.jsx';
import { usePageMeta } from '../lib/seo.js';

const PRICES = [
  { key: '0-30', min: 0, max: 30 },
  { key: '30-60', min: 30, max: 60 },
  { key: '60-150', min: 60, max: 150 },
  { key: '150', min: 150, max: null }
];

function matches(p, term) {
  const cat = CATEGORIES.find(c => c.id === p.cat);
  const hay = [p.name.ka, p.name.en, cat?.ka, cat?.en, p.short?.ka, p.short?.en,
    ...p.colors.flatMap(c => [COLORS[c]?.ka, COLORS[c]?.en])].join(' ').toLowerCase();
  return term.toLowerCase().split(/\s+/).every(word => hay.includes(word));
}

export default function ShopPage({ cat }) {
  const { t, L } = useLang();
  const { products } = useCatalog();
  const { query } = useRoute();
  const category = CATEGORIES.find(c => c.id === cat);

  const q = (query.q || '').trim();
  const color = COLORS[query.color] ? query.color : '';
  const price = PRICES.find(x => x.key === query.price);
  const personal = query.personal === '1';
  const sort = SORTS[query.sort] ? query.sort : 'popular';
  const [search, setSearch] = useState(q);
  const [filtersOpen, setFiltersOpen] = useState(false);
  useEffect(() => setSearch(q), [q]);

  usePageMeta(q ? t('search_for', q) : category ? L(category) : t('shop_title'), t('shop_sub'));

  const inCategory = useMemo(() => products.filter(p => !category || p.cat === category.id), [products, category]);
  const list = useMemo(() => inCategory
    .filter(p => !q || matches(p, q))
    .filter(p => !color || p.colors.includes(color))
    .filter(p => !price || (p.price >= price.min && (price.max == null || p.price < price.max)))
    .filter(p => !personal || p.personal)
    .sort(SORTS[sort]), [inCategory, q, color, price, personal, sort]);

  const colorsHere = Object.keys(COLORS).filter(k => inCategory.some(p => p.colors.includes(k)));
  const filtered = q || color || price || personal;
  const activeFilters = [color, price, personal, sort !== 'popular'].filter(Boolean).length;
  const keep = new URLSearchParams(Object.entries({ q, sort: sort !== 'popular' ? sort : '' }).filter(([, v]) => v)).toString();
  const catHref = id => `/shop${id ? `/${id}` : ''}${keep ? `?${keep}` : ''}`;

  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <nav className="crumbs" aria-label="breadcrumb">
            <a href="/">{t('nav_home')}</a><span>/</span>
            {category ? <><a href="/shop">{t('shop_title')}</a><span>/</span><span aria-current="page">{L(category)}</span></>
              : <span aria-current="page">{t('shop_title')}</span>}
          </nav>
          <h1 className="page-title">{q ? t('search_for', q) : category ? L(category) : t('shop_title')}</h1>
          <p className="page-sub">{t('shop_sub')}</p>
        </div>
      </section>

      <section className="wrap shop-page">
        <nav className="chips shop-cats" aria-label={t('cats_title')}>
          {[{ id: '' }, ...CATEGORIES].map(c => {
            const count = c.id ? products.filter(p => p.cat === c.id).length : products.length;
            const active = (category?.id || '') === c.id;
            return (
              <a key={c.id || 'all'} href={catHref(c.id)} className={`chip ${active ? 'is-active' : ''}`} aria-current={active ? 'page' : undefined}>
                {c.id ? L(c) : t('cat_all')} <span className="chip-count">{count}</span>
              </a>
            );
          })}
        </nav>

        <div className="shop-toolbar">
          <form className="shop-search" role="search" onSubmit={e => { e.preventDefault(); setQuery({ q: search.trim() }); }}>
            <Icon name="search" />
            <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder={t('search_in_shop')} aria-label={t('search')} />
            {q && <button type="button" className="icon-btn" onClick={() => setQuery({ q: '' })} aria-label={t('clear')}><Icon name="close" /></button>}
          </form>

          <button className={`pill filters-toggle hide-desktop ${activeFilters ? 'is-active' : ''}`} aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen(o => !o)}>
            <Icon name="tag" /> {t('filters')}{activeFilters ? ` · ${activeFilters}` : ''}
          </button>

          <div className={`filters-body ${filtersOpen ? 'is-open' : ''}`}>
          <div className="filter-group" role="group" aria-label={t('filter_color')}>
            <span className="filter-label">{t('filter_color')}</span>
            {colorsHere.map(k => (
              <button key={k} className={`swatch sm ${color === k ? 'is-active' : ''}`} style={{ '--sw': COLORS[k].hex }}
                onClick={() => setQuery({ color: color === k ? '' : k })} aria-pressed={color === k} aria-label={L(COLORS[k])} title={L(COLORS[k])} />
            ))}
          </div>

          <div className="filter-group" role="group" aria-label={t('price')}>
            <span className="filter-label">{t('price')}</span>
            {PRICES.map(x => (
              <button key={x.key} className={`pill ${price?.key === x.key ? 'is-active' : ''}`} aria-pressed={price?.key === x.key}
                onClick={() => setQuery({ price: price?.key === x.key ? '' : x.key })}>{t('price_range', x.min, x.max)}</button>
            ))}
          </div>

          <button className={`pill ${personal ? 'is-active' : ''}`} aria-pressed={personal} onClick={() => setQuery({ personal: personal ? '' : '1' })}>
            <Icon name="sparkle" /> {t('only_personal')}
          </button>

          <label className="select shop-sort">
            <span>{t('sort')}</span>
            <select value={sort} onChange={e => setQuery({ sort: e.target.value === 'popular' ? '' : e.target.value })}>
              <option value="popular">{t('sort_popular')}</option>
              <option value="new">{t('sort_new')}</option>
              <option value="price_asc">{t('sort_price_asc')}</option>
              <option value="price_desc">{t('sort_price_desc')}</option>
            </select>
          </label>
          </div>
        </div>

        <div className="shop-meta">
          <span>{t('results', list.length)}</span>
          {filtered && <button className="link-btn" onClick={() => setQuery({ q: '', color: '', price: '', personal: '' })}>{t('clear_filters')}</button>}
        </div>

        {list.length ? (
          <div className="products">{list.map(p => <ProductCard key={p.id} p={p} initialColor={color} />)}</div>
        ) : (
          <div className="empty-state shop-empty">
            <Icon name="search" />
            <h3>{t('no_results')}</h3>
            <button className="btn btn-outline" onClick={() => setQuery({ q: '', color: '', price: '', personal: '' })}>{t('clear_filters')}</button>
          </div>
        )}
      </section>
    </>
  );
}
