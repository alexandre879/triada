import { CONFIG } from '../data.js';
import { useCatalog } from '../lib/catalog.jsx';
import { useLang } from '../lib/i18n.jsx';
import { useRoute } from '../lib/router.jsx';
import Icon from './Icon.jsx';

/** Floating "message us" button — appears once a WhatsApp number is configured (SHOP_WHATSAPP). */
export default function WhatsAppButton() {
  const { t } = useLang();
  const { path } = useRoute();
  useCatalog(); // re-render once the server config (the shop's number) has arrived
  if (!CONFIG.whatsapp || path === '/checkout' || path.startsWith('/product/')) return null;
  return (
    <a className="wa-float" href={`https://wa.me/${CONFIG.whatsapp}`} target="_blank" rel="noopener noreferrer" aria-label={t('write_us')}>
      <Icon name="whatsapp" />
    </a>
  );
}
