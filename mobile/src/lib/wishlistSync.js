import { useEffect, useRef } from 'react';
import { api } from './api';
import { useAuth } from './auth';
import { useShop } from './shop';

/** Saved items follow the account: merged with the account's list on sign-in, then every change is saved. */
export default function WishlistSync() {
  const { customer } = useAuth();
  const { wish, wishReady, replaceWish } = useShop();
  const merged = useRef(null);
  const latest = useRef(wish);
  useEffect(() => { latest.current = wish; }, [wish]);

  useEffect(() => {
    if (!customer) { merged.current = null; return undefined; }
    if (!wishReady || merged.current === customer.phone) return undefined;
    let alive = true;
    api.wishlist().then(({ items }) => {
      if (!alive) return;
      const all = [...new Set([...items, ...latest.current])];
      merged.current = customer.phone;
      replaceWish(all);
      if (all.length !== items.length) api.saveWishlist(all).catch(() => {});
    }).catch(() => {});
    return () => { alive = false; };
  }, [customer, wishReady, replaceWish]);

  useEffect(() => {
    if (!customer || merged.current !== customer.phone) return undefined;
    const id = setTimeout(() => api.saveWishlist(wish).catch(() => {}), 600);
    return () => clearTimeout(id);
  }, [wish, customer]);

  return null;
}
