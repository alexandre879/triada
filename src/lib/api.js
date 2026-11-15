/* Thin client for the Django REST API (proxied to :8000 in development). */

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || `HTTP ${status}`);
    this.status = status;
    this.code = body?.error || 'error';
    this.fields = body?.fields || {};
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

export const api = {
  catalog: () => request('GET', '/api/catalog/'),
  quote: payload => request('POST', '/api/cart/quote/', payload),
  createOrder: payload => request('POST', '/api/orders/', payload),
  pay: (number, phone) => request('POST', `/api/orders/${encodeURIComponent(number)}/pay/`, { phone }),
  paymentStatus: (number, phone) => request('POST', `/api/orders/${encodeURIComponent(number)}/payment/`, { phone }),
  getOrder: (number, phone) => request('GET', `/api/orders/${encodeURIComponent(number)}/?phone=${encodeURIComponent(phone)}`),
  createInquiry: payload => request('POST', '/api/inquiries/', payload)
};

/** Map an API error code to an i18n key for a given field. */
export function errorKey(field, code) {
  if (code === 'required') return 'err_required';
  if (code === 'too_long') return 'err_too_long';
  if (field.endsWith('phone')) return 'err_phone';
  if (field.endsWith('email')) return 'err_email';
  return 'err_required';
}
