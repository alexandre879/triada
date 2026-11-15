import { useState } from 'react';
import { COLORS, CONFIG, ORDER_STATUSES } from '../data.js';
import Icon from '../components/Icon.jsx';
import ProductArt from '../components/ProductArt.jsx';
import { ApiError, api } from '../lib/api.js';
import { byId } from '../lib/catalog.jsx';
import { useLang } from '../lib/i18n.jsx';
import { usePageMeta } from '../lib/seo.js';
import { money } from '../lib/store.jsx';
import { LAST_ORDER_KEY } from './Checkout.jsx';

const FLOW = ['new', 'confirmed', 'in_production', 'shipped', 'delivered'];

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
    return new Intl.DateTimeFormat(lang === 'ka' ? 'ka-GE' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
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

function OrderDetails({ order, fresh }) {
  const { t, L, lang } = useLang();
  const waText = `${t('order_no')}: ${order.number}`;
  return (
    <div className="order-done">
      {fresh && <div className="order-check"><Icon name="check" /></div>}
      <h1>{fresh ? t('thanks') : t('track_title')}</h1>
      <span className="order-no">{t('order_no')}: {order.number}</span>
      {fresh && <p className="muted">{t('order_next')}</p>}

      <div className="co-card">
        <StatusSteps order={order} />
      </div>

      <div className="co-card">
        <h2>{t('order_items')}</h2>
        <ul className="sum-lines">
          {order.items.map((i, idx) => {
            const p = byId(i.productId);
            return (
              <li key={idx} className="sum-line">
                <span className="sum-thumb">
                  {p && <ProductArt type={p.art} color={i.color} text={i.engraving} font={i.font || 'classic'} />}
                  <i>{i.qty}</i>
                </span>
                <span>
                  <b>{L(i.name)}</b>
                  <small>{[L(COLORS[i.color]), i.size && `${i.size} სმ`, i.engraving && `„${i.engraving}“`].filter(Boolean).join(' · ')}</small>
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
          <div><dt>{t('co_delivery')}</dt><dd>{t(`ship_${order.shippingMethod}`)}{order.address && ` — ${order.city}, ${order.address}`}</dd></div>
          <div><dt>{t('co_payment')}</dt><dd>{t(`pay_${order.paymentMethod}`)}</dd></div>
        </dl>
      </div>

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
  usePageMeta(t('track_title'));
  const [fresh] = useState(() => (number ? readLastOrder(number) : null));
  const [found, setFound] = useState(null);
  const order = found || fresh;
  return (
    <section className="wrap">
      {order ? <OrderDetails order={order} fresh={!!fresh && !found} /> : <Lookup key={number} initialNumber={number} onFound={setFound} />}
    </section>
  );
}
