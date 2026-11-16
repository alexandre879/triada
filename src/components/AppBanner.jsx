import { useEffect, useState } from 'react';
import { CONFIG } from '../data.js';
import { useLang } from '../lib/i18n.jsx';
import { useInstall } from '../lib/install.js';
import { navigate, useRoute } from '../lib/router.jsx';
import Icon from './Icon.jsx';

const KEY = 'triada_app_banner';
const QUIET_DAYS = 30;
const HIDE_ON = /^\/(app|checkout|order|product)(\/|$)/; // not next to "add to cart", while paying, or on the app page

function dismissedRecently() {
  try { return Date.now() - Number(localStorage.getItem(KEY) || 0) < QUIET_DAYS * 864e5; } catch { return false; }
}

/**
 * A polite "get the app" offer on phones and tablets: shown a few seconds after arrival, never on desktop,
 * never inside the installed app, and gone for a month once closed. The website keeps working fully either way.
 */
export default function AppBanner() {
  const { t } = useLang();
  const { path } = useRoute();
  const { platform, installed, canPrompt, prompt } = useInstall();
  const [show, setShow] = useState(false);
  const links = CONFIG.app;

  useEffect(() => {
    if (platform === 'desktop' || installed || dismissedRecently()) return undefined;
    const id = setTimeout(() => setShow(true), 3500);
    return () => clearTimeout(id);
  }, [platform, installed]);

  const visible = show && !HIDE_ON.test(path);
  useEffect(() => {
    document.body.classList.toggle('has-app-banner', visible);
    return () => document.body.classList.remove('has-app-banner');
  }, [visible]);
  if (!visible) return null;

  const close = () => {
    try { localStorage.setItem(KEY, String(Date.now())); } catch { /* storage unavailable */ }
    setShow(false);
  };

  const get = async () => {
    if (platform === 'ios' && links.ios) { window.location.href = links.ios; return; }
    if (platform === 'android' && links.android) { window.location.href = links.android; return; }
    if (platform === 'android' && canPrompt && await prompt()) { setShow(false); return; }
    navigate('/app'); // the steps for this phone, plus the APK download when there is one
  };

  return (
    <div className="app-banner" role="region" aria-label={t('app_banner_title')}>
      <img src="/icons/icon-192.png" alt="" width="44" height="44" />
      <div className="app-banner-text">
        <b>{t('app_banner_title')}</b>
        <span>{t('app_banner_sub')}</span>
      </div>
      <button className="btn btn-primary app-banner-get" onClick={get}>{t('app_banner_get')}</button>
      <button className="icon-btn app-banner-close" onClick={close} aria-label={t('close')}><Icon name="close" /></button>
    </div>
  );
}
