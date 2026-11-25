/* "Your own design" requests sent from this device: number + secret key, so the customer can reopen them any time. */
const KEY = 'triada_designs';

export function savedDesigns() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter(d => d && d.number && d.k) : [];
  } catch {
    return [];
  }
}

export function rememberDesign(number, k) {
  const list = [{ number, k }, ...savedDesigns().filter(d => d.number !== number)].slice(0, 20);
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage unavailable */ }
}

export const designLink = (number, k) => `/design/${number}?k=${encodeURIComponent(k)}`;
