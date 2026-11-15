import { CATEGORIES, CONFIG } from '../data.js';
import { useLang } from '../lib/i18n.jsx';
import { Link } from '../lib/router.jsx';
import Icon from './Icon.jsx';
import { Logo } from './ProductArt.jsx';

export default function Footer() {
  const { lang, setLang, t, L } = useLang();
  return (
    <footer className="site-footer">
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <Link className="brand" to="/"><Logo size={42} /><span className="brand-text"><b>ტრიადა</b><small>TRIAD • GEORGIA</small></span></Link>
          <p>{t('footer_tagline')}</p>
          <p className="motto-sm">{t('motto')}</p>
        </div>
        <div>
          <h4>{t('footer_shop')}</h4>
          <ul>{CATEGORIES.map(c => <li key={c.id}><a href={`/#shop-${c.id}`}>{L(c)}</a></li>)}</ul>
        </div>
        <div>
          <h4>{t('footer_help')}</h4>
          <ul>
            <li><Link to="/order">{t('footer_track')}</Link></li>
            <li><a href="/#faq">{t('footer_faq')}</a></li>
            <li><a href="/#faq">{t('footer_delivery')}</a></li>
            <li><a href="/#personalize">{t('nav_personalize')}</a></li>
            <li><a href="/#corporate">{t('nav_corporate')}</a></li>
          </ul>
        </div>
        <div>
          <h4>{t('footer_contact')}</h4>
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
        <span>{t('footer_pay')}</span>
        <button className="lang-btn" onClick={() => setLang(lang === 'ka' ? 'en' : 'ka')}>{t('lang_switch')}</button>
      </div>
    </footer>
  );
}
