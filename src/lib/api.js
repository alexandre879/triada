/* Thin client for the Django REST API (proxied to :8000 in development). */

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || `HTTP ${status}`);
    this.status = status;
    this.code = body?.error || 'error';
    this.fields = body?.fields || {};
    this.retryAfter = body?.retryAfter || 0;
    this.body = body || {};
  }
}

async function request(method, url, data) {
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: data ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
      body: data ? JSON.stringify(data) : undefined
    });
  } catch {
    throw new ApiError(0, { error: 'network' });
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, body);
  return body;
}

/** POST a FormData with upload progress (onProgress 0…1). A file the web server refuses as too big → a field error. */
function upload(url, form, onProgress, fileField) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.upload.onprogress = e => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    xhr.onload = () => {
      let body = null;
      try { body = JSON.parse(xhr.responseText); } catch { /* not JSON (e.g. the web server refused a huge file) */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(new ApiError(xhr.status, body || (xhr.status === 413 ? { error: 'validation', fields: { [fileField]: 'too_large' } } : null)));
    };
    xhr.onerror = () => reject(new ApiError(0, { error: 'network' }));
    xhr.send(form);
  });
}

export const api = {
  catalog: () => request('GET', '/api/catalog/'),
  quote: payload => request('POST', '/api/cart/quote/', payload),
  createOrder: payload => request('POST', '/api/orders/', payload),
  pay: (number, phone) => request('POST', `/api/orders/${encodeURIComponent(number)}/pay/`, { phone }),
  paymentStatus: (number, phone) => request('POST', `/api/orders/${encodeURIComponent(number)}/payment/`, { phone }),
  // signed-in owners can open their orders without the phone number
  getOrder: (number, phone = '') => request('GET', `/api/orders/${encodeURIComponent(number)}/${phone ? `?phone=${encodeURIComponent(phone)}` : ''}`),
  cancelOrder: number => request('POST', `/api/orders/${encodeURIComponent(number)}/cancel/`, {}),
  // the orders this device remembers ([{number, phone}]) → their current state
  savedOrders: orders => request('POST', '/api/orders/saved/', { orders }),
  createInquiry: payload => request('POST', '/api/inquiries/', payload),
  // customer account: phone number + one-time SMS code (session in an HttpOnly cookie)
  requestCode: (phone, lang) => request('POST', '/api/auth/code/', { phone, lang }),
  verifyCode: (phone, code) => request('POST', '/api/auth/verify/', { phone, code }),
  logout: (all = false) => request('POST', '/api/auth/logout/', { all }),
  account: () => request('GET', '/api/account/'),
  updateAccount: data => request('PATCH', '/api/account/', data),
  myOrders: () => request('GET', '/api/account/orders/'),
  reviews: (slug, page = 1) => request('GET', `/api/products/${encodeURIComponent(slug)}/reviews/?page=${page}`),
  postReview: (slug, data) => request('POST', `/api/products/${encodeURIComponent(slug)}/reviews/`, data),
  deleteReview: slug => request('DELETE', `/api/products/${encodeURIComponent(slug)}/reviews/`),
  // a review with a video file (FormData); onProgress(0…1) while uploading — phone videos can be large
  postReviewWithVideo: (slug, form, onProgress) => upload(`/api/products/${encodeURIComponent(slug)}/reviews/`, form, onProgress, 'video'),
  // "your own design": the request with up to 3 pictures, its private page (number + secret key), confirm / decline
  createDesign: (form, onProgress) => upload('/api/design/', form, onProgress, 'images'),
  design: (number, k) => request('GET', `/api/design/${encodeURIComponent(number)}/?k=${encodeURIComponent(k || '')}`),
  acceptDesign: (number, body) => request('POST', `/api/design/${encodeURIComponent(number)}/accept/`, body),
  declineDesign: (number, k) => request('POST', `/api/design/${encodeURIComponent(number)}/decline/`, { k }),
  reviewable: () => request('GET', '/api/account/reviewable/'),
  wishlist: () => request('GET', '/api/account/wishlist/'),
  saveWishlist: items => request('PUT', '/api/account/wishlist/', { items }),
  reverseGeocode: (lat, lng, lang) => request('GET', `/api/geo/reverse/?lat=${lat}&lng=${lng}&lang=${lang}`)
};

/** Map an API error code to an i18n key for a given field. */
export function errorKey(field, code) {
  if (code === 'required') return 'err_required';
  if (code === 'too_long') return 'err_too_long';
  if (field.endsWith('phone')) return 'err_phone';
  if (field.endsWith('email')) return 'err_email';
  return 'err_required';
}
