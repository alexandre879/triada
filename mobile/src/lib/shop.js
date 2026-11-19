import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { absolute } from './config';

/*
 * Catalogue (from the shop's API, cached for offline use) and the cart (kept on the phone).
 * Prices shown here are previews — the server recalculates every total at checkout.
 */
const CATALOG_KEY = 'triada_catalog';
const CART_KEY = 'triada_cart';
const WISH_KEY = 'triada_wish';
const ShopContext = createContext(null);

const DEFAULT_CONFIG = {
  engravingFee: 5, freeShipFrom: 0, shipping: { tbilisi_express: 10, tbilisi: 6, regions: 8, village: 13, township: 13, pickup: 0 }, beltSizes: [110, 115, 120, 125, 130, 135, 140, 145, 150],
  maxEngraving: 12, paymentProviders: [], paymentMethods: ['cod'], requireLogin: true, colors: {}, categories: [], map: { bounds: [41.0, 39.9, 43.7, 46.8] }
};

const lineKey = l => [l.id, l.color, l.size || '', l.text || ''].join('|');

/** Best picture for a product in a colour: a real photo if the shop uploaded one, else the rendered illustration. */
export function productImage(p, color) {
  const photos = p?.images || [];
  const photo = photos.find(i => i.color === color) || (photos.length && !photos.some(i => i.color) ? photos[0] : null);
  if (photo) return { uri: absolute(photo.thumb || photo.url) };
  return { uri: absolute(`/art/${p.id}-${color || p.colors[0]}.webp`) };
}

export function ShopProvider({ children }) {
  const [products, setProducts] = useState([]);
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [status, setStatus] = useState('loading'); // loading | live | cached | error
  const [cart, setCart] = useState([]);
  const [cartReady, setCartReady] = useState(false);
  const [wish, setWish] = useState([]);
  const [wishReady, setWishReady] = useState(false);

  // live catalogue; offline → the copy saved last time
  const load = useCallback(() => api.catalog()
    .then(data => {
      setProducts(data.products);
      setConfig({ ...DEFAULT_CONFIG, ...data.config });
      setStatus('live');
      AsyncStorage.setItem(CATALOG_KEY, JSON.stringify(data)).catch(() => {});
    })
    .catch(() => AsyncStorage.getItem(CATALOG_KEY).catch(() => null).then(cached => {
      if (!cached) { setStatus('error'); return; }
      const data = JSON.parse(cached);
      setProducts(data.products);
      setConfig({ ...DEFAULT_CONFIG, ...data.config });
      setStatus('cached');
    })), []);

  useEffect(() => {
    load();
    AsyncStorage.getItem(CART_KEY).then(v => { if (v) setCart(JSON.parse(v)); }).catch(() => {}).finally(() => setCartReady(true));
    AsyncStorage.getItem(WISH_KEY).then(v => { if (v) setWish(JSON.parse(v)); }).catch(() => {}).finally(() => setWishReady(true));
  }, [load]);

  useEffect(() => {
    if (cartReady) AsyncStorage.setItem(CART_KEY, JSON.stringify(cart)).catch(() => {});
  }, [cart, cartReady]);
  useEffect(() => {
    if (wishReady) AsyncStorage.setItem(WISH_KEY, JSON.stringify(wish)).catch(() => {});
  }, [wish, wishReady]);
  const toggleWish = useCallback(id => setWish(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])), []);

  const byId = useCallback(id => products.find(p => p.id === id), [products]);

  const unitPrice = useCallback(line => {
    const p = byId(line.id);
    if (!p) return 0;
    return p.price + (line.text && !p.personalIncluded ? config.engravingFee : 0);
  }, [byId, config.engravingFee]);

  const add = useCallback(line => {
    const item = { qty: 1, size: null, text: '', ...line };
    item.key = lineKey(item);
    setCart(prev => {
      const existing = prev.find(l => l.key === item.key);
      if (existing) return prev.map(l => (l.key === item.key ? { ...l, qty: Math.min(99, l.qty + item.qty) } : l));
      return [...prev, item];
    });
  }, []);
  const setQty = useCallback((key, qty) => setCart(prev => (qty < 1 ? prev.filter(l => l.key !== key) : prev.map(l => (l.key === key ? { ...l, qty: Math.min(99, qty) } : l)))), []);
  const clear = useCallback(() => setCart([]), []);

  // items the shop no longer sells are dropped once the live catalogue is known
  const lines = useMemo(() => (status === 'loading' ? cart : cart.filter(l => byId(l.id))), [cart, byId, status]);
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const subtotal = lines.reduce((s, l) => s + unitPrice(l) * l.qty, 0);
  const toApiItems = () => lines.map(l => ({ id: l.id, color: l.color, size: l.size ?? null, text: l.text || '', font: 'classic', qty: l.qty }));

  const value = { products, config, status, reload: load, byId, cart: lines, count, subtotal, unitPrice, add, setQty, clear, toApiItems,
    wish, wishReady, toggleWish, replaceWish: setWish };
  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export const useShop = () => useContext(ShopContext);
