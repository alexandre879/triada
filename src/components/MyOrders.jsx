import { useEffect, useState } from 'react';
import { ORDER_STATUSES } from '../data.js';
import { api } from '../lib/api.js';
import { byId } from '../lib/catalog.jsx';
import { useLang } from '../lib/i18n.jsx';
import { forgetSaved, mergeOrders, refreshSaved, savedOrders } from '../lib/myorders.js';
import { money } from '../lib/store.jsx';
import Icon from './Icon.jsx';
import ProductVisual from './ProductVisual.jsx';

export function OrderRow({ o }) {
  const { t, L, lang } = useLang();
  const first = o.items?.[0];
  const p = first && byId(first.productId);
  const count = (o.items || []).reduce((n, i) => n + i.qty, 0);
  let date = '';
  try { date = new Intl.DateTimeFormat(lang === 'ka' ? 'ka-GE' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(o.createdAt)); } catch { /* keep empty */ }
  const status = ORDER_STATUSES[o.status];
  return (
    <li>
      <a className="acc-order" href={`/order/${o.number}`}>
        <span className="sum-thumb">{p && <ProductVisual p={p} color={first.color} text={first.engraving} font={first.font || 'classic'} />}</span>
        <span className="acc-order-main">
          <b>{o.number}</b>
          <small>{[date, t('acc_items', count)].filter(Boolean).join(' · ')}</small>
        </span>
        <span className="acc-status" style={{ '--c': status?.color }}>{status ? L(status) : o.status}</span>
        <strong>{money(o.total)}</strong>
        <Icon name="arrow" />
      </a>
    </li>
  );
}

/**
 * The customer's orders: the ones remembered on this device (live status from the server) plus, when signed in,
 * the account's orders (`accountOrders`; null while they load). Renders nothing when there's nothing to show,
 * unless `empty` is given.
 */
export default function MyOrders({ accountOrders = [], empty = null, title = true, className = '' }) {
  const { t } = useLang();
  const [saved, setSaved] = useState(savedOrders);
  const [fresh, setFresh] = useState(null);

  useEffect(() => {
    const pairs = savedOrders().map(o => ({ number: o.number, phone: o.phone }));
    if (!pairs.length) return undefined;
    let alive = true;
    api.savedOrders(pairs)
      .then(r => {
        if (!alive) return;
        refreshSaved(r.orders);
        setFresh(r.orders);
        setSaved(savedOrders());
      })
      .catch(() => { /* offline: show the snapshots */ });
    return () => { alive = false; };
  }, []);

  const list = mergeOrders(accountOrders || [], fresh || [], saved);
  const loading = accountOrders === null && !list.length;
  if (loading) return <div className="acc-loading" aria-busy="true" />;
  if (!list.length) return empty;

  const forget = () => {
    if (!window.confirm(t('my_orders_forget_confirm'))) return;
    forgetSaved();
    setSaved([]);
    setFresh([]);
  };

  return (
    <div className={`my-orders ${className}`}>
      {title && <h2>{t('acc_orders')}</h2>}
      <ul className="acc-orders">{list.map(o => <OrderRow key={o.number} o={o} />)}</ul>
      {saved.length > 0 && (
        <p className="my-orders-device">
          <Icon name="phone" /> {t('my_orders_device')}
          <button className="link-btn" onClick={forget}>{t('my_orders_forget')}</button>
        </p>
      )}
    </div>
  );
}
