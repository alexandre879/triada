import { useEffect, useState } from 'react';
import { ORDER_STATUSES } from '../data.js';
import Icon from '../components/Icon.jsx';
import ProductVisual from '../components/ProductVisual.jsx';
import { formatPhone } from '../components/SignInDialog.jsx';
import { useAccount } from '../lib/account.jsx';
import { ApiError, api } from '../lib/api.js';
import { byId } from '../lib/catalog.jsx';
import { useLang } from '../lib/i18n.jsx';
import { usePageMeta } from '../lib/seo.js';
import { money } from '../lib/store.jsx';

const FIELDS = [['firstName', 'co_first', 'given-name', 60], ['lastName', 'co_last', 'family-name', 60],
  ['email', 'co_email', 'email', 120], ['city', 'co_city', 'address-level2', 60], ['address', 'co_address', 'street-address', 200]];

function OrderRow({ o }) {
  const { t, L, lang } = useLang();
  const first = o.items[0];
  const p = first && byId(first.productId);
  const count = o.items.reduce((n, i) => n + i.qty, 0);
  const date = new Intl.DateTimeFormat(lang === 'ka' ? 'ka-GE' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(o.createdAt));
  const status = ORDER_STATUSES[o.status];
  return (
    <li>
      <a className="acc-order" href={`/order/${o.number}`}>
        <span className="sum-thumb">{p && <ProductVisual p={p} color={first.color} text={first.engraving} font={first.font || 'classic'} />}</span>
        <span className="acc-order-main">
          <b>{o.number}</b>
          <small>{date} · {t('acc_items', count)}</small>
        </span>
        <span className="acc-status" style={{ '--c': status?.color }}>{status ? L(status) : o.status}</span>
        <strong>{money(o.total)}</strong>
        <Icon name="arrow" />
      </a>
    </li>
  );
}

function Details({ customer, onSaved }) {
  const { t } = useLang();
  const [form, setForm] = useState(() => Object.fromEntries(FIELDS.map(([k]) => [k, customer[k] || ''])));
  const [state, setState] = useState('');
  const save = async e => {
    e.preventDefault();
    setState('saving');
    try {
      const { customer: c } = await api.updateAccount(form);
      onSaved(c);
      setState('saved');
    } catch (err) {
      setState(err instanceof ApiError && err.code === 'validation' ? 'invalid' : 'error');
    }
  };
  return (
    <form className="co-card" onSubmit={save} noValidate>
      <h2>{t('acc_details')}</h2>
      <p className="muted small">{t('acc_details_sub')}</p>
      <div className="field-row">
        {FIELDS.map(([k, label, auto, max]) => (
          <label key={k} className="field"><span>{t(label)}</span>
            <input type={k === 'email' ? 'email' : 'text'} value={form[k]} autoComplete={auto} maxLength={max}
              onChange={e => { setForm(f => ({ ...f, [k]: e.target.value })); setState(''); }} />
          </label>
        ))}
      </div>
      {state === 'invalid' && <p className="form-alert" role="alert">{t('err_fix')}</p>}
      {state === 'error' && <p className="form-alert" role="alert">{t('err_server')}</p>}
      <div className="btn-row">
        <button className="btn btn-primary" disabled={state === 'saving'}>{t('acc_save')}</button>
        {state === 'saved' && <span className="acc-saved"><Icon name="check" /> {t('acc_saved')}</span>}
      </div>
    </form>
  );
}

/** Delivered items the customer hasn't reviewed yet. */
function ToReview() {
  const { t, L } = useLang();
  const [items, setItems] = useState([]);
  useEffect(() => { api.reviewable().then(r => setItems(r.items)).catch(() => {}); }, []);
  const list = items.map(i => ({ ...i, p: byId(i.productId) })).filter(i => i.p);
  if (!list.length) return null;
  return (
    <div className="co-card acc-review">
      <h2>{t('acc_to_review')}</h2>
      <p className="muted small">{t('acc_to_review_sub')}</p>
      <ul>
        {list.map(i => (
          <li key={i.productId}>
            <span className="sum-thumb"><ProductVisual p={i.p} color={i.color} /></span>
            <b>{L(i.p.name)}</b>
            <a className="btn btn-outline" href={`/product/${i.productId}#reviews`}><Icon name="sparkle" /> {t('acc_review_btn')}</a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** /account — the signed-in customer's orders and saved details. */
export default function Account() {
  const { t } = useLang();
  const { customer, loading, signIn, signOut, setCustomer } = useAccount();
  const [orders, setOrders] = useState(null);
  usePageMeta(t('acc_title'));

  useEffect(() => {
    if (!customer) return;
    api.myOrders().then(r => setOrders(r.orders)).catch(err => {
      if (err instanceof ApiError && err.status === 401) setCustomer(null);
      else setOrders([]);
    });
  }, [customer?.phone]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <div className="page-loading" aria-busy="true" />;

  if (!customer) {
    return (
      <section className="wrap">
        <div className="order-done">
          <div className="order-check track"><Icon name="user" /></div>
          <h1>{t('acc_title')}</h1>
          <p className="muted">{t('acc_signed_out_text')}</p>
          <div className="order-actions">
            <button className="btn btn-primary btn-lg" onClick={() => signIn()}><Icon name="phone" /> {t('sign_in')}</button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="wrap account">
      <div className="acc-head">
        <div>
          <p className="eyebrow">{t('acc_title')}</p>
          <h1 className="page-title">{t('acc_hello', customer.firstName)}</h1>
          <p className="muted"><Icon name="phone" className="inline-ic" /> {formatPhone(customer.phone)}</p>
        </div>
        <button className="btn btn-outline" onClick={() => signOut()}><Icon name="logout" /> {t('acc_signout')}</button>
      </div>

      <div className="acc-grid">
        <div className="co-card">
          <h2>{t('acc_orders')}</h2>
          {orders === null ? <div className="acc-loading" aria-busy="true" />
            : orders.length ? <ul className="acc-orders">{orders.map(o => <OrderRow key={o.number} o={o} />)}</ul>
              : (
                <div className="acc-empty">
                  <p className="muted">{t('acc_no_orders')}</p>
                  <a className="btn btn-primary" href="/shop">{t('hero_cta')} <Icon name="arrow" /></a>
                </div>
              )}
        </div>
        <div className="acc-side">
          <ToReview />
          <Details customer={customer} onSaved={setCustomer} />
          <button className="link-btn" onClick={() => signOut(true)}>{t('acc_signout_all')}</button>
        </div>
      </div>
    </section>
  );
}
