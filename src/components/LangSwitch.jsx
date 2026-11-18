import { LANGS, useLang } from '../lib/i18n.jsx';

/** ქა · EN · RU — the site's three languages; the current one is highlighted. */
export default function LangSwitch({ className = '' }) {
  const { lang, setLang } = useLang();
  return (
    <div className={`lang-seg ${className}`} role="group" aria-label="Language · ენა · Язык">
      {LANGS.map(l => (
        <button key={l.id} type="button" lang={l.id} className={l.id === lang ? 'is-active' : ''} aria-pressed={l.id === lang}
          aria-label={l.name} title={l.name} onClick={() => setLang(l.id)}>
          {l.short}
        </button>
      ))}
    </div>
  );
}
