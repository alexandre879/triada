import { useState } from 'react';
import { COLORS, CONFIG } from '../data.js';
import Icon from '../components/Icon.jsx';
import ProductArt from '../components/ProductArt.jsx';
import { ApiError, api, errorKey } from '../lib/api.js';
import { useLang } from '../lib/i18n.jsx';
import { Link, navigate } from '../lib/router.jsx';
import { byId, money, shippingFor, unitPrice, useStore } from '../lib/store.jsx';

const SHIP_METHODS = ['tbilisi', 'regions', 'pickup'];
const PAY_METHODS = ['cod', 'transfer'];
export const LAST_ORDER_KEY = 'triada_last_order';

function Field({ name, label, error, children }) {
  const { t } = useLang();
  return (
    <label className={`field ${error ? 'has-error' : ''}`} htmlFor={`co-${name}`}>
      <span>{label}</span>
      {children}
      {error && <small className="err-msg" style={{ display: 'block' }}>{t(error)}</small>}
    </label>
  );
}

export default function Checkout() {
  const { t, L, lang } = useLang();
  const { cart, subtotal, clear } = useStore();
  const defaultCity = lang === 'ka' ? 'თბილისი' : 'Tbilisi';
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '', email: '', city: defaultCity, address: '', note: '' });
  const [ship, setShip] = useState('tbilisi');
  const [pay, setPay] = useState('cod');
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState('');
  const [sending, setSending] = useState(false);

  const shipping = shippingFor(ship, subtotal);
  const total = subtotal + shipping;
  const set = key => e => {
    setForm(f => ({ ...f, [key]: e.target.value }));
    setErrors(er => ({ ...er, [key]: undefined }));
    setAlert('');
  };

  const chooseShip = m => {
    setShip(m);
    setForm(f => {
      if (m === 'regions' && f.city === defaultCity) return { ...f, city: '' };
      if (m === 'tbilisi' && !f.city) return { ...f, city: defaultCity };
      return f;
    });
  };

  // quick client-side checks; the server re-validates everything
  const localErrors = () => {
    const e = {};
    if (!form.firstName.trim()) e.firstName = 'err_required';
    const digits = form.phone.replace(/\D/g, '').replace(/^995(?=\d{9}$)/, '');
    if (!form.phone.trim()) e.phone = 'err_required';
    else if (digits.length !== 9) e.phone = 'err_phone';
    if (ship !== 'pickup') {
      if (!form.city.trim()) e.city = 'err_required';
      if (!form.address.trim()) e.address = 'err_required';
    }
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email)) e.email = 'err_email';
    return e;
  };

  const submit = async e => {
    e.preventDefault();
    setAlert('');
    const local = localErrors();
    if (Object.keys(local).length) {
      setErrors(local);
      setAlert(t('err_fix'));
      document.querySelector(`#co-${Object.keys(local)[0]}`)?.focus();
      return;
    }
    setSending(true);
    try {
      const { order } = await api.createOrder({
        customer: form, shippingMethod: ship, paymentMethod: pay, lang,
        items: cart.map(l => ({ id: l.id, color: l.color, size: l.size ?? null, text: l.text || '', font: l.font || 'classic', qty: l.qty }))
      });
      try { sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(order)); } catch { /* ignore */ }
      clear();
      navigate(`/order/${order.number}`);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'validation') {
        const fieldErrors = {};
        let itemProblem = false;
        Object.entries(err.fields).forEach(([key, code]) => {
          if (key.startsWith('customer.')) fieldErrors[key.slice(9)] = errorKey(key, code);
          else if (key.startsWith('items')) itemProblem = true;
        });
        setErrors(fieldErrors);
        setAlert(itemProblem ? t('err_items') : t('err_fix'));
      } else if (err instanceof ApiError && err.code === 'rate_limited') setAlert(t('err_rate'));
      else if (err instanceof ApiError && err.code === 'network') setAlert(t('err_network'));
      else setAlert(t('err_server'));
    } finally {
      setSending(false);
    }
  };

  if (!cart.length) {
    return (
      <section className="wrap checkout">
        <div className="empty-state" style={{ minHeight: '50vh' }}>
          <ProductArt className="es-art" type="wallet" color="cognac" />
          <h3>{t('cart_empty')}</h3>
          <p>{t('co_empty')}</p>
          <a className="btn btn-primary" href="/#shop">{t('co_back')}</a>
        </div>
      </section>
    );
  }

  return (
    <section className="wrap checkout">
      <nav className="crumbs"><Link to="/">{t('nav_home')}</Link> / <span aria-current="page">{t('co_title')}</span></nav>
      <h1 className="page-title">{t('co_title')}</h1>
      <form className="co-grid" onSubmit={submit} noValidate>
        <div className="co-main">
          <fieldset className="co-card">
            <legend>1. {t('co_contact')}</legend>
            <div className="field-row">
              <Field name="firstName" label={`${t('co_first')} *`} error={errors.firstName}>
                <input id="co-firstName" value={form.firstName} onChange={set('firstName')} autoComplete="given-name" maxLength={60} />
              </Field>
              <Field name="lastName" label={t('co_last')} error={errors.lastName}>
                <input id="co-lastName" value={form.lastName} onChange={set('lastName')} autoComplete="family-name" maxLength={60} />
              </Field>
            </div>
            <Field name="phone" label={`${t('co_phone')} *`} error={errors.phone}>
              <div className="phone-input">
                <span>+995</span>
                <input id="co-phone" type="tel" inputMode="tel" placeholder="555 12 34 56" value={form.phone} onChange={set('phone')} autoComplete="tel-national" maxLength={20} />
              </div>
            </Field>
            <Field name="email" label={t('co_email')} error={errors.email}>
              <input id="co-email" type="email" value={form.email} onChange={set('email')} autoComplete="email" maxLength={120} />
            </Field>
          </fieldset>

          <fieldset className="co-card">
            <legend>2. {t('co_delivery')}</legend>
            <div className="radio-cards">
              {SHIP_METHODS.map(m => {
                const cost = shippingFor(m, subtotal);
                return (
                  <label key={m} className="radio-card">
                    <input type="radio" name="ship" value={m} checked={ship === m} onChange={() => chooseShip(m)} />
                    <span className="rc-dot" />
                    <span><b>{t(`ship_${m}`)}</b><small>{t(`ship_${m}_d`)}</small></span>
                    <span className="rc-price">{cost ? money(cost) : t('free')}</span>
                  </label>
                );
              })}
            </div>
            {ship !== 'pickup' && (
              <div className="field-row">
                <Field name="city" label={`${t('co_city')} *`} error={errors.city}>
                  <input id="co-city" value={form.city} onChange={set('city')} autoComplete="address-level2" maxLength={60} />
                </Field>
                <Field name="address" label={`${t('co_address')} *`} error={errors.address}>
                  <input id="co-address" value={form.address} onChange={set('address')} autoComplete="street-address" maxLength={200} />
                </Field>
              </div>
            )}
            <Field name="note" label={t('co_note')} error={errors.note}>
              <textarea id="co-note" value={form.note} onChange={set('note')} maxLength={500} />
            </Field>
          </fieldset>

          <fieldset className="co-card">
            <legend>3. {t('co_payment')}</legend>
            <div className="radio-cards">
              {PAY_METHODS.map(m => (
                <label key={m} className="radio-card">
                  <input type="radio" name="pay" value={m} checked={pay === m} onChange={() => setPay(m)} />
                  <span className="rc-dot" />
                  <span><b>{t(`pay_${m}`)}</b><small>{t(`pay_${m}_d`)}</small></span>
                  <span />
                </label>
              ))}
              <label className="radio-card is-disabled" aria-disabled="true">
                <input type="radio" name="pay" disabled />
                <span className="rc-dot" />
                <span><b>{t('pay_card')} <span className="soon">{t('pay_card_d')}</span></b><small>Visa · Mastercard</small></span>
                <span />
              </label>
            </div>
          </fieldset>
        </div>

        <aside className="co-summary">
          <div className="co-card">
            <h2>{t('co_summary')}</h2>
            <ul className="sum-lines">
              {cart.map(l => {
                const p = byId(l.id);
                return (
                  <li key={l.key} className="sum-line">
                    <span className="sum-thumb">
                      <ProductArt type={p.art} color={l.color} text={l.text} font={l.font} />
                      <i>{l.qty}</i>
                    </span>
                    <span>
                      <b>{L(p.name)}</b>
                      <small>{[L(COLORS[l.color]), l.size && `${l.size} სმ`, l.text && `„${l.text}“`].filter(Boolean).join(' · ')}</small>
                    </span>
                    <span>{money(unitPrice(l) * l.qty)}</span>
                  </li>
                );
              })}
            </ul>
            <div className="totals">
              <div><span>{t('subtotal')}</span><span>{money(subtotal)}</span></div>
              <div><span>{t('shipping')}</span><span>{shipping ? money(shipping) : t('free')}</span></div>
              {ship !== 'pickup' && subtotal < CONFIG.freeShipFrom && (
                <p className="muted small" dangerouslySetInnerHTML={{ __html: t('free_left', Math.round((CONFIG.freeShipFrom - subtotal) * 100) / 100) }} />
              )}
              <div className="grand"><span>{t('total')}</span><span>{money(total)}</span></div>
            </div>
            {alert && <p className="form-alert" role="alert">{alert}</p>}
            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={sending}>
              {sending ? t('co_sending') : <>{t('co_place')} · {money(total)}</>}
            </button>
            <p className="muted small"><Icon name="shield" className="inline-ic" /> {t('co_terms')}</p>
          </div>
        </aside>
      </form>
    </section>
  );
}
