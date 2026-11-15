import { useState } from 'react';
import { CORP_TIERS } from '../data.js';
import Icon from '../components/Icon.jsx';
import ProductArt from '../components/ProductArt.jsx';
import { ProductCard } from '../components/Shop.jsx';
import { ApiError, api, errorKey } from '../lib/api.js';
import { byId, useCatalog } from '../lib/catalog.jsx';
import { useLang } from '../lib/i18n.jsx';
import { usePageMeta } from '../lib/seo.js';

const SUITED = ['wallet-bifold', 'cardholder', 'keychain', 'gift-set', 'nardi-custom', 'passport', 'belt-classic', 'bag-cross'];

function CorporateContent() {
  const { t } = useLang();
  return (
    <>
      <section className="corp-hero page-top" id="corporate">
        <div className="wrap corp-hero-grid">
          <div data-reveal>
            <p className="eyebrow light">{t('corp_eyebrow')}</p>
            <h1 className="corp-title">{t('corp_title')}</h1>
            <p className="lead">{t('corp_sub')}</p>
            <a className="btn btn-light btn-lg" href="#corporate-form">{t('corp_cta')} <Icon name="arrow" /></a>
          </div>
          <div className="corp-art" data-reveal>
            <ProductArt className="ca-1" type="wallet" color="black" text="LOGO" font="block" />
            <ProductArt className="ca-2" type="cardholder" color="navy" text="LOGO" font="block" />
            <ProductArt className="ca-3" type="nardiCustom" color="wenge" text="YOUR BRAND" font="block" />
          </div>
        </div>
      </section>
      <section className="section corp-detail">
        <div className="wrap corp-cols">
          <div data-reveal>
            <h3 className="sub-h">{t('corp_steps_title')}</h3>
            <div className="steps">
              {t('corp_steps').map(s => (
                <div key={s.t} className="step"><h3>{s.t}</h3><p>{s.d}</p></div>
              ))}
            </div>
          </div>
          <div data-reveal>
            <h3 className="sub-h">{t('corp_tiers_title')}</h3>
            <div className="tiers">
              {CORP_TIERS.map(x => (
                <div key={x.qty} className="tier"><b>−{x.disc}</b><span>{x.qty} {t('tier_pcs')}</span></div>
              ))}
            </div>
            <p className="notice"><Icon name="building" />{t('corp_wholesale')}</p>
          </div>
        </div>
      </section>
      <CorporateForm />
    </>
  );
}

const EMPTY_INQUIRY = { company: '', contactPerson: '', phone: '', email: '', interest: '', quantity: '', message: '' };

function CorporateForm() {
  const { t } = useLang();
  const [form, setForm] = useState(EMPTY_INQUIRY);
  const [errors, setErrors] = useState({});
  const [state, setState] = useState('idle'); // idle | sending | sent
  const [alert, setAlert] = useState('');
  const set = key => e => { setForm(f => ({ ...f, [key]: e.target.value })); setErrors(er => ({ ...er, [key]: undefined })); };

  const submit = async e => {
    e.preventDefault();
    setAlert('');
    setState('sending');
    try {
      await api.createInquiry(form);
      setState('sent');
      setForm(EMPTY_INQUIRY);
    } catch (err) {
      setState('idle');
      if (err instanceof ApiError && err.code === 'validation') {
        setErrors(Object.fromEntries(Object.entries(err.fields).map(([k, code]) => [k, errorKey(k, code)])));
        setAlert(t('err_fix'));
      } else setAlert(t(err instanceof ApiError && err.code === 'network' ? 'err_network' : err?.code === 'rate_limited' ? 'err_rate' : 'err_server'));
    }
  };

  const field = (key, label, input) => (
    <label className={`field ${errors[key] ? 'has-error' : ''}`}>
      <span>{label}</span>
      {input}
      {errors[key] && <small className="err-msg" style={{ display: 'block' }}>{t(errors[key])}</small>}
    </label>
  );

  return (
    <section className="section corp-form-sec" id="corporate-form">
      <div className="wrap corp-form-wrap">
        <div data-reveal>
          <p className="eyebrow">{t('corp_eyebrow')}</p>
          <h2 className="sub-h big">{t('corp_form_title')}</h2>
          <p className="lead">{t('corp_sub')}</p>
          <ul className="contact-list">
            <li><Icon name="building" />{t('corp_steps')[0].d}</li>
            <li><Icon name="gift" />{t('corp_steps')[1].d}</li>
            <li><Icon name="truck" />{t('corp_steps')[2].d}</li>
          </ul>
        </div>
        <div className="co-card" data-reveal>
          {state === 'sent' ? (
            <div className="sent-box">
              <div className="order-check"><Icon name="check" /></div>
              <h3>{t('corp_sent')}</h3>
              <button className="btn btn-outline" onClick={() => setState('idle')}>{t('corp_send')}</button>
            </div>
          ) : (
            <form className="inquiry-form" onSubmit={submit} noValidate>
              <div className="field-row">
                {field('company', `${t('corp_company')} *`, <input value={form.company} onChange={set('company')} maxLength={100} autoComplete="organization" />)}
                {field('contactPerson', `${t('corp_person')} *`, <input value={form.contactPerson} onChange={set('contactPerson')} maxLength={80} autoComplete="name" />)}
              </div>
              <div className="field-row">
                {field('phone', `${t('co_phone')} *`, (
                  <div className="phone-input"><span>+995</span>
                    <input type="tel" inputMode="tel" value={form.phone} onChange={set('phone')} placeholder="555 12 34 56" autoComplete="tel-national" />
                  </div>
                ))}
                {field('email', t('co_email'), <input type="email" value={form.email} onChange={set('email')} maxLength={120} autoComplete="email" />)}
              </div>
              <div className="field-row">
                {field('interest', t('corp_interest'), (
                  <select value={form.interest} onChange={set('interest')}>
                    <option value="">—</option>
                    {t('corp_types').map(x => <option key={x} value={x}>{x}</option>)}
                  </select>
                ))}
                {field('quantity', t('corp_qty'), <input value={form.quantity} onChange={set('quantity')} maxLength={40} placeholder="50" />)}
              </div>
              {field('message', t('corp_msg'), <textarea value={form.message} onChange={set('message')} maxLength={1000} />)}
              {alert && <p className="form-alert" role="alert">{alert}</p>}
              <button className="btn btn-primary btn-lg btn-block" disabled={state === 'sending'}>
                {state === 'sending' ? t('co_sending') : t('corp_send')}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}


export default function CorporatePage() {
  const { t } = useLang();
  useCatalog(); // re-render when live products arrive
  usePageMeta(t('nav_corporate'), t('corp_sub'));
  const suited = SUITED.map(byId).filter(Boolean).slice(0, 4);
  return (
    <>
      <CorporateContent />
      <section className="section related">
        <div className="wrap">
          <div className="section-head"><h2>{t('corp_products_title')}</h2><a className="btn btn-outline" href="/shop">{t('view_all')} <Icon name="arrow" /></a></div>
          <div className="products">{suited.map(p => <ProductCard key={p.id} p={p} />)}</div>
        </div>
      </section>
    </>
  );
}
