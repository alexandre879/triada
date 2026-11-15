import { CONFIG } from '../data.js';
import Icon from '../components/Icon.jsx';
import { useLang } from '../lib/i18n.jsx';
import { useInstall } from '../lib/install.js';
import { usePageMeta } from '../lib/seo.js';

const PERKS = [['bag', 'app_perk1'], ['clock', 'app_perk2'], ['sparkle', 'app_perk3']];

function Steps({ title, steps }) {
  return (
    <div className="app-steps co-card">
      <h2>{title}</h2>
      <ol>{steps.map((s, i) => <li key={i}><span>{i + 1}</span>{s}</li>)}</ol>
    </div>
  );
}

/** /app — install Triada on a phone: one-tap install where the browser allows it, otherwise clear steps. */
export default function AppPage() {
  const { t } = useLang();
  const { platform, installed, canPrompt, prompt } = useInstall();
  usePageMeta(t('app_title'), t('app_sub'));
  const links = CONFIG.app;
  const url = `${location.host}/app`;

  return (
    <section className="wrap app-page">
      <div className="app-hero">
        <div className="app-copy">
          <p className="eyebrow">{t('nav_app')}</p>
          <h1 className="page-title">{t('app_title')}</h1>
          <p className="lead">{t('app_sub')}</p>

          <div className="app-actions">
            {installed ? (
              <p className="app-done"><Icon name="check" /> {t('app_installed')}</p>
            ) : canPrompt ? (
              <button className="btn btn-primary btn-lg" onClick={prompt}><Icon name="plus" /> {t('app_install')}</button>
            ) : platform === 'desktop' ? (
              <p className="app-desktop">{t('app_desktop')} <b>{url}</b></p>
            ) : null}
            {links.android && <a className="btn btn-outline btn-lg" href={links.android} target="_blank" rel="noopener noreferrer">Google Play</a>}
            {links.ios && <a className="btn btn-outline btn-lg" href={links.ios} target="_blank" rel="noopener noreferrer">App Store</a>}
            {links.apk && platform !== 'ios' && <a className="btn btn-outline btn-lg" href={links.apk} download>{t('app_apk')}</a>}
          </div>

          <ul className="app-perks">
            {PERKS.map(([icon, key]) => <li key={key}><Icon name={icon} /> {t(key)}</li>)}
          </ul>
        </div>
        <div className="app-phone" aria-hidden="true">
          <div className="app-screen">
            <img src="/icons/icon-192.png" alt="" width="72" height="72" />
            <b>ტრიადა</b>
            <small>TRIAD · GEORGIA</small>
          </div>
        </div>
      </div>

      {!installed && (
        <div className="app-guides">
          {platform !== 'android' && <Steps title={t('app_ios')} steps={t('app_ios_steps')} />}
          {platform !== 'ios' && <Steps title={t('app_android')} steps={t('app_android_steps')} />}
        </div>
      )}
    </section>
  );
}
