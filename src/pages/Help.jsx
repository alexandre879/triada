import { CONFIG, FAQ, SHIPPING_METHODS } from '../data.js';
import Icon from '../components/Icon.jsx';
import { SizeCalculator } from '../components/ProductConfigurator.jsx';
import { useCatalog } from '../lib/catalog.jsx';
import { useLang } from '../lib/i18n.jsx';
import { money } from '../lib/store.jsx';
import { usePageMeta } from '../lib/seo.js';

const SECTIONS = [
  ['delivery', 'help_delivery', 'truck'],
  ['payment', 'help_payment', 'card'],
  ['returns', 'help_returns', 'ret'],
  ['size', 'help_size', 'ruler'],
  ['care', 'help_care', 'leaf'],
  ['faq', 'help_faq', 'info'],
  ['contact', 'help_contact', 'phone']
];

function Section({ id, title, icon, children }) {
  return (
    <section id={id} className="help-section">
      <h2><Icon name={icon} /> {title}</h2>
      {children}
    </section>
  );
}

export default function Help() {
  const { t, L } = useLang();
  usePageMeta(t('help_title'), t('help_sub'));
  useCatalog(); // re-render once the server says which banks take card payments
  // only the ways to pay the shop has switched on
  const providers = (CONFIG.paymentProviders || []).filter(b => !b.test);
  const banks = providers.filter(b => b.id !== 'paypal');
  const paypal = providers.find(b => b.id === 'paypal');
  const offline = CONFIG.paymentMethods || ['cod'];
  const payLines = [
    ...(offline.includes('cod') ? [t('help_payment_text')[0]] : []),
    ...(offline.includes('transfer') ? [t('help_payment_text')[1]] : []),
    ...(banks.length ? [t('help_card_on', banks.map(b => L(b.name)).join(' / '))] : []),
    ...(paypal ? [t('help_paypal', paypal.currency)] : [])
  ];
  const methods = SHIPPING_METHODS.map(m => [m, m === 'pickup' ? 0 : CONFIG.shipping[m]]);
  const wa = CONFIG.whatsapp ? `https://wa.me/${CONFIG.whatsapp}` : '';

  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <nav className="crumbs" aria-label="breadcrumb"><a href="/">{t('nav_home')}</a><span>/</span><span aria-current="page">{t('help_title')}</span></nav>
          <h1 className="page-title">{t('help_title')}</h1>
          <p className="page-sub">{t('help_sub')}</p>
        </div>
      </section>

      <div className="wrap help-layout">
        <nav className="help-nav" aria-label={t('help_title')}>
          {SECTIONS.map(([id, key, icon]) => <a key={id} href={`#${id}`}><Icon name={icon} /> {t(key)}</a>)}
          <a className="help-track" href="/order"><Icon name="search" /> {t('track_cta')}</a>
        </nav>

        <div className="help-content">
          <Section id="delivery" title={t('help_delivery')} icon="truck">
            <table className="help-table">
              <thead><tr>{t('help_delivery_th').map(h => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>
                {methods.map(([m, fee]) => (
                  <tr key={m}><td>{t(`ship_${m}`)}</td><td>{t(`ship_${m}_d`)}</td><td>{fee ? money(fee) : t('free')}</td></tr>
                ))}
              </tbody>
            </table>
            {CONFIG.freeShipFrom > 0 && <p>{t('help_free_note', CONFIG.freeShipFrom)}</p>}
            <p className="muted">{t('help_personal_note')}</p>
          </Section>

          <Section id="payment" title={t('help_payment')} icon="card">
            <ul className="help-list">{payLines.map(x => <li key={x}>{x}</li>)}</ul>
            {banks.length > 0 && <p className="muted small">{t('secure_payment')}</p>}
          </Section>

          <Section id="returns" title={t('help_returns')} icon="ret">
            <ul className="help-list">{t('help_returns_text').map(x => <li key={x}>{x}</li>)}</ul>
          </Section>

          <Section id="size" title={t('help_size')} icon="ruler">
            <p>{t('sg_text')}</p>
            <div className="size-help">
              <table className="help-table">
                <thead><tr><th>{t('sg_table_belt')}</th><th>{t('sg_table_waist')}</th></tr></thead>
                <tbody>
                  {CONFIG.beltSizes.map((s, i) => (
                    <tr key={s}><td>{s} {t('cm')}</td><td>{i === 0 ? `≤ ${s - 15}` : `${s - 19}–${s - 15}`} {t('cm')}</td></tr>
                  ))}
                </tbody>
              </table>
              <div className="co-card"><SizeCalculator /></div>
            </div>
          </Section>

          <Section id="care" title={t('help_care')} icon="leaf">
            <ul className="help-list">{t('help_care_text').map(x => <li key={x}>{x}</li>)}</ul>
          </Section>

          <Section id="faq" title={t('help_faq')} icon="info">
            <div className="faq-list">
              {FAQ.map((f, i) => (
                <details key={i} className="acc">
                  <summary>{L(f.q)}<Icon name="plus" /></summary>
                  <div className="acc-body">{L(f.a)}</div>
                </details>
              ))}
            </div>
          </Section>

          <Section id="contact" title={t('help_contact')} icon="phone">
            <p>{t('help_contact_text')}</p>
            <ul className="contact-list">
              <li><Icon name="pin" />{L(CONFIG.address)}</li>
              <li><Icon name="clock" />{L(CONFIG.hours)}</li>
              {CONFIG.phone && <li><Icon name="phone" /><a href={`tel:${CONFIG.phone.replace(/\s/g, '')}`}>{CONFIG.phone}</a></li>}
              {CONFIG.email && <li><Icon name="mail" /><a href={`mailto:${CONFIG.email}`}>{CONFIG.email}</a></li>}
            </ul>
            <div className="btn-row">
              <a className="btn btn-tt" href={CONFIG.tiktok} target="_blank" rel="noopener noreferrer"><Icon name="tiktok" /> {CONFIG.tiktokHandle}</a>
              <a className="btn btn-fb" href={CONFIG.facebook} target="_blank" rel="noopener noreferrer"><Icon name="facebook" /> Facebook</a>
              <a className="btn btn-ig" href={CONFIG.instagram} target="_blank" rel="noopener noreferrer"><Icon name="instagram" /> {CONFIG.instagramHandle}</a>
              {wa && <a className="btn btn-wa" href={wa} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" /> WhatsApp</a>}
            </div>
          </Section>
        </div>
      </div>
    </>
  );
}
