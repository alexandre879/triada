import { CATEGORIES, CONFIG } from '../data.js';
import { useCatalog } from '../lib/catalog.jsx';
import { useLang } from '../lib/i18n.jsx';
import Icon from './Icon.jsx';
import { Logo } from './ProductArt.jsx';

export default function Footer() {
  const { lang, setLang, t, L } = useLang();
  useCatalog(); // payment methods come from the server
  const cardOnline = (CONFIG.paymentProviders || []).some(b => !b.test);
  return (
    <footer className="site-footer">
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <a className="brand" href="/"><Logo size={42} /><span className="brand-text"><b>ტრიადა</b><small>TRIAD • GEORGIA</small></span></a>
          <p>{t('footer_tagline')}</p>
          <p className="motto-sm">{t('motto')}</p>
        </div>
        <div>
          <h2 className="f-title">{t('footer_shop')}</h2>
          <ul>
            {CATEGORIES.map(c => <li key={c.id}><a href={`/shop/${c.id}`}>{L(c)}</a></li>)}
            <li><a href="/personalize">{t('nav_personalize')}</a></li>
          </ul>
        </div>
        <div>
          <h2 className="f-title">{t('footer_help')}</h2>
          <ul>
            <li><a href="/order">{t('footer_track')}</a></li>
            <li><a href="/app">{t('nav_app')}</a></li>
            <li><a href="/help#delivery">{t('footer_delivery')}</a></li>
            <li><a href="/help#returns">{t('footer_returns')}</a></li>
            <li><a href="/help#size">{t('footer_size')}</a></li>
            <li><a href="/help#faq">{t('footer_faq')}</a></li>
            <li><a href="/corporate">{t('nav_corporate')}</a></li>
            <li><a href="/about">{t('nav_about')}</a></li>
          </ul>
        </div>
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
            <a href={`https://wa.me/${CONFIG.whatsapp}`} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp"><Icon name="whatsapp" /></a>
          </div>
        </div>
      </div>
      <div className="footer-mark" aria-hidden="true">ტრიადა</div>
      <div className="tri-line" />
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} ტრიადა • Triad. {t('footer_rights')}</span>
        <nav className="footer-legal"><a href="/terms">{t('footer_terms')}</a><a href="/privacy">{t('footer_privacy')}</a><span>{t('footer_pay')}{cardOnline ? ` • ${t('pay_card')}` : ''}</span></nav>
        <button className="lang-btn" onClick={() => setLang(lang === 'ka' ? 'en' : 'ka')}>{t('lang_switch')}</button>
      </div>
    </footer>
  );
}
