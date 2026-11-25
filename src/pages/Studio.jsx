import { useEffect, useRef } from 'react';
import { CONFIG } from '../data.js';
import { ProductGallery, ProductOptions, useConfigurator } from '../components/ProductConfigurator.jsx';
import Icon from '../components/Icon.jsx';
import ProductArt from '../components/ProductArt.jsx';
import { byId, useCatalog } from '../lib/catalog.jsx';
import { useLang } from '../lib/i18n.jsx';
import { setQuery, useRoute } from '../lib/router.jsx';
import { usePageMeta } from '../lib/seo.js';

function StudioWorkbench({ p, initialText, textRef }) {
  const cfg = useConfigurator(p, { forcePersonal: true, initialText });
  useEffect(() => { textRef.current = cfg.text; }, [cfg.text, textRef]);
  return (
    <div className="studio-grid">
      <div className="studio-stage">
        <ProductGallery cfg={cfg} />
      </div>
      <ProductOptions cfg={cfg} details={false} />
    </div>
  );
}

export default function Studio() {
  const { t, L, lang } = useLang();
  const { products } = useCatalog();
  const { query } = useRoute();
  const items = products.filter(p => p.personal);
  const id = items.some(p => p.id === query.item) ? query.item : items[0]?.id;
  const textRef = useRef((query.text || (lang === 'ka' ? 'გიორგი' : 'GIORGI')).slice(0, CONFIG.maxEngraving));

  usePageMeta(t('studio_title'), t('studio_sub'));

  // switching items keeps the text the customer already typed (textRef)
  const pick = next => setQuery({ item: next, text: '' });

  return (
    <>
      <section className="page-hero center">
        <div className="wrap">
          <p className="eyebrow">{t('studio_eyebrow')}</p>
          <h1 className="page-title">{t('studio_title')}</h1>
          <p className="page-sub">{t('studio_sub')}</p>
        </div>
      </section>
      <section className="wrap studio">
        <div className="opt studio-items">
          <div className="opt-head"><span>{t('studio_pick')}</span></div>
          <div className="item-chips" role="radiogroup" aria-label={t('studio_pick')}>
            {items.map(p => (
              <button key={p.id} role="radio" aria-checked={p.id === id} className={`item-chip ${p.id === id ? 'is-active' : ''}`} onClick={() => pick(p.id)}>
                <ProductArt type={p.art} color={p.colors[0]} />
                <span>{L(p.name)}</span>
              </button>
            ))}
          </div>
        </div>
        {id && <StudioWorkbench key={id} p={byId(id)} initialText={textRef.current} textRef={textRef} />}
        <p className="muted small studio-hint">{t('studio_hint')}</p>
        <div className="co-card dz-cta">
          <div><b>{t('design_cta_title')}</b><p className="muted">{t('design_cta_text')}</p></div>
          <a className="btn btn-primary" href="/design">{t('design_cta')} <Icon name="arrow" /></a>
        </div>
      </section>
    </>
  );
}
