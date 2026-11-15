import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { CONFIG } from '../data.js';
import { byId, useCatalog } from './catalog.jsx';

export { byId };

const StoreContext = createContext(null);

export const money = n => `${Math.round(n * 100) / 100} ₾`;
export const unitPrice = line => {
  const p = byId(line.id);
  if (!p) return 0;
  return p.price + (line.text && !p.personalIncluded ? CONFIG.engravingFee : 0);
};
export const shippingFor = (method, subtotal) =>
  method === 'pickup' || subtotal >= CONFIG.freeShipFrom ? 0 : CONFIG.shipping[method];

const lineKey = l => [l.id, l.color, l.size || '', l.text || '', l.font || ''].join('|');

function readJSON(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
}

export function StoreProvider({ children }) {
  const { products, status } = useCatalog();
  const [cart, setCart] = useState(() => readJSON('triada_cart', []));
  const [wish, setWish] = useState(() => readJSON('triada_wish', []));
  const [cartOpen, setCartOpen] = useState(false);
  const [quickView, setQuickView] = useState(null); // { id, color }

  useEffect(() => writeJSON('triada_cart', cart), [cart]);
  useEffect(() => writeJSON('triada_wish', wish), [wish]);

  // once the live catalogue arrives, drop anything the shop has hidden
  useEffect(() => {
    if (status !== 'live') return;
    setCart(prev => prev.filter(l => byId(l.id)));
    setWish(prev => prev.filter(id => byId(id)));
  }, [status, products]);

  // Shareable product links: #product-belt-classic opens that product's quick view
  useEffect(() => {
    const fromHash = () => {
      const m = location.hash.match(/^#product-([\w-]+)$/);
      if (m && byId(m[1])) setQuickView({ id: m[1] });
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, []);
  useEffect(() => {
    const isProductHash = /^#product-/.test(location.hash);
    if (quickView) history.replaceState(null, '', `${location.pathname}#product-${quickView.id}`);
    else if (isProductHash) history.replaceState(null, '', location.pathname + location.search);
  }, [quickView]);

  // lock page scroll while an overlay is open
  useEffect(() => {
    document.body.classList.toggle('no-scroll', cartOpen || !!quickView);
  }, [cartOpen, quickView]);

  const add = useCallback(item => {
    const line = { qty: 1, font: 'classic', ...item };
    line.text = (line.text || '').trim();
    line.key = lineKey(line);
    setCart(prev => {
      const existing = prev.find(l => l.key === line.key);
      if (existing) return prev.map(l => (l.key === line.key ? { ...l, qty: Math.min(99, l.qty + line.qty) } : l));
      return [...prev, line];
    });
    setQuickView(null);
    setCartOpen(true);
  }, []);

  const setQty = useCallback((key, qty) => {
    setCart(prev => (qty <= 0 ? prev.filter(l => l.key !== key) : prev.map(l => (l.key === key ? { ...l, qty: Math.min(99, qty) } : l))));
  }, []);

  const remove = useCallback(key => setCart(prev => prev.filter(l => l.key !== key)), []);
  const clear = useCallback(() => setCart([]), []);

  const toggleWish = useCallback(id => {
    setWish(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  }, []);

  const value = useMemo(() => {
    const lines = cart.filter(l => byId(l.id));
    const count = lines.reduce((s, l) => s + l.qty, 0);
    const subtotal = lines.reduce((s, l) => s + unitPrice(l) * l.qty, 0);
    return {
      cart: lines, count, subtotal, add, setQty, remove, clear,
      wish, toggleWish,
      cartOpen, setCartOpen,
      quickView, setQuickView
    };
    // products: re-price when the live catalogue arrives
  }, [cart, wish, cartOpen, quickView, add, setQty, remove, clear, toggleWish, products]); // eslint-disable-line react-hooks/exhaustive-deps

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export const useStore = () => useContext(StoreContext);
