import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { SITE } from './config';

/* Django REST API client. The sign-in token lives in the phone's secure storage (Keychain / Keystore). */
const TOKEN_KEY = 'triada_token';
const web = Platform.OS === 'web'; // browser preview only: no secure storage there

export const tokenStore = {
  get: () => (web ? Promise.resolve(globalThis.localStorage?.getItem(TOKEN_KEY) ?? null) : SecureStore.getItemAsync(TOKEN_KEY)),
  set: v => (web ? Promise.resolve(globalThis.localStorage?.setItem(TOKEN_KEY, v)) : SecureStore.setItemAsync(TOKEN_KEY, v)),
  clear: () => (web ? Promise.resolve(globalThis.localStorage?.removeItem(TOKEN_KEY)) : SecureStore.deleteItemAsync(TOKEN_KEY))
};

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || `HTTP ${status}`);
    this.status = status;
    this.code = body?.error || 'error';
    this.fields = body?.fields || {};
    this.retryAfter = body?.retryAfter || 0;
  }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = fn => { onUnauthorized = fn; };

async function request(method, path, data) {
  const token = await tokenStore.get();
  let res;
  try {
    res = await fetch(`${SITE}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(data ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: data ? JSON.stringify(data) : undefined
    });
  } catch {
    throw new ApiError(0, { error: 'network' });
  }
  const body = await res.json().catch(() => null);
  if (res.status === 401 && token && body?.error !== 'login_required') onUnauthorized(); // token revoked / expired
  if (!res.ok) throw new ApiError(res.status, body);
  return body;
}

const q = encodeURIComponent;
export const api = {
  catalog: () => request('GET', '/api/catalog/'),
  quote: payload => request('POST', '/api/cart/quote/', payload),
  createOrder: payload => request('POST', '/api/orders/', payload),
  getOrder: number => request('GET', `/api/orders/${q(number)}/`),
  cancelOrder: number => request('POST', `/api/orders/${q(number)}/cancel/`, {}),
  pay: number => request('POST', `/api/orders/${q(number)}/pay/`, {}),
  paymentStatus: number => request('POST', `/api/orders/${q(number)}/payment/`, {}),
  requestCode: (phone, lang) => request('POST', '/api/auth/code/', { phone, lang }),
  verifyCode: (phone, code) => request('POST', '/api/auth/verify/', { phone, code, client: 'app' }),
  logout: () => request('POST', '/api/auth/logout/', {}),
  account: () => request('GET', '/api/account/'),
  updateAccount: data => request('PATCH', '/api/account/', data),
  myOrders: () => request('GET', '/api/account/orders/'),
  reviews: slug => request('GET', `/api/products/${q(slug)}/reviews/`),
  wishlist: () => request('GET', '/api/account/wishlist/'),
  saveWishlist: items => request('PUT', '/api/account/wishlist/', { items }),
  postReview: (slug, data) => request('POST', `/api/products/${q(slug)}/reviews/`, data),
  reverseGeocode: (lat, lng, lang) => request('GET', `/api/geo/reverse/?lat=${lat}&lng=${lng}&lang=${lang}`)
};
