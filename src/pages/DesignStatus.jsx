import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { COLORS, CONFIG, SHIPPING_GROUPS } from '../data.js';
import Icon from '../components/Icon.jsx';
import ProductArt from '../components/ProductArt.jsx';
import { useAccount } from '../lib/account.jsx';
import { ApiError, api, errorKey } from '../lib/api.js';
import { byId } from '../lib/catalog.jsx';
import { rememberDesign, savedDesigns } from '../lib/designs.js';
import { useLang } from '../lib/i18n.jsx';
import { rememberOrder } from '../lib/myorders.js';
import { navigate, useRoute } from '../lib/router.jsx';
import { usePageMeta } from '../lib/seo.js';
import { foreignMoney, money, shippingFor } from '../lib/store.jsx';
import { LAST_ORDER_KEY } from './Checkout.jsx';

const TermsDialog = lazy(() => import('../components/TermsDialog.jsx'));
const MapPicker = lazy(() => import('../components/MapPicker.jsx'));
const inTbilisi = m => m.startsWith('tbilisi');

/** The workshop's price is ready: delivery, payment, Terms → a normal order. */
function Confirm({ request, k, onDeclined }) {
  const { t, lang } = useLang();
  const providers = CONFIG.paymentProviders || [];
  const paypal = providers.find(b => b.id === 'paypal');
  const bank = providers.find(b => b.id !== 'paypal' && !b.test) || providers.find(b => b.id !== 'paypal');
  const offline = (CONFIG.paymentMethods || ['cod']).filter(m => m === 'cod' || m === 'transfer');
  const choices = [...offline, ...(bank ? ['card'] : []), ...(paypal ? ['paypal'] : [])];
  const [ship, setShip] = useState('tbilisi');
  const [pay, setPay] = useState(choices[0] || 'cod');
  const defaultCity = { ka: 'თბილისი', ru: 'Тбилиси' }[lang] || 'Tbilisi';  // as at checkout
  // what the customer already marked on the request form carries over
  const [form, setForm] = useState({ city: request.city || defaultCity, address: request.address || '', note: '' });
  // the delivery pin, as at checkout (optional): the courier opens it in Google Maps
  const { customer } = useAccount();
  const [pin, setPin] = useState(() => request.location
    || (customer?.lat != null && customer?.lng != null ? { lat: customer.lat, lng: customer.lng } : null));
  const mapFilled = useRef({ address: '', city: '' });
  const [terms, setTerms] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState('');
  const [busy, setBusy] = useState(false);
  const subtotal = Number(request.quote.total);
  const shipping = shippingFor(ship, subtotal);
  const total = subtotal + shipping;
  const set = key => e => { setForm(f => ({ ...f, [key]: e.target.value })); setErrors(er => ({ ...er, [key]: undefined })); };
  // street name for the pin → the address fields, unless the customer typed something of their own
  const onMapAddress = ({ address, city }) => {
    setForm(f => {
      const next = { ...f };
      if (address && (!f.address.trim() || f.address === mapFilled.current.address)) { next.address = address; mapFilled.current.address = address; }
      if (city && (!f.city.trim() || f.city === defaultCity || f.city === mapFilled.current.city)) { next.city = city; mapFilled.current.city = city; }
      return next;
    });
    setErrors(er => ({ ...er, address: undefined, city: undefined, location: undefined }));
  };

  const submit = async e => {
    e.preventDefault();
    const local = {};
    if (ship !== 'pickup') ['city', 'address'].forEach(f => { if (!form[f].trim()) local[f] = t('err_required'); });
    if (!terms) local.terms = t('co_terms_required');
    setErrors(local);
    if (Object.keys(local).length) { setAlert(t('err_fix')); return; }
    setBusy(true);
    setAlert('');
    const online = pay === 'card' || pay === 'paypal';
    try {
      const { order } = await api.acceptDesign(request.number, {
        k, shippingMethod: ship, paymentMethod: online ? 'card' : pay, paymentProvider: pay === 'paypal' ? 'paypal' : pay === 'card' ? bank.id : '',
        city: form.city.trim(), address: form.address.trim(), note: form.note.trim(), acceptTerms: true,
        ...(ship !== 'pickup' && pin ? { lat: pin.lat, lng: pin.lng } : {})
      });
      rememberOrder(order);
      try { sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(order)); } catch { /* storage unavailable */ }
      if (online) {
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
        const fe = {};
        Object.entries(err.fields).forEach(([key, code]) => { fe[key === 'acceptTerms' ? 'terms' : key] = t(errorKey(key, code)); });
        setErrors(fe);
        setAlert(t('err_fix'));
      } else {
        setAlert(t(err?.code === 'network' ? 'err_network' : 'err_server'));
      }
      setBusy(false);
    }
  };

  const decline = async () => {
    if (!window.confirm(t('design_decline_confirm'))) return;
    try { onDeclined((await api.declineDesign(request.number, k)).request); } catch { setAlert(t('err_server')); }
  };

  return (
    <form className="co-card dz-confirm" onSubmit={submit} noValidate>
      <h2>{t('design_confirm_title')}</h2>
      <fieldset>
        <legend>{t('co_delivery')}</legend>
        {SHIPPING_GROUPS.map(([group, methods]) => (
          <div key={group} className="ship-group">
            {methods.length > 1 && <p className="ship-group-title">{t(`ship_group_${group}`)}</p>}
            <div className="radio-cards">
              {methods.map(m => {
                const cost = shippingFor(m, subtotal);
                return (
                  <label key={m} className="radio-card">
                    <input type="radio" name="ship" value={m} checked={ship === m} onChange={() => setShip(m)} />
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
            <label className="field">
              <span>{['village', 'township'].includes(ship) ? t('co_settlement') : t('co_city')} *</span>
              <input value={form.city} onChange={set('city')} autoComplete="address-level2" maxLength={60} aria-invalid={!!errors.city} />
              {errors.city && <small className="err-msg" role="alert">{errors.city}</small>}
            </label>
            <label className="field">
              <span>{t('co_address')} *</span>
              <input value={form.address} onChange={set('address')} autoComplete="street-address" maxLength={200} aria-invalid={!!errors.address} />
              {errors.address && <small className="err-msg" role="alert">{errors.address}</small>}
            </label>
          </div>
        )}
        {ship !== 'pickup' && (
          <div className="map-field">
            <p className="map-field-head"><b>{t('map_title')}</b> <small>{t('map_sub')}</small></p>
            <Suspense fallback={<div className="map-picker is-loading" />}>
              <MapPicker value={pin} onChange={pt => { setPin(pt); setErrors(er => ({ ...er, location: undefined })); }}
                onAddress={onMapAddress} area={inTbilisi(ship) ? 'tbilisi' : 'regions'} error={errors.location} />
            </Suspense>
          </div>
        )}
        <label className="field">
          <span>{t('co_note')}</span>
          <textarea value={form.note} onChange={set('note')} maxLength={500} rows={2} />
        </label>
      </fieldset>

      <fieldset>
        <legend>{t('co_payment')}</legend>
        <div className="radio-cards">
          {choices.map(m => (
            <label key={m} className="radio-card">
              <input type="radio" name="pay" value={m} checked={pay === m} onChange={() => setPay(m)} />
              <span className="rc-dot" />
              {m === 'paypal'
                ? <span><b>PayPal</b><small>{paypal.rate > 0 ? t('paypal_quote', foreignMoney(total / paypal.rate * (1 + (paypal.markup || 0) / 100), paypal.currency, lang)) : t('paypal_d')}</small></span>
                : <span><b>{t(`pay_${m}`)}</b><small>{t(m === 'card' ? 'pay_card_desc' : `pay_${m}_d`)}</small></span>}
              {m === 'paypal' ? <span className="paypal-mark" aria-hidden="true"><b>Pay</b><i>Pal</i></span> : <span />}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="totals">
        <div><span>{t('subtotal')}</span><span>{money(subtotal)}</span></div>
        <div><span>{t('shipping')}</span><span>{shipping ? money(shipping) : t('free')}</span></div>
        <div className="grand"><span>{t('total')}</span><span>{money(total)}</span></div>
      </div>

      <div className={`terms-box ${errors.terms ? 'has-error' : ''}`}>
        <p className="terms-title"><Icon name="shield" /> {t('co_terms_title')}</p>
        <label className="terms-check">
          <input type="checkbox" checked={terms} onChange={e => { setTerms(e.target.checked); setErrors(er => ({ ...er, terms: undefined })); }} />
          <span className="terms-box-ui" aria-hidden="true"><Icon name="check" /></span>
          <span>{t('co_terms_a')}<button type="button" className="link-btn" onClick={() => setTermsOpen(true)}>{t('co_terms_link')}</button>{t('co_terms_b')} *</span>
        </label>
        {errors.terms && <small className="err-msg" role="alert">{errors.terms}</small>}
      </div>
      {alert && <p className="form-alert" role="alert">{alert}</p>}
      <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={busy}>
        {busy ? t('co_sending') : `${t('design_confirm')} · ${money(total)}`}
      </button>
      <button type="button" className="link-btn dz-decline" onClick={decline} disabled={busy}>{t('design_decline')}</button>
      {termsOpen && (
        <Suspense fallback={null}>
          <TermsDialog onClose={() => setTermsOpen(false)} onAccept={() => { setTerms(true); setTermsOpen(false); }} />
        </Suspense>
      )}
    </form>
  );
}

export default function DesignStatus({ number }) {
  const { t, L } = useLang();
  const { query } = useRoute();
  usePageMeta(t('design_req', number));
  const k = query.k || savedDesigns().find(d => d.number === number)?.k || '';
  const [state, setState] = useState({ loading: true, request: null });

  useEffect(() => {
    let alive = true;
    if (!k) { setState({ loading: false, request: null }); return undefined; }
    api.design(number, k).then(r => {
      if (!alive) return;
      rememberDesign(number, k); // opened from the SMS / WhatsApp link: keep it on this device
      setState({ loading: false, request: r.request });
    }).catch(() => alive && setState({ loading: false, request: null }));
    return () => { alive = false; };
  }, [number, k]);

  const r = state.request;
  if (state.loading) return <div className="page-loading" aria-busy="true" />;
  if (!r) {
    return (
      <section className="wrap"><div className="empty-state" style={{ minHeight: '50vh' }}>
        <h3>{t('design_not_found')}</h3>
        <div className="btn-row"><a className="btn btn-primary" href="/design">{t('nav_design')} <Icon name="arrow" /></a></div>
      </div></section>
    );
  }
  const p = r.product ? byId(r.product) : null;
  const statusText = { new: t('design_new_text'), rejected: t('design_rejected_text'), declined: t('design_declined_text') }[r.status];

  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <nav className="crumbs" aria-label="breadcrumb"><a href="/">{t('nav_home')}</a><span>/</span><a href="/design">{t('nav_design')}</a><span>/</span><span aria-current="page">{r.number}</span></nav>
          <h1 className="page-title">{t('design_req', r.number)}</h1>
          <span className={`dz-pill is-${r.status}`}>{t(`design_status_${r.status}`)}</span>
        </div>
      </section>
      <section className="wrap dz-status">
        <div className="co-card dz-summary">
          <div className="dz-item">
            {p ? <ProductArt type={p.art} color={r.color || p.colors[0]} /> : <span className="dz-other-ic"><Icon name="sparkle" /></span>}
            <div>
              <b>{r.productName ? L(r.productName) : t('design_other')}</b>
              <small className="muted">{[r.color && L(COLORS[r.color]), `× ${r.qty}`].filter(Boolean).join(' · ')}</small>
            </div>
          </div>
          <p className="dz-desc">{r.description}</p>
          {r.images.length > 0 && (
            <>
              <p className="dz-label">{t('design_your_pictures')}</p>
              <div className="dz-thumbs">
                {r.images.map(img => (
                  <a key={img.url} className="dz-thumb" href={img.url} target="_blank" rel="noopener noreferrer"><img src={img.thumb} alt="" loading="lazy" /></a>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="dz-side">
          {r.quote && (
            <div className="co-card dz-quote">
              <p className="dz-label">{t('design_price_each')}</p>
              <p className="dz-price">{money(r.quote.price)} {r.qty > 1 && <small>× {r.qty} = {money(r.quote.total)}</small>}</p>
              {r.quote.makeDays && <p className="muted"><Icon name="clock" /> {t('design_make_days', r.quote.makeDays)}</p>}
              {r.quote.note && <blockquote className="dz-note"><small>{t('design_from_workshop')}</small>{r.quote.note}</blockquote>}
            </div>
          )}
          {statusText && <div className={`co-card dz-info is-${r.status}`}><p>{statusText}</p></div>}
          {r.status === 'accepted' && r.order && (
            <div className="co-card dz-info is-accepted">
              <p>{t('design_ordered_text', r.order)}</p>
              <a className="btn btn-primary" href={`/order/${r.order}`}>{t('design_view_order')} <Icon name="arrow" /></a>
            </div>
          )}
          {r.status === 'quoted' && <Confirm request={r} k={k} onDeclined={req => setState({ loading: false, request: req })} />}
        </div>
      </section>
    </>
  );
}
