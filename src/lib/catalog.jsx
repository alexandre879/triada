import { createContext, useContext, useEffect, useState } from 'react';
import { CONFIG, PRODUCTS } from '../data.js';
import { api } from './api.js';

/*
 * Products and prices come from Django (/api/catalog/).
 * The bundled catalogue in data.js renders instantly and is the fallback if the API is unreachable.
 */
let current = PRODUCTS;
export const byId = id => current.find(p => p.id === id);

const CatalogContext = createContext({ products: PRODUCTS, status: 'loading' });

function applyServerConfig(c) {
  if (!c) return;
  Object.assign(CONFIG, {
    engravingFee: c.engravingFee,
    freeShipFrom: c.freeShipFrom,
    shipping: c.shipping,
    beltSizes: c.beltSizes,
    maxEngraving: c.maxEngraving
  });
  if (c.whatsapp) CONFIG.whatsapp = c.whatsapp;
  CONFIG.paymentProviders = c.paymentProviders || [];
  if (Array.isArray(c.paymentMethods)) CONFIG.paymentMethods = c.paymentMethods;
  if (typeof c.requireLogin === 'boolean') CONFIG.requireLogin = c.requireLogin;
  CONFIG.assistant = c.assistant === true;
  if (c.map) CONFIG.map = c.map;
  if (c.courier) CONFIG.courier = c.courier;
  if (c.videoMaxMb) CONFIG.videoMaxMb = c.videoMaxMb;
  if (c.imageMaxMb) CONFIG.imageMaxMb = c.imageMaxMb;
}

export function CatalogProvider({ children }) {
  const [state, setState] = useState({ products: PRODUCTS, status: 'loading' });

  useEffect(() => {
    let alive = true;
    api.catalog()
      .then(({ products, config }) => {
        if (!alive) return;
        applyServerConfig(config);
        current = products;
        setState({ products, status: 'live' });
      })
      .catch(() => alive && setState(s => ({ ...s, status: 'offline' })));
    return () => { alive = false; };
  }, []);

  return <CatalogContext.Provider value={state}>{children}</CatalogContext.Provider>;
}

export const useCatalog = () => useContext(CatalogContext);
