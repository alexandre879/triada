import { useEffect, useState } from 'react';
import LangSwitch from './LangSwitch.jsx';
import { CATEGORIES, CONFIG } from '../data.js';
import { useCatalog } from '../lib/catalog.jsx';
import { useLang } from '../lib/i18n.jsx';
import Icon from './Icon.jsx';
import { Logo } from './ProductArt.jsx';

/** A link group: always open on larger screens, tap-to-open on phones (keeps the footer short). */
function Group({ title, children }) {
  const wide = () => typeof matchMedia === 'function' && matchMedia('(min-width: 768px)').matches;
  const [open, setOpen] = useState(wide);
  useEffect(() => {
    const mq = matchMedia('(min-width: 768px)');
    const sync = () => setOpen(mq.matches);
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);
  return (
    <details className="f-group" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary><h2 className="f-title">{title}</h2></summary>
      {children}
    </details>
  );
}

/** Checkout: no menus to wander off to — just reassurance and the essentials. */
function CheckoutFooter() {
  const { t } = useLang();
  return (
    <footer className="site-footer is-minimal">
      <div className="wrap footer-min">
        <span><Icon name="shield" /> {t('co_secure_footer')}</span>
        <nav className="footer-legal">
          <a href="/help">{t('help')}</a><a href="/terms">{t('footer_terms')}</a><a href="/privacy">{t('footer_privacy')}</a>
          {CONFIG.whatsapp && <a href={`https://wa.me/${CONFIG.whatsapp}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
        </nav>
      </div>
    </footer>
  );
}

export default function Footer({ minimal = false }) {
  const { t, L } = useLang();
  useCatalog(); // payment methods come from the server
  const live = (CONFIG.paymentProviders || []).filter(b => !b.test);
  const offline = CONFIG.paymentMethods || ['cod'];
  const payWays = [
    offline.includes('cod') && t('footer_pay_cod'),
    offline.includes('transfer') && t('pay_transfer'),
    live.some(b => b.id !== 'paypal') && t('pay_card'),
    live.some(b => b.id === 'paypal') && 'PayPal'
  ].filter(Boolean);
  if (minimal) return <CheckoutFooter />;
  return (
    <footer className="site-footer">
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <a className="brand" href="/"><Logo size={42} /><span className="brand-text"><b>ტრიადა</b><small>TRIAD • GEORGIA</small></span></a>
          <p>{t('footer_tagline')}</p>
          <p className="motto-sm">{t('motto')}</p>
        </div>
        <Group title={t('footer_shop')}>
          <ul>
            {CATEGORIES.map(c => <li key={c.id}><a href={`/shop/${c.id}`}>{L(c)}</a></li>)}
            <li><a href="/personalize">{t('nav_personalize')}</a></li>
            <li><a href="/design">{t('nav_design')}</a></li>
          </ul>
        </Group>
        <Group title={t('footer_help')}>
          <ul>
            <li><a href="/order">{t('footer_track')}</a></li>
            <li><a href="/app">{t('nav_app')}</a></li>
            <li><a href="/help#delivery">{t('footer_delivery')}</a></li>
            <li><a href="/help#returns">{t('footer_returns')}</a></li>
            <li><a href="/help#size">{t('footer_size')}</a></li>
            <li><a href="/help#faq">{t('footer_faq')}</a></li>
            <li><a href="/about">{t('nav_about')}</a></li>
          </ul>
        </Group>
        <div>
          <h2 className="f-title">{t('footer_contact')}</h2>
          <ul className="f-contact">
            <li><Icon name="pin" />{L(CONFIG.address)}</li>
            <li><Icon name="clock" />{L(CONFIG.hours)}</li>
            {CONFIG.phone && <li><Icon name="phone" /><a href={`tel:${CONFIG.phone.replace(/\s/g, '')}`}>{CONFIG.phone}</a></li>}
            {CONFIG.email && <li><Icon name="mail" /><a href={`mailto:${CONFIG.email}`}>{CONFIG.email}</a></li>}
          </ul>
          <div className="socials" style={{ marginTop: 18 }}>
            <a href={CONFIG.tiktok} target="_blank" rel="noopener noreferrer" aria-label="TikTok"><Icon name="tiktok" /></a>
            <a href={CONFIG.facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook"><Icon name="facebook" /></a>
            <a href={CONFIG.instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram"><Icon name="instagram" /></a>
            <a href={`https://wa.me/${CONFIG.whatsapp}`} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><Icon name="whatsapp" /></a>
          </div>
        </div>
      </div>
      <div className="footer-mark" aria-hidden="true">ტრიადა</div>
      <div className="tri-line" />
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} ტრიადა • Triad. {t('footer_rights')}</span>
        <nav className="footer-legal"><a href="/terms">{t('footer_terms')}</a><a href="/privacy">{t('footer_privacy')}</a><span>{payWays.join(' • ')}</span></nav>
        <LangSwitch />
      </div>
    </footer>
  );
}
