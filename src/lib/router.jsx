import { createContext, useContext, useEffect, useState } from 'react';

/*
 * Tiny client-side router.
 * Ordinary <a href="/shop"> links are intercepted, so every page link stays an instant SPA navigation.
 * Server-owned paths (/admin, /api, /static, sitemap/robots) and external links load normally.
 */
const RouterContext = createContext({ path: '/', query: {} });
const EVENT = 'triada:navigate';
const SERVER_PATHS = /^\/(admin|api|static)(\/|$)|^\/(sitemap\.xml|robots\.txt)$/;

const snapshot = () => ({
  path: location.pathname.replace(/\/+$/, '') || '/',
  query: Object.fromEntries(new URLSearchParams(location.search))
});

function scrollToHash(hash) {
  if (!hash) return false;
  const el = document.getElementById(decodeURIComponent(hash.slice(1)));
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return !!el;
}

/** Lazily loaded pages render a moment after navigation — keep looking for the #anchor briefly. */
function scrollToHashWhenReady(hash, tries = 25) {
  if (scrollToHash(hash) || tries <= 0) return;
  setTimeout(() => scrollToHashWhenReady(hash, tries - 1), 80);
}

export function navigate(to, { replace = false, scroll = true } = {}) {
  const url = new URL(to, location.href);
  const samePage = url.pathname === location.pathname && url.search === location.search;
  history[replace ? 'replaceState' : 'pushState'](null, '', url.pathname + url.search + url.hash);
  window.dispatchEvent(new Event(EVENT));
  // let the new page render, then honour #anchors or start at the top
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!scrollToHash(url.hash)) {
      if (scroll && !samePage) window.scrollTo(0, 0);
      if (url.hash) scrollToHashWhenReady(url.hash);
    }
    if (!samePage) document.getElementById('main')?.focus({ preventScroll: true });
  }));
}

/** Update query parameters without adding history entries (filters, sort). */
export function setQuery(params) {
  const q = new URLSearchParams(location.search);
  Object.entries(params).forEach(([k, v]) => (v === '' || v == null || v === false ? q.delete(k) : q.set(k, v)));
  const search = q.toString();
  navigate(location.pathname + (search ? `?${search}` : ''), { replace: true, scroll: false });
}

export function RouterProvider({ children }) {
  const [route, setRoute] = useState(snapshot);

  useEffect(() => {
    const sync = () => setRoute(snapshot());
    const onClick = e => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.('a[href]');
      if (!a || a.target || a.hasAttribute('download') || a.getAttribute('rel')?.includes('external')) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || SERVER_PATHS.test(url.pathname)) return;
      e.preventDefault();
      if (url.pathname === location.pathname && url.search === location.search && url.hash) {
        history.pushState(null, '', url.hash);
        scrollToHash(url.hash);
        return;
      }
      navigate(url.pathname + url.search + url.hash);
    };
    window.addEventListener('popstate', sync);
    window.addEventListener(EVENT, sync);
    document.addEventListener('click', onClick);
    // deep link with #anchor on first load
    if (location.hash) setTimeout(() => scrollToHashWhenReady(location.hash), 300);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener(EVENT, sync);
      document.removeEventListener('click', onClick);
    };
  }, []);

  return <RouterContext.Provider value={route}>{children}</RouterContext.Provider>;
}

export const useRoute = () => useContext(RouterContext);
export const usePath = () => useContext(RouterContext).path;

/** Nav link that marks itself active for its section (e.g. /shop and /shop/belts). */
export function NavLink({ to, exact = false, className = '', ...rest }) {
  const { path } = useRoute();
  const active = exact ? path === to : path === to || path.startsWith(`${to}/`);
  return <a href={to} className={`${className} ${active ? 'is-active' : ''}`.trim()} aria-current={active ? 'page' : undefined} {...rest} />;
}
