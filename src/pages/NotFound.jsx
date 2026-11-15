import ProductArt from '../components/ProductArt.jsx';
import { useLang } from '../lib/i18n.jsx';
import { Link } from '../lib/router.jsx';

export default function NotFound() {
  const { t } = useLang();
  return (
    <section className="wrap">
      <div className="empty-state" style={{ minHeight: '60vh' }}>
        <ProductArt className="es-art" type="keychain" color="cognac" text="404" font="block" />
        <h3>{t('not_found')}</h3>
        <p>{t('not_found_text')}</p>
        <Link className="btn btn-primary" to="/">{t('back_home')}</Link>
      </div>
    </section>
  );
}
