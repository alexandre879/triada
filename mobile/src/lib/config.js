/**
 * Where the shop lives. Set EXPO_PUBLIC_API_URL (e.g. in mobile/.env) to the live site, e.g. https://triadasell.shop.
 * In development point it at your computer, e.g. http://192.168.1.20:5173 (phone and computer on the same Wi-Fi).
 */
export const SITE = (process.env.EXPO_PUBLIC_API_URL || 'https://triadasell.shop').replace(/\/$/, '');
export const absolute = path => (/^https?:/.test(path) ? path : `${SITE}${path}`);
