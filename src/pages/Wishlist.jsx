import Icon from '../components/Icon.jsx';
import { ProductCard } from '../components/Shop.jsx';
import { byId, useCatalog } from '../lib/catalog.jsx';
import { useLang } from '../lib/i18n.jsx';
import { usePageMeta } from '../lib/seo.js';
import { useStore } from '../lib/store.jsx';

export default function Wishlist() {
  const { t } = useLang();
  const { wish } = useStore();
  useCatalog();
  usePageMeta(t('wish_title'));
  const items = wish.map(byId).filter(Boolean);
  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <nav className="crumbs" aria-label="breadcrumb"><a href="/">{t('nav_home')}</a><span>/</span><span aria-current="page">{t('wish_title')}</span></nav>
          <h1 className="page-title">{t('wish_title')} {items.length > 0 && <span className="title-count">{items.length}</span>}</h1>
        </div>
      </section>
      <section className="wrap wishlist-page">
        {items.length ? (
          <div className="products">{items.map(p => <ProductCard key={p.id} p={p} />)}</div>
        ) : (
          <div className="empty-state">
            <span className="es-icon"><Icon name="heart" /></span>
            <h3>{t('wish_empty')}</h3>
            <p>{t('wish_empty_text')}</p>
            <a className="btn btn-primary" href="/shop">{t('hero_cta')} <Icon name="arrow" /></a>
          </div>
        )}
      </section>
    </>
  );
}
