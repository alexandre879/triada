import ProductArt from '../components/ProductArt.jsx';
import { useLang } from '../lib/i18n.jsx';
import { usePageMeta } from '../lib/seo.js';

export default function NotFound() {
  const { t } = useLang();
  usePageMeta(t('not_found'));
  return (
    <section className="wrap">
      <div className="empty-state" style={{ minHeight: '60vh' }}>
        <ProductArt className="es-art" type="keychain" color="cognac" text="404" font="block" />
        <h3>{t('not_found')}</h3>
        <p>{t('not_found_text')}</p>
        <div className="btn-row"><a className="btn btn-primary" href="/">{t('back_home')}</a><a className="btn btn-outline" href="/shop">{t('hero_cta')}</a></div>
      </div>
    </section>
  );
}
