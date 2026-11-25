import { useEffect, useRef, useState } from 'react';
import { CATEGORIES } from '../data.js';
import Icon from '../components/Icon.jsx';
import { ProductGallery, ProductOptions, useConfigurator } from '../components/ProductConfigurator.jsx';
import Reviews from '../components/Reviews.jsx';
import { ProductCard, SORTS } from '../components/Shop.jsx';
import { byId, useCatalog } from '../lib/catalog.jsx';
import { useLang } from '../lib/i18n.jsx';
import { useRoute } from '../lib/router.jsx';
import { usePageMeta, useJsonLd } from '../lib/seo.js';
import { money, useStore } from '../lib/store.jsx';
import { useVisible } from '../lib/useVisible.js';
import NotFound from './NotFound.jsx';

const RECENT_KEY = 'triada_recent';

function useRecentlyViewed(id) {
  const [recent, setRecent] = useState([]);
  useEffect(() => {
    let list = [];
    try { list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); } catch { /* ignore */ }
    setRecent(list.filter(x => x !== id));
    const next = [id, ...list.filter(x => x !== id)].slice(0, 8);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  }, [id]);
  return recent;
}

/** Phones: the system share sheet (WhatsApp, Messenger…). Elsewhere: copy the link. */
function CopyLink({ title }) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== 'undefined' && !!navigator.share && matchMedia('(pointer: coarse)').matches;
  const copy = async () => {
    if (canShare) {
      try { await navigator.share({ title, url: location.href }); } catch { /* closed the share sheet */ }
      return;
    }
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard blocked — nothing to do */ }
  };
  return (
    <button className="link-btn copy-link" onClick={copy}>
      <Icon name={copied ? 'check' : 'link'} /> {copied ? t('link_copied') : canShare ? t('share') : t('copy_link')}
    </button>
  );
}

function ProductView({ p, initialColor }) {
  const { t, L } = useLang();
  const { products } = useCatalog();
  const { add } = useStore();
  const cfg = useConfigurator(p, { initialColor });
  const category = CATEGORIES.find(c => c.id === p.cat);
  const recentIds = useRecentlyViewed(p.id);
  const buyRef = useRef(null);
  const buyVisible = useVisible(buyRef);

  usePageMeta(L(p.name), L(p.short), p.photo ? `${location.origin}/img/${p.photo}` : undefined);
  useJsonLd({
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: L(p.name),
    description: L(p.short),
    sku: p.id,
    category: category ? L(category) : undefined,
    brand: { '@type': 'Brand', name: 'Triada' },
    image: p.photo ? `${location.origin}/img/${p.photo}` : undefined,
    offers: { '@type': 'Offer', priceCurrency: 'GEL', price: p.price, availability: 'https://schema.org/InStock', url: `${location.origin}/product/${p.id}` },
    // stars in Google results — only real, visible reviews from verified buyers
    aggregateRating: p.rating?.count ? { '@type': 'AggregateRating', ratingValue: p.rating.avg, reviewCount: p.rating.count, bestRating: 5, worstRating: 1 } : undefined
  });

  const related = [
    ...products.filter(x => x.cat === p.cat && x.id !== p.id),
    ...[...products].sort(SORTS.popular).filter(x => x.cat !== p.cat && x.id !== p.id)
  ].slice(0, 4);
  const recent = recentIds.map(byId).filter(Boolean).slice(0, 4);

  const stickyAdd = () => {
    if (!cfg.validate()) {
      document.querySelector('.pdp .sizes')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    add(cfg.item());
  };

  return (
    <>
      <div className="wrap">
        <nav className="crumbs" aria-label="breadcrumb">
          <a href="/">{t('nav_home')}</a><span>/</span>
          <a href="/shop">{t('shop_title')}</a><span>/</span>
          {category && <><a href={`/shop/${category.id}`}>{L(category)}</a><span>/</span></>}
          <span aria-current="page">{L(p.name)}</span>
        </nav>
      </div>

      <section className="wrap pdp">
        <div className="pdp-gallery"><ProductGallery cfg={cfg} /></div>
        <div>
          <ProductOptions cfg={cfg} heading="h1" buyNow buyRef={buyRef} />
          <CopyLink title={L(p.name)} />
          <a className="link-btn dz-pdp-link" href={`/design?product=${p.id}`}><Icon name="sparkle" /> {t('design_pdp_link')}</a>
        </div>
      </section>

      <Reviews p={p} />

      <section className="section related">
        <div className="wrap">
          <div className="section-head"><h2>{t('related')}</h2><a className="btn btn-outline" href={category ? `/shop/${category.id}` : '/shop'}>{t('view_all')} <Icon name="arrow" /></a></div>
          <div className="products">{related.map(x => <ProductCard key={x.id} p={x} />)}</div>
        </div>
      </section>

      {recent.length > 0 && (
        <section className="section related recent">
          <div className="wrap">
            <div className="section-head"><h2>{t('recently')}</h2></div>
            <div className="products">{recent.map(x => <ProductCard key={x.id} p={x} />)}</div>
          </div>
        </section>
      )}

      <div className={`sticky-buy hide-desktop ${buyVisible ? 'is-hidden' : ''}`} aria-hidden={buyVisible}>
        <div>
          <small>{L(p.name)}</small>
          <strong>{money(cfg.unit)}</strong>
        </div>
        <button className="btn btn-primary" onClick={stickyAdd}><Icon name="bag" /> {t('add_to_cart')}</button>
      </div>
    </>
  );
}

export default function ProductPage({ id }) {
  const { status } = useCatalog();
  const { query } = useRoute();
  const p = byId(id);
  if (!p) return status === 'loading' ? <div className="page-loading" /> : <NotFound />;
  return <ProductView key={p.id} p={p} initialColor={query.color} />;
}
