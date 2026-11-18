import { LANGS, useLang } from '../lib/i18n.jsx';

/** ქა · EN · RU — a gold highlight slides to the chosen language (the page then cross-fades into it). */
export default function LangSwitch({ className = '' }) {
  const { targetLang, setLang } = useLang();
  const index = Math.max(0, LANGS.findIndex(l => l.id === targetLang));
  return (
    <div className={`lang-seg ${className}`} role="group" aria-label="Language · ენა · Язык" style={{ '--i': index }}>
      <span className="lang-thumb" aria-hidden="true" />
      {LANGS.map(l => (
        <button key={l.id} type="button" lang={l.id} className={l.id === targetLang ? 'is-active' : ''} aria-pressed={l.id === targetLang}
          aria-label={l.name} title={l.name} onClick={() => setLang(l.id)}>
          {l.short}
        </button>
      ))}
    </div>
  );
}
