import { useEffect, useState } from 'react';
import { COLORS, CONFIG, ORDER_STATUSES } from '../data.js';
import Icon from '../components/Icon.jsx';
import MyOrders from '../components/MyOrders.jsx';
import ProductVisual from '../components/ProductVisual.jsx';
import { useAccount } from '../lib/account.jsx';
import { ApiError, api } from '../lib/api.js';
import { byId } from '../lib/catalog.jsx';
import { localeOf, useLang } from '../lib/i18n.jsx';
import { rememberOrder, savedOrders } from '../lib/myorders.js';
import { useRoute } from '../lib/router.jsx';
import { usePageMeta } from '../lib/seo.js';
import { foreignMoney, money, useStore } from '../lib/store.jsx';
import { LAST_ORDER_KEY } from './Checkout.jsx';

const FLOW = ['new', 'confirmed', 'shipped'];  // received → confirmed → shipped

const PAID = ['paid', 'refunded', 'partially_refunded'];

function saveLastOrder(order) {
  try { sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(order)); } catch { /* ignore */ }
}

function bankName(id, L) {
  const b = (CONFIG.paymentProviders || []).find(x => x.id === id);
  return b ? L(b.name) : (id || '').toUpperCase();
}

function readLastOrder(number) {
  try {
    const o = JSON.parse(sessionStorage.getItem(LAST_ORDER_KEY) || 'null');
    return o && o.number === number ? o : null;
  } catch {
    return null;
  }
}

function formatDate(iso, lang) {
  try {
    return new Intl.DateTimeFormat(localeOf(lang), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function StatusSteps({ order }) {
  const { L, lang, t } = useLang();
  if (order.status === 'cancelled') return <p className="form-alert">{t('order_cancelled')}</p>;
  const reached = FLOW.indexOf(order.status);
  const when = Object.fromEntries(order.events.map(e => [e.status, e.at]));
  return (
    <ol className="status-steps">
      {FLOW.map((s, i) => (
        <li key={s} className={i <= reached ? 'done' : ''} style={{ '--c': ORDER_STATUSES[s].color }}>
          <span className="dot">{i <= reached && <Icon name="check" />}</span>
          <b>{L(ORDER_STATUSES[s])}</b>
          {when[s] && <small>{formatDate(when[s], lang)}</small>}
        </li>
      ))}
    </ol>
  );
}

/** Card orders that aren't paid yet: pay / retry through the bank. */
function PayPanel({ order }) {
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const failed = order.paymentStatus === 'failed';
  const viaPaypal = order.paymentProvider === 'paypal';
  const pay = async () => {
    setBusy(true);
    setError('');
    try {
      const { redirectUrl } = await api.pay(order.number, order.phone);
      window.location.assign(redirectUrl);
    } catch {
      setError(t('err_payment'));
      setBusy(false);
    }
  };
  return (
    <div className={`co-card pay-panel ${failed ? 'is-failed' : ''}`}>
      <p>{failed ? t(viaPaypal ? 'paypal_failed_text' : 'pay_failed_text') : t(viaPaypal ? 'paypal_secure' : 'secure_payment')}</p>
      {error && <p className="form-alert" role="alert">{error}</p>}
      <button className="btn btn-primary btn-lg" onClick={pay} disabled={busy}>
        {!viaPaypal && <Icon name="card" />} {busy ? t('co_redirecting') : `${failed ? t('pay_retry') : t(viaPaypal ? 'paypal_go' : 'pay_now')} · ${money(order.total)}`}
      </button>
    </div>
  );
}

/** The owner's self-service: cancel while it's still new and unpaid; put the same items in the cart again. */
function OrderSelfService({ order, onChange }) {
  const { t } = useLang();
  const { customer } = useAccount();
  const { add } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const owner = customer && customer.phone === order.phone;
  const cancellable = owner && order.status === 'new' && !['paid', 'pending'].includes(order.paymentStatus);
  const again = order.items.filter(i => byId(i.productId));
  const cancel = async () => {
    if (!window.confirm(t('order_cancel_confirm'))) return;
    setBusy(true);
    setError('');
    try {
      onChange((await api.cancelOrder(order.number)).order);
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'not_cancellable' ? t('order_not_cancellable') : t('err_server'));
    } finally {
      setBusy(false);
    }
  };
  const reorder = () => again.forEach(i => add({ id: i.productId, color: i.color, size: i.size, text: i.engraving || '', font: i.font || 'classic', qty: i.qty }));
  if (!cancellable && !again.length) return null;
  return (
    <>
      {error && <p className="form-alert" role="alert">{error}</p>}
      <div className="order-actions order-self">
        {again.length > 0 && <button className="btn btn-outline" onClick={reorder}><Icon name="ret" /> {t('order_again')}</button>}
        {cancellable && <button className="btn btn-ghost" onClick={cancel} disabled={busy}>{busy ? '…' : t('order_cancel')}</button>}
      </div>
    </>
  );
}

function OrderDetails({ order, fresh, returning, checking, startFailed, cancelled, onChange }) {
  const { t, L, lang } = useLang();
  const waText = `${t('order_no')}: ${order.number}`;
  const card = order.paymentMethod === 'card';
  const viaPaypal = order.paymentProvider === 'paypal';
  const paid = PAID.includes(order.paymentStatus);

  // headline: thank-you for new orders; for card payments, what the bank said
  let head = fresh ? { icon: 'check', tone: '', title: t('thanks') } : { icon: null, title: t('track_title') };
  if (card && (returning || fresh)) {
    if (checking) head = { icon: 'clock', tone: 'wait', title: t('pay_checking') };
    else if (paid) head = { icon: 'check', tone: '', title: returning ? t('pay_ok_title') : t('thanks') };
    else if (order.paymentStatus === 'failed') head = { icon: 'close', tone: 'bad', title: t('pay_failed_title') };
    else if (order.paymentStatus === 'pending') head = { icon: 'clock', tone: 'wait', title: t('pay_status_pending') };
  }
  // came back with "Cancel" on PayPal's page: nothing was charged, the order is kept
  if (card && cancelled && !paid) head = { icon: 'close', tone: 'bad', title: t('pay_cancelled_title') };
  const showPay = card && !paid && !checking && order.status !== 'cancelled';

  return (
    <div className="order-done">
      {head.icon && <div className={`order-check ${head.tone}`}><Icon name={head.icon} /></div>}
      <h1>{head.title}</h1>
      <span className="order-no">{t('order_no')}: {order.number}</span>
      {fresh && (!card || paid) && <p className="muted">{t('order_next')}</p>}
      {fresh && <p className="saved-note"><Icon name="check" /> <a href="/order">{t('my_orders_saved')}</a></p>}
      {card && order.paymentStatus === 'pending' && !checking && returning && <p className="muted">{t('pay_pending_text')}</p>}
      {card && cancelled && !paid && <p className="muted">{t('pay_cancelled_text')}</p>}

      {startFailed && showPay && <p className="form-alert" role="alert">{t('err_payment')}</p>}
      {showPay && <PayPanel order={order} />}

      <div className="co-card">
        <StatusSteps order={order} />
        {!['shipped', 'cancelled'].includes(order.status) && <p className="order-live"><i aria-hidden="true" /> {t('order_live')}</p>}
      </div>

      {order.courier && (
        <div className="co-card courier-box">
          <h2><Icon name="truck" /> {t('order_courier_title')}{order.courier.name && <> — {order.courier.name}</>}</h2>
          <dl className="order-meta">
            {order.courier.trackingCode && (
              <div>
                <dt>{t('order_tracking')}</dt>
                <dd>
                  <b className="tracking-code">{order.courier.trackingCode}</b>
                  {order.courier.trackingUrl && (
                    <a className="link-btn" href={order.courier.trackingUrl} target="_blank" rel="noopener noreferrer">{t('order_track_parcel')} →</a>
                  )}
                </dd>
              </div>
            )}
            {order.courier.phone && (
              <div>
                <dt>{t('order_courier_hotline')}</dt>
                <dd><a className="courier-phone" href={`tel:${order.courier.phone.replace(/[^\d+]/g, '')}`}><Icon name="phone" /> {order.courier.phone}</a></dd>
              </div>
            )}
          </dl>
        </div>
      )}

      <div className="co-card">
        <h2>{t('order_items')}</h2>
        <ul className="sum-lines">
          {order.items.map((i, idx) => {
            const p = byId(i.productId);
            return (
              <li key={idx} className="sum-line">
                <span className="sum-thumb">
                  {p && <ProductVisual p={p} color={i.color} text={i.engraving} font={i.font || 'classic'} />}
                  <i>{i.qty}</i>
                </span>
                <span>
                  <b>{L(i.name)}</b>
                  <small>{[i.productCode, L(COLORS[i.color]), i.size && `${i.size} ${t('cm')}`, i.engraving && `„${i.engraving}“`].filter(Boolean).join(' · ')}</small>
                </span>
                <span>{money(i.lineTotal)}</span>
              </li>
            );
          })}
        </ul>
        <div className="totals">
          <div><span>{t('subtotal')}</span><span>{money(order.subtotal)}</span></div>
          {order.discount > 0 && <div className="discount"><span>{t('discount')} ({order.couponCode})</span><span>−{money(order.discount)}</span></div>}
          <div><span>{t('shipping')}</span><span>{order.shipping ? money(order.shipping) : t('free')}</span></div>
          <div className="grand"><span>{t('total')}</span><span>{money(order.total)}</span></div>
        </div>
        <dl className="order-meta">
          <div><dt>{t('order_placed')}</dt><dd>{formatDate(order.createdAt, lang)}</dd></div>
          <div>
            <dt>{t('co_delivery')}</dt>
            <dd>
              {t(`ship_${order.shippingMethod}`)}{order.address && ` — ${order.city}, ${order.address}`}
              {order.location && (
                <a className="link-btn map-view" href={`https://www.google.com/maps/search/?api=1&query=${order.location.lat},${order.location.lng}`}
                  target="_blank" rel="noopener noreferrer"><Icon name="pin" /> {t('map_view')}</a>
              )}
            </dd>
          </div>
          {order.gift && <div><dt>🎁</dt><dd>{t('gift_title')}{order.giftMessage && <> — <em>„{order.giftMessage}“</em></>}</dd></div>}
          <div>
            <dt>{t('co_payment')}</dt>
            <dd>
              {viaPaypal ? 'PayPal' : <>{t(`pay_${order.paymentMethod}`)}{card && order.paymentProvider && ` · ${bankName(order.paymentProvider, L)}`}</>}
              {order.charged && ` · ${foreignMoney(order.charged.amount, order.charged.currency, lang)}`}
              {(card || order.paymentStatus !== 'unpaid') && (
                <span className={`pay-badge pay-${order.paymentStatus}`}>{t(`pay_status_${order.paymentStatus}`)}</span>
              )}
            </dd>
          </div>
        </dl>
      </div>

      <OrderSelfService order={order} onChange={onChange} />

      <div className="order-actions">
        <a className="btn btn-wa btn-lg" href={`https://wa.me/${CONFIG.whatsapp || ''}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noopener noreferrer">
          <Icon name="whatsapp" /> {t('send_wa')}
        </a>
        <a className="btn btn-outline btn-lg" href="/shop">{t('back_to_shop')}</a>
      </div>
    </div>
  );
}

function Lookup({ initialNumber, onFound }) {
  const { t } = useLang();
  const { customer } = useAccount();
  const [number, setNumber] = useState(initialNumber || '');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async e => {
    e.preventDefault();
    if (!number.trim() || !phone.trim()) { setError(t('err_required')); return; }
    setBusy(true);
    setError('');
    try {
      const { order } = await api.getOrder(number.trim(), phone);
      // update the address bar without re-routing (which would remount this page and lose the result)
      if (location.pathname !== `/order/${order.number}`) history.replaceState(null, '', `/order/${order.number}`);
      onFound(order);
    } catch (err) {
      setError(err instanceof ApiError && err.code === 'network' ? t('err_network')
        : err instanceof ApiError && err.code === 'rate_limited' ? t('err_rate') : t('track_not_found'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="order-done">
      <div className="order-check track"><Icon name="truck" /></div>
      <h1>{t('track_title')}</h1>
      <p className="muted">{t('track_sub')}</p>
      {customer && <p><a className="link-btn" href="/account">{t('track_signed_in')} →</a></p>}
      <MyOrders className="co-card" />
      <form className="co-card track-form" onSubmit={submit} noValidate>
        <label className="field"><span>{t('track_number')}</span>
          <input value={number} onChange={e => setNumber(e.target.value.toUpperCase())} placeholder="TR-261115-ABCD" autoComplete="off" />
        </label>
        <label className="field"><span>{t('co_phone')}</span>
          <div className="phone-input"><span>+995</span>
            <input type="tel" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="555 12 34 56" autoComplete="tel-national" />
          </div>
        </label>
        {error && <p className="form-alert" role="alert">{error}</p>}
        <button className="btn btn-primary btn-lg btn-block" disabled={busy}>{busy ? '…' : t('track_btn')}</button>
      </form>
    </div>
  );
}

export default function OrderPage({ number }) {
  const { t } = useLang();
  const { query } = useRoute();
  usePageMeta(t('track_title'));
  const [initial] = useState(() => (number ? readLastOrder(number) : null));
  const [order, setOrder] = useState(initial);
  const { customer, loading } = useAccount();
  // every order opened here (placed, looked up, or the account's own) joins "My orders" on this device
  useEffect(() => { if (order) rememberOrder(order); }, [order]);
  // live tracking: while the order is on its way, its status refreshes by itself (every 30 s, only while the tab is visible)
  useEffect(() => {
    if (!order || ['shipped', 'cancelled'].includes(order.status)) return undefined;
    const { number: n, phone } = order;
    let alive = true;
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      api.getOrder(n, phone).then(r => { if (alive && JSON.stringify(r.order) !== JSON.stringify(order)) setOrder(r.order); }).catch(() => {});
    };
    const id = setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => { alive = false; clearInterval(id); document.removeEventListener('visibilitychange', refresh); };
  }, [order]);
  // signed in: open your own order straight away (no phone needed); otherwise the lookup form
  const [owned, setOwned] = useState(initial ? 'done' : 'checking');
  useEffect(() => {
    if (initial || !number || loading) return;
    // an order this device remembers opens with the phone saved for it; signed-in owners need no phone
    const known = savedOrders().find(o => o.number === number);
    if (!customer && !known) { setOwned('done'); return; }
    let alive = true;
    api.getOrder(number, known?.phone || '').then(r => alive && setOrder(r.order)).catch(() => {}).finally(() => alive && setOwned('done'));
    return () => { alive = false; };
  }, [number, customer?.phone, loading]); // eslint-disable-line react-hooks/exhaustive-deps
  const returning = query.payment === 'return' || query.payment === 'error';
  const [checking, setChecking] = useState(returning && query.payment === 'return');

  // back from the bank: ask our server, which asks the bank (retry a few times while it's still processing)
  useEffect(() => {
    if (!returning || !order?.phone) return undefined;
    let alive = true;
    let tries = 0;
    let timer;
    const check = async () => {
      try {
        const { order: fresh } = await api.paymentStatus(order.number, order.phone);
        if (!alive) return;
        setOrder(fresh);
        if (initial) saveLastOrder(fresh);
        if (fresh.paymentStatus === 'pending' && ++tries < 8) {
          timer = setTimeout(check, 2500);
          return;
        }
      } catch { /* show what we have */ }
      if (alive) setChecking(false);
    };
    check();
    return () => { alive = false; clearTimeout(timer); };
  }, [returning, order?.number]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="wrap">
      {order
        ? <OrderDetails order={order} fresh={!!initial} returning={returning} checking={checking} startFailed={query.payment === 'error'}
            cancelled={query.payment === 'cancel'} onChange={setOrder} />
        : number && owned === 'checking' ? <div className="page-loading" aria-busy="true" />
          : <Lookup key={number} initialNumber={number} onFound={setOrder} />}
    </section>
  );
}
