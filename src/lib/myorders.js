/*
 * "My orders" without signing in: every order placed (or looked up) on this device is remembered here,
 * with the phone used for it — that pair is what the server asks for before showing an order.
 * A small snapshot is kept so the list still shows something offline; the live status comes from the server.
 */
const KEY = 'triada_my_orders';
const MAX = 30;

export function savedOrders() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter(o => o && o.number && o.phone) : [];
  } catch {
    return [];
  }
}

function write(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX))); } catch { /* storage unavailable */ }
}

const snapshot = o => ({
  number: o.number, phone: o.phone, createdAt: o.createdAt, status: o.status, total: o.total,
  items: (o.items || []).map(i => ({ productId: i.productId, color: i.color, engraving: i.engraving || '', font: i.font || '', qty: i.qty }))
});

const newestFirst = (a, b) => String(b.createdAt).localeCompare(String(a.createdAt));

/** Remember (or refresh) an order on this device. */
export function rememberOrder(order) {
  if (!order?.number || !order?.phone) return;
  write([snapshot(order), ...savedOrders().filter(o => o.number !== order.number)].sort(newestFirst));
}

/** Replace the snapshots with what the server says now; orders it no longer confirms are dropped. */
export function refreshSaved(fresh) {
  const byNumber = new Map(fresh.map(o => [o.number, o]));
  write(savedOrders().filter(o => byNumber.has(o.number)).map(o => snapshot(byNumber.get(o.number))).sort(newestFirst));
}

export function forgetSaved() {
  try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}

/** One list from several sources (server answers win over snapshots), newest first. */
export function mergeOrders(...lists) {
  const seen = new Map();
  for (const list of lists) for (const o of list || []) if (!seen.has(o.number)) seen.set(o.number, o);
  return [...seen.values()].sort(newestFirst);
}
