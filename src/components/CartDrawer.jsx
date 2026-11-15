import { useEffect } from 'react';
import { COLORS, CONFIG } from '../data.js';
import { useLang } from '../lib/i18n.jsx';
import { navigate } from '../lib/router.jsx';
import { byId, money, unitPrice, useStore } from '../lib/store.jsx';
import Icon from './Icon.jsx';
import ProductArt from './ProductArt.jsx';

function CartLine({ line }) {
  const { t, L } = useLang();
  const { setQty, remove } = useStore();
  const p = byId(line.id);
  return (
    <li className="cart-line">
      <ProductArt className="cart-thumb" type={p.art} color={line.color} text={line.text} font={line.font} />
      <div className="cart-info">
        <span className="cart-name">{L(p.name)}</span>
        <p className="cart-meta">
          {L(COLORS[line.color])}
          {line.size && <> · <b>{line.size} სმ</b></>}
        </p>
        {line.text && <p className="cart-meta">✎ „{line.text}“</p>}
        <div className="cart-row">
          <div className="stepper">
            <button onClick={() => setQty(line.key, line.qty - 1)} aria-label="−">−</button>
            <span>{line.qty}</span>
            <button onClick={() => setQty(line.key, line.qty + 1)} aria-label="+">+</button>
          </div>
          <strong>{money(unitPrice(line) * line.qty)}</strong>
        </div>
        <button className="link-btn" onClick={() => remove(line.key)}>{t('remove')}</button>
      </div>
    </li>
  );
}

export default function CartDrawer() {
  const { t } = useLang();
  const { cart, count, subtotal, cartOpen, setCartOpen } = useStore();
  const close = () => setCartOpen(false);
  const left = Math.max(0, Math.round((CONFIG.freeShipFrom - subtotal) * 100) / 100);
  const pct = Math.min(100, (subtotal / CONFIG.freeShipFrom) * 100);

  useEffect(() => {
    if (!cartOpen) return;
    const onKey = e => e.key === 'Escape' && setCartOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cartOpen, setCartOpen]);


  return (
    <>
      {cartOpen && <div className="scrim" onClick={close} />}
      <aside className={`drawer drawer-right ${cartOpen ? 'is-open' : ''}`} aria-hidden={!cartOpen} aria-label={t('cart')}>
        <div className="drawer-head">
          <h2>{t('cart')} <span>({count})</span></h2>
          <button className="icon-btn" onClick={close} aria-label={t('close')}><Icon name="close" /></button>
        </div>

        {cart.length ? (
          <>
            <div className={`ship-progress ${left <= 0 ? 'done' : ''}`}>
              <p dangerouslySetInnerHTML={{ __html: left > 0 ? t('free_left', left) : t('free_ok') }} />
              <div className="bar"><span style={{ width: `${pct}%` }} /></div>
            </div>
            <ul className="cart-lines">
              {cart.map(l => <CartLine key={l.key} line={l} />)}
            </ul>
            <div className="drawer-foot">
              <div className="row"><span>{t('subtotal')}</span><strong>{money(subtotal)}</strong></div>
              <p className="muted small">{t('shipping_calc')}</p>
              <button className="btn btn-primary btn-lg btn-block" onClick={() => { close(); navigate('/checkout'); }}>{t('checkout')} <Icon name="arrow" /></button>
              <button className="btn btn-ghost btn-block" onClick={close}>{t('continue')}</button>
            </div>
          </>
        ) : (
          <div className="empty-state">
            <ProductArt className="es-art" type="belt" color="cognac" />
            <h3>{t('cart_empty')}</h3>
            <p>{t('cart_empty_text')}</p>
            <a className="btn btn-primary" href="/#shop-belts" onClick={close}>{t('promo_cta')}</a>
          </div>
        )}
      </aside>
    </>
  );
}
