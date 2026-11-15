import { createContext, useContext, useEffect, useState } from 'react';

/* A tiny path router: '/', '/checkout', '/order/TR-…'. In-page anchors (#shop) stay native. */
const RouterContext = createContext('/');
const EVENT = 'triada:navigate';

export function navigate(to, { replace = false } = {}) {
  history[replace ? 'replaceState' : 'pushState'](null, '', to);
  window.dispatchEvent(new Event(EVENT));
  window.scrollTo(0, 0);
}

export function RouterProvider({ children }) {
  const [path, setPath] = useState(() => location.pathname);
  useEffect(() => {
    const sync = () => setPath(location.pathname);
    window.addEventListener('popstate', sync);
    window.addEventListener(EVENT, sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener(EVENT, sync);
    };
  }, []);
  return <RouterContext.Provider value={path}>{children}</RouterContext.Provider>;
}

export const usePath = () => useContext(RouterContext);

export function Link({ to, onClick, ...rest }) {
  const handle = e => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(to);
  };
  return <a href={to} onClick={handle} {...rest} />;
}
