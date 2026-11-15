import { useEffect, useState } from 'react';

/*
 * "Install the app" support.
 * Android / desktop Chrome & Edge fire `beforeinstallprompt`, which we keep so a button can open the install dialog.
 * iPhone has no such dialog: Safari installs via Share → "Add to Home Screen", so we show those steps instead.
 */
let deferred = null;
const listeners = new Set();
const notify = () => listeners.forEach(fn => fn());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; notify(); });
  window.addEventListener('appinstalled', () => { deferred = null; notify(); });
}

export function platform() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

export const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;

export function useInstall() {
  const [, rerender] = useState(0);
  useEffect(() => {
    const fn = () => rerender(n => n + 1);
    listeners.add(fn);
    return () => listeners.delete(fn);
  }, []);
  return {
    platform: platform(),
    installed: isStandalone(),
    canPrompt: !!deferred && platform() !== 'ios', // iOS installs only via Safari's Share menu
    async prompt() {
      if (!deferred) return false;
      const e = deferred;
      deferred = null;
      e.prompt();
      const { outcome } = await e.userChoice;
      notify();
      return outcome === 'accepted';
    }
  };
}

/** Register the service worker (production builds only — in development it would cache stale code). */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
