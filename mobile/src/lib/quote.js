import { useEffect, useState } from 'react';
import { api } from './api';
import { useShop } from './shop';

/** Server-calculated totals (prices, promo code, delivery) for the current cart. */
export function useQuote(ship = 'tbilisi', coupon = '') {
  const { cart, toApiItems } = useShop();
  const [quote, setQuote] = useState(null);
  const key = JSON.stringify([cart.map(l => [l.key, l.qty]), ship, coupon]);
  useEffect(() => {
    if (!cart.length) return undefined;
    let alive = true;
    const id = setTimeout(() => {
      api.quote({ items: toApiItems(), shippingMethod: ship, couponCode: coupon })
        .then(q => alive && setQuote({ ...q, key })).catch(() => alive && setQuote(null));
    }, 200);
    return () => { alive = false; clearTimeout(id); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return cart.length && quote?.key === key ? quote : null;
}

export function couponMessage(t, q) {
  if (!q?.couponError) return '';
  return q.couponError === 'min_subtotal' ? t('coupon_min_subtotal', q.coupon?.minSubtotal) : t(`coupon_${q.couponError}`);
}
