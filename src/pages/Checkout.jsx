import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { COLORS, CONFIG, SHIPPING_GROUPS } from '../data.js';
import Icon from '../components/Icon.jsx';
import ProductArt from '../components/ProductArt.jsx';
import ProductVisual from '../components/ProductVisual.jsx';
import { formatPhone } from '../components/SignInDialog.jsx';
import { useAccount } from '../lib/account.jsx';
import { ApiError, api, errorKey } from '../lib/api.js';
import { useLang } from '../lib/i18n.jsx';
import { rememberOrder } from '../lib/myorders.js';
import { navigate } from '../lib/router.jsx';
import { usePageMeta } from '../lib/seo.js';
import { byId, foreignMoney, money, shippingFor, toApiItems, unitPrice, useStore } from '../lib/store.jsx';
import { useVisible } from '../lib/useVisible.js';

// the map (Leaflet + tiles) loads only when the checkout is opened
const MapPicker = lazy(() => import('../components/MapPicker.jsx'));
const TermsDialog = lazy(() => import('../components/TermsDialog.jsx'));
const inTbilisi = m => m.startsWith('tbilisi');
// paid outside the site; which ones are offered comes from the server (default: cash only)
const OFFLINE_METHODS = ['cod', 'transfer'];
export const LAST_ORDER_KEY = 'triada_last_order';
const PROMO_KEY = 'triada_promo';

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

/** Totals exactly as the server will charge them; falls back to a local estimate if the API is unreachable. */
function useQuote(cart, ship, code) {
  const [quote, setQuote] = useState(null);
  const key = JSON.stringify([toApiItems(cart), ship, code]);
  useEffect(() => {
    if (!cart.length) return undefined;
    let alive = true;
    const id = setTimeout(() => {
      api.quote({ items: toApiItems(cart), shippingMethod: ship, couponCode: code })
        .then(q => alive && setQuote({ ...q, key }))
        .catch(() => alive && setQuote(null));
    }, 150);
    return () => { alive = false; clearTimeout(id); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return quote && quote.key === key ? quote : null;
}

function couponMessage(t, q) {
  if (!q?.couponError) return '';
  return q.couponError === 'min_subtotal' ? t('coupon_min_subtotal', q.coupon?.minSubtotal) : t(`coupon_${q.couponError}`);
}

export default function Checkout() {
  const { t, L, lang } = useLang();
  const { cart, subtotal, clear } = useStore();
  const { customer, signIn, setCustomer } = useAccount();
  const defaultCity = { ka: 'თბილისი', ru: 'Тбилиси' }[lang] || 'Tbilisi';
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '', email: '', city: defaultCity, address: '', note: '' });
  const [pin, setPin] = useState(null);   // optional delivery pin {lat, lng}
  const [gift, setGift] = useState(false);
  const [giftMessage, setGiftMessage] = useState('');
  const [terms, setTerms] = useState(false);          // Terms and Conditions accepted (required)
  const [termsOpen, setTermsOpen] = useState(false);
  const mapFilled = useRef({ address: '', city: '' });
  // signed in: fill in what the account remembers (never overwriting what was typed)
  useEffect(() => {
    if (!customer) return;
    if (customer.lat != null && customer.lng != null) setPin(p => p || { lat: customer.lat, lng: customer.lng });
    setForm(f => {
      const next = { ...f };
      ['firstName', 'lastName', 'email', 'address'].forEach(k => { if (!f[k] && customer[k]) next[k] = customer[k]; });
      if (customer.city && (!f.city || f.city === defaultCity)) next.city = customer.city;
      return next;
    });
  }, [customer?.phone]); // eslint-disable-line react-hooks/exhaustive-deps
  const [ship, setShip] = useState('tbilisi');
  const [pay, setPay] = useState('cod');
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState('');
  const [sending, setSending] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const providers = CONFIG.paymentProviders || [];
  const banks = providers.filter(b => b.id !== 'paypal');   // "card online" = the banks' payment pages
  const paypal = providers.find(b => b.id === 'paypal');      // PayPal is its own choice (charged in USD/EUR)
  const cardOn = banks.length > 0;
  const online = pay === 'card' || pay === 'paypal';          // both leave for a secure payment page after the order
  const [chosenBank, setBank] = useState('');
  // until the customer picks one: the first real bank (before the test bank)
  const bank = chosenBank || (banks.find(b => !b.test) || banks[0])?.id || '';
  const [promoInput, setPromoInput] = useState(() => { try { return sessionStorage.getItem(PROMO_KEY) || ''; } catch { return ''; } });
  const [code, setCode] = useState(promoInput);
  usePageMeta(t('co_title'));

  const quote = useQuote(cart, ship, code);
  const submitRef = useRef(null);
  const submitVisible = useVisible(submitRef);
  const couponOk = !!(quote?.coupon && !quote.couponError);
  const couponErr = code && quote ? couponMessage(t, quote) : '';
  // local estimate until the server answers
  const local = { subtotal, discount: 0, shipping: shippingFor(ship, subtotal), total: subtotal + shippingFor(ship, subtotal) };
  const totals = quote || local;

  useEffect(() => {
    try { couponOk ? sessionStorage.setItem(PROMO_KEY, code) : sessionStorage.removeItem(PROMO_KEY); } catch { /* ignore */ }
  }, [couponOk, code]);

  const set = key => e => {
    setForm(f => ({ ...f, [key]: e.target.value }));
    setErrors(er => ({ ...er, [key]: undefined }));
    setAlert('');
  };

  // street name for the pin → address fields, unless the customer typed something of their own
  const onMapAddress = ({ address, city }) => {
    setForm(f => {
      const next = { ...f };
      if (address && (!f.address.trim() || f.address === mapFilled.current.address)) {
        next.address = address;
        mapFilled.current.address = address;
      }
      if (city && (!f.city.trim() || f.city === defaultCity || f.city === mapFilled.current.city)) {
        next.city = city;
        mapFilled.current.city = city;
      }
      return next;
    });
    setErrors(er => ({ ...er, address: undefined, city: undefined, location: undefined }));
  };

  const chooseShip = m => {
    setShip(m);
    setForm(f => {
      if (!inTbilisi(m) && m !== 'pickup' && f.city === defaultCity) return { ...f, city: '' };
      if (inTbilisi(m) && !f.city) return { ...f, city: defaultCity };
      return f;
    });
  };

  const applyPromo = e => {
    e.preventDefault();
    setCode(promoInput.trim().toUpperCase());
  };
  const removePromo = () => { setCode(''); setPromoInput(''); };

  // quick client-side checks; the server re-validates everything
  const localErrors = () => {
    const e = {};
    if (!form.firstName.trim()) e.firstName = 'err_required';
    const digits = form.phone.replace(/\D/g, '').replace(/^995(?=\d{9}$)/, '');
    if (customer) { /* the account's verified number is used */ }
    else if (!form.phone.trim()) e.phone = 'err_required';
    else if (digits.length !== 9) e.phone = 'err_phone';
    if (ship !== 'pickup') {
      if (!form.city.trim()) e.city = 'err_required';
      if (!form.address.trim()) e.address = 'err_required';
    }
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email)) e.email = 'err_email';
    if (!terms) e.terms = 'co_terms_required';
    return e;
  };

  const submit = async e => {
    e.preventDefault();
    setAlert('');
    const localErr = localErrors();
    if (Object.keys(localErr).length) {
      setErrors(localErr);
      setAlert(Object.keys(localErr).length === 1 && localErr.terms ? t('co_terms_required') : t('err_fix'));
      document.querySelector(`#co-${Object.keys(localErr)[0]}`)?.focus();
      return;
    }
    // every order comes from a verified phone: sign in (SMS code) first, then place the order
    let account = customer;
    if (CONFIG.requireLogin && !account) {
      account = await signIn({ phone: form.phone, reason: 'order' });
      if (!account) return;
    }
    setSending(true);
    try {
      const { order } = await api.createOrder({
        customer: { ...form, phone: account ? account.phone : form.phone, ...(ship !== 'pickup' && pin ? pin : {}) },
        shippingMethod: ship, paymentMethod: online ? 'card' : pay, lang, gift, giftMessage: gift ? giftMessage : '',
        paymentProvider: pay === 'paypal' ? 'paypal' : pay === 'card' ? bank : '',
        couponCode: couponOk ? code : '',
        acceptTerms: terms,
        items: toApiItems(cart)
      });
      rememberOrder(order); // "My orders" on this device, also without an account
      try {
        sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(order));
        sessionStorage.removeItem(PROMO_KEY);
      } catch { /* ignore */ }
      clear();
      if (online) {
        // order is saved — now hand over to the bank's (or PayPal's) secure payment page
        setRedirecting(true);
        try {
          const { redirectUrl } = await api.pay(order.number, order.phone);
          window.location.assign(redirectUrl);
        } catch {
          navigate(`/order/${order.number}?payment=error`);
        }
        return;
      }
      navigate(`/order/${order.number}`);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'validation') {
        const fieldErrors = {};
        let itemProblem = false;
        let couponProblem = '';
        Object.entries(err.fields).forEach(([key, c]) => {
          if (key.startsWith('customer.')) fieldErrors[key.slice(9)] = errorKey(key, c);
          else if (key.startsWith('items')) itemProblem = true;
          else if (key === 'giftMessage') fieldErrors.giftMessage = 'err_too_long';
          else if (key === 'couponCode') couponProblem = t(`coupon_${c}`);
          else if (key === 'paymentProvider') couponProblem = t('err_payment');
          else if (key === 'acceptTerms') fieldErrors.terms = 'co_terms_required';
        });
        setErrors(fieldErrors);
        setAlert(couponProblem || (itemProblem ? t('err_items') : t('err_fix')));
      } else if (err instanceof ApiError && err.code === 'login_required') {
        setCustomer(null); // the session ended (e.g. signed out on another device)
        setAlert(t('auth_again'));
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
          <a className="btn btn-primary" href="/shop">{t('co_back')}</a>
        </div>
      </section>
    );
  }

  const itemList = (
    <ul className="sum-lines">
      {cart.map(l => {
        const p = byId(l.id);
        return (
          <li key={l.key} className="sum-line">
            <span className="sum-thumb">
              <ProductVisual p={p} color={l.color} text={l.text} font={l.font} />
              <i>{l.qty}</i>
            </span>
            <span>
              <b>{L(p.name)}</b>
              <small>{[L(COLORS[l.color]), l.size && `${l.size} ${t('cm')}`, l.text && `„${l.text}“`].filter(Boolean).join(' · ')}</small>
            </span>
            <span>{money(unitPrice(l) * l.qty)}</span>
          </li>
        );
      })}
    </ul>
  );
  const itemCount = cart.reduce((n, l) => n + l.qty, 0);
  const submitLabel = redirecting ? t('co_redirecting') : sending ? t('co_sending')
    : <>{pay === 'paypal' ? t('paypal_go') : pay === 'card' ? <><Icon name="card" /> {t('co_pay')}</> : t('co_place')} · {money(totals.total)}</>;

  return (
    <section className="wrap checkout">
      <nav className="crumbs" aria-label="breadcrumb"><a href="/">{t('nav_home')}</a><span>/</span><span aria-current="page">{t('co_title')}</span></nav>
      <h1 className="page-title">{t('co_title')}</h1>
      {/* phones: what you're buying and the total, right at the top (tap to see the items) */}
      <details className="co-mobile-sum hide-desktop">
        <summary>
          <Icon name="bag" />
          <span>{t('co_summary')} <small>· {t('co_items', itemCount)}</small></span>
          <b>{money(totals.total)}</b>
          <Icon name="plus" className="co-mobile-sum-ic" />
        </summary>
        {itemList}
        <div className="totals">
          <div><span>{t('subtotal')}</span><span>{money(totals.subtotal)}</span></div>
          {totals.discount > 0 && <div className="discount"><span>{t('discount')}</span><span>−{money(totals.discount)}</span></div>}
          <div><span>{t('shipping')}</span><span>{totals.shipping ? money(totals.shipping) : t('free')}</span></div>
        </div>
      </details>
      <form id="co-form" className="co-grid" onSubmit={submit} noValidate>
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
            {customer ? (
              <div className="verified-phone">
                <Icon name="shield" />
                <span><small>{t('co_verified')}</small><b>{formatPhone(customer.phone)}</b></span>
                <a className="link-btn" href="/account">{t('acc_title')}</a>
              </div>
            ) : (
              <Field name="phone" label={`${t('co_phone')} *`} error={errors.phone}>
                <div className="phone-input">
                  <span>+995</span>
                  <input id="co-phone" type="tel" inputMode="tel" placeholder="555 12 34 56" value={form.phone} onChange={set('phone')} autoComplete="tel-national" maxLength={20} />
                </div>
                {CONFIG.requireLogin && <small className="field-hint"><Icon name="shield" className="inline-ic" /> {t('co_signin_note')}</small>}
              </Field>
            )}
            <Field name="email" label={t('co_email')} error={errors.email}>
              <input id="co-email" type="email" value={form.email} onChange={set('email')} autoComplete="email" maxLength={120} />
            </Field>
          </fieldset>

          <fieldset className="co-card">
            <legend>2. {t('co_delivery')}</legend>
            {SHIPPING_GROUPS.map(([group, methods]) => (
              <div key={group} className="ship-group" role="radiogroup" aria-label={t(`ship_group_${group}`)}>
                {methods.length > 1 && <p className="ship-group-title">{t(`ship_group_${group}`)}</p>}
                <div className="radio-cards">
                  {methods.map(m => {
                    const cost = shippingFor(m, totals.subtotal - totals.discount);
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
              </div>
            ))}
            {ship !== 'pickup' && (
              <div className="field-row">
                <Field name="city" label={`${['village', 'township'].includes(ship) ? t('co_settlement') : t('co_city')} *`} error={errors.city}>
                  <input id="co-city" value={form.city} onChange={set('city')} autoComplete="address-level2" maxLength={60} />
                </Field>
                <Field name="address" label={`${t('co_address')} *`} error={errors.address}>
                  <input id="co-address" value={form.address} onChange={set('address')} autoComplete="street-address" maxLength={200} />
                </Field>
              </div>
            )}
            {ship !== 'pickup' && (
              <div className="map-field">
                <p className="map-field-head"><b>{t('map_title')}</b> <small>{t('map_sub')}</small></p>
                <Suspense fallback={<div className="map-picker is-loading" />}>
                  <MapPicker value={pin} onChange={p => { setPin(p); setErrors(er => ({ ...er, location: undefined })); }}
                    onAddress={onMapAddress} area={inTbilisi(ship) ? 'tbilisi' : 'regions'} error={errors.location} />
                </Suspense>
              </div>
            )}
            <Field name="note" label={t('co_note')} error={errors.note}>
              <textarea id="co-note" value={form.note} onChange={set('note')} maxLength={500} />
            </Field>
            <div className={`gift-opt ${gift ? 'is-open' : ''}`}>
              <label className="toggle">
                <input type="checkbox" checked={gift} onChange={e => setGift(e.target.checked)} />
                <span className="toggle-ui" />
                <span><b>🎁 {t('gift_title')}</b><small>{t('gift_sub')}</small></span>
              </label>
              {gift && (
                <Field name="giftMessage" label={t('gift_message')} error={errors.giftMessage}>
                  <textarea id="co-giftMessage" value={giftMessage} onChange={e => setGiftMessage(e.target.value)} maxLength={200} placeholder={t('gift_ph')} />
                  <small className="field-hint">{giftMessage.length}/200</small>
                </Field>
              )}
            </div>
          </fieldset>

          <fieldset className="co-card">
            <legend>3. {t('co_payment')}</legend>
            <div className="radio-cards">
              {OFFLINE_METHODS.filter(m => (CONFIG.paymentMethods || ['cod']).includes(m)).map(m => (
                <label key={m} className="radio-card">
                  <input type="radio" name="pay" value={m} checked={pay === m} onChange={() => setPay(m)} />
                  <span className="rc-dot" />
                  <span><b>{t(`pay_${m}`)}</b><small>{t(`pay_${m}_d`)}</small></span>
                  <span />
                </label>
              ))}
              {cardOn && ( /* bank card payments: only when a bank is switched on (off by default) */
                <label className="radio-card">
                  <input type="radio" name="pay" value="card" checked={pay === 'card'} onChange={() => setPay('card')} />
                  <span className="rc-dot" />
                  <span><b>{t('pay_card')}</b><small>{t('pay_card_desc')}</small></span>
                  <span className="card-marks" aria-hidden="true"><i>VISA</i><i>MC</i></span>
                </label>
              )}
              {paypal && (
                <label className="radio-card">
                  <input type="radio" name="pay" value="paypal" checked={pay === 'paypal'} onChange={() => setPay('paypal')} />
                  <span className="rc-dot" />
                  <span><b>PayPal</b><small>{t('paypal_d')}</small></span>
                  <span className="paypal-mark" aria-hidden="true"><b>Pay</b><i>Pal</i></span>
                </label>
              )}
            </div>
            {pay === 'paypal' && paypal && (
              <div className="pay-card-box">
                {paypal.rate > 0 && (
                  <p className="paypal-quote">
                    {t('paypal_quote', foreignMoney(totals.total / paypal.rate * (1 + (paypal.markup || 0) / 100), paypal.currency, lang))}
                  </p>
                )}
                <p className="small muted">{t('paypal_rate_note', paypal.currency)}</p>
                <p className="secure-note"><Icon name="shield" /> {t('paypal_secure')}</p>
                {paypal.test && <p className="test-note">{t('paypal_test_note')}</p>}
              </div>
            )}
            {pay === 'card' && (
              <div className="pay-card-box">
                {banks.length > 1 && (
                  <div className="bank-choice" role="radiogroup" aria-label={t('choose_bank')}>
                    <p className="small muted">{t('choose_bank')} {t('any_card_note')}</p>
                    <div className="bank-pills">
                      {banks.map(b => (
                        <button key={b.id} type="button" role="radio" aria-checked={bank === b.id}
                          className={`bank-pill bank-${b.id} ${bank === b.id ? 'is-active' : ''}`} onClick={() => setBank(b.id)}>
                          <span className="bank-dot" />{L(b.name)}
                          {b.test && <small>{t('test_bank_note')}</small>}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <p className="secure-note"><Icon name="shield" /> {t('secure_payment')}</p>
                {banks.length === 1 && banks[0].test && <p className="test-note">{t('test_bank_note')}</p>}
              </div>
            )}
          </fieldset>
        </div>

        <aside className="co-summary">
          <div className="co-card">
            <h2>{t('co_summary')}</h2>
            {itemList}

            <div className="promo-box">
              {couponOk ? (
                <div className="promo-applied">
                  <Icon name="tag" />
                  <span>{t('promo_applied', quote.coupon.code)} <b>{quote.coupon.label}</b></span>
                  <button type="button" className="link-btn" onClick={removePromo}>{t('promo_remove')}</button>
                </div>
              ) : (
                <div className="promo-form">
                  <label className="field">
                    <span>{t('promo_code')}</span>
                    <div className="promo-row">
                      <input value={promoInput} onChange={e => setPromoInput(e.target.value)} placeholder={t('promo_ph')} maxLength={30}
                        autoCapitalize="characters" onKeyDown={e => e.key === 'Enter' && applyPromo(e)} aria-invalid={!!couponErr} />
                      <button type="button" className="btn btn-outline" onClick={applyPromo} disabled={!promoInput.trim()}>{t('promo_apply')}</button>
                    </div>
                  </label>
                  {couponErr && <small className="promo-error" role="alert">{couponErr}</small>}
                </div>
              )}
            </div>

            <div className="totals">
              <div><span>{t('subtotal')}</span><span>{money(totals.subtotal)}</span></div>
              {totals.discount > 0 && (
                <div className="discount"><span>{t('discount')} ({quote.coupon.code})</span><span>−{money(totals.discount)}</span></div>
              )}
              <div><span>{t('shipping')}</span><span>{totals.shipping ? money(totals.shipping) : t('free')}</span></div>
              {ship !== 'pickup' && CONFIG.freeShipFrom > 0 && totals.subtotal - totals.discount < CONFIG.freeShipFrom && (
                <p className="muted small" dangerouslySetInnerHTML={{ __html: t('free_left', Math.round((CONFIG.freeShipFrom - totals.subtotal + totals.discount) * 100) / 100) }} />
              )}
              <div className="grand"><span>{t('total')}</span><span>{money(totals.total)}</span></div>
            </div>
            {/* the Terms and Conditions: shown here, next to the button, and accepted explicitly — no order without it */}
            <div className={`terms-box ${errors.terms ? 'has-error' : ''}`}>
              <p className="terms-title"><Icon name="shield" /> {t('co_terms_title')}</p>
              <ul className="terms-points">{t('co_terms_points').map(x => <li key={x}>{x}</li>)}</ul>
              <button type="button" className="link-btn terms-read" onClick={() => setTermsOpen(true)}>{t('co_terms_read')} →</button>
              <label className="terms-check">
                <input id="co-terms" type="checkbox" checked={terms} aria-invalid={!!errors.terms} aria-describedby={errors.terms ? 'co-terms-err' : undefined}
                  onChange={e => { setTerms(e.target.checked); setErrors(er => ({ ...er, terms: undefined })); if (e.target.checked && alert === t('co_terms_required')) setAlert(''); }} />
                <span className="terms-box-ui" aria-hidden="true"><Icon name="check" /></span>
                <span>{t('co_terms_a')}<button type="button" className="link-btn" onClick={() => setTermsOpen(true)}>{t('co_terms_link')}</button>{t('co_terms_b')} *</span>
              </label>
              {errors.terms && <small id="co-terms-err" className="err-msg" role="alert">{t('co_terms_required')}</small>}
            </div>
            {alert && <p className="form-alert" role="alert">{alert}</p>}
            <button ref={submitRef} type="submit" className="btn btn-primary btn-lg btn-block" disabled={sending || redirecting}>
              {submitLabel}
            </button>
          </div>
        </aside>
      </form>
      {termsOpen && (
        <Suspense fallback={null}>
          <TermsDialog onClose={() => setTermsOpen(false)}
            onAccept={() => { setTerms(true); setErrors(er => ({ ...er, terms: undefined })); setTermsOpen(false); }} />
        </Suspense>
      )}

      {/* phones: the total and the button stay in reach while filling in the form */}
      <div className={`co-sticky hide-desktop ${submitVisible ? 'is-hidden' : ''}`} aria-hidden={submitVisible}>
        <div><small>{t('total')}</small><strong>{money(totals.total)}</strong></div>
        <button type="submit" form="co-form" className="btn btn-primary" disabled={sending || redirecting} tabIndex={submitVisible ? -1 : 0}>
          {submitLabel}
        </button>
      </div>
    </section>
  );
}
