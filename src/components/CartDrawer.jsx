import { useEffect } from 'react';
import { COLORS, CONFIG } from '../data.js';
import { useLang } from '../lib/i18n.jsx';
import { navigate } from '../lib/router.jsx';
import { byId, money, unitPrice, useStore } from '../lib/store.jsx';
import Icon from './Icon.jsx';
import ProductArt from './ProductArt.jsx';
import ProductVisual from './ProductVisual.jsx';

// small add-ons suggested in the cart (never items already in it)
const UPSELL = ['keychain', 'cardholder', 'passport', 'wallet-bifold'];

function CartLine({ line, onNavigate }) {
  const { t, L } = useLang();
  const { setQty, remove } = useStore();
  const p = byId(line.id);
  const href = `/product/${p.id}?color=${line.color}`;
  return (
    <li className="cart-line">
      <a href={href} onClick={onNavigate} tabIndex={-1} aria-hidden="true">
        <ProductVisual className="cart-thumb" p={p} color={line.color} text={line.text} font={line.font} />
      </a>
      <div className="cart-info">
        <a className="cart-name" href={href} onClick={onNavigate}>{L(p.name)}</a>
        <p className="cart-meta">
          {L(COLORS[line.color])}
          {line.size && <> · <b>{line.size} {t('cm')}</b></>}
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

function Upsell({ onNavigate }) {
  const { t, L } = useLang();
  const { cart, add } = useStore();
  const inCart = new Set(cart.map(l => l.id));
  const picks = UPSELL.map(byId).filter(p => p && !inCart.has(p.id)).slice(0, 2);
  if (!picks.length) return null;
  return (
    <div className="upsell">
      <p className="upsell-title">{t('complete_set')}</p>
      {picks.map(p => (
        <div key={p.id} className="upsell-item">
          <a href={`/product/${p.id}`} onClick={onNavigate}><ProductVisual className="upsell-art" p={p} color={p.colors[0]} /></a>
          <a className="upsell-name" href={`/product/${p.id}`} onClick={onNavigate}>{L(p.name)}<small>{money(p.price)}</small></a>
          <button className="quick" onClick={() => add({ id: p.id, color: p.colors[0] })} aria-label={`${t('quick_add')}: ${L(p.name)}`}><Icon name="plus" /> {t('quick_add')}</button>
        </div>
      ))}
    </div>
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
            {CONFIG.freeShipFrom > 0 && (
              <div className={`ship-progress ${left <= 0 ? 'done' : ''}`}>
                <p dangerouslySetInnerHTML={{ __html: left > 0 ? t('free_left', left) : t('free_ok') }} />
                <div className="bar"><span style={{ width: `${pct}%` }} /></div>
              </div>
            )}
            <ul className="cart-lines">
              {cart.map(l => <CartLine key={l.key} line={l} onNavigate={close} />)}
            </ul>
            <Upsell onNavigate={close} />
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
            <a className="btn btn-primary" href="/shop" onClick={close}>{t('hero_cta')}</a>
          </div>
        )}
      </aside>
    </>
  );
}
