import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { I18N } from '../data.js';

const LangContext = createContext(null);

/** The site's languages, in the order the switcher shows them. */
export const LANGS = [
  { id: 'ka', short: 'ქა', name: 'ქართული' },
  { id: 'en', short: 'EN', name: 'English' },
  { id: 'ru', short: 'RU', name: 'Русский' }
];
// a text missing in a language falls back to these (Russian → English → Georgian)
const FALLBACK = { ka: ['ka'], en: ['en', 'ka'], ru: ['ru', 'en', 'ka'] };
const LOCALE = { ka: 'ka-GE', en: 'en-GB', ru: 'ru-RU' };

/** Intl locale for dates and numbers in the current language. */
export const localeOf = lang => LOCALE[lang] || LOCALE.ka;

function readLang() {
  try {
    const v = localStorage.getItem('triada_lang');
    return v && I18N[v] ? v : 'ka';
  } catch {
    return 'ka';
  }
}

const OUT_MS = 170;   // the old language fades out…
const IN_MS = 520;    // …then the new one fades in (styles.css: .lang-out / .lang-in)

export function LangProvider({ children }) {
  const [lang, setLangNow] = useState(readLang);
  const [targetLang, setTargetLang] = useState(lang); // the switcher moves at once; the page follows after the fade-out
  const timers = useRef([]);

  useEffect(() => {
    document.documentElement.lang = lang;
    try { localStorage.setItem('triada_lang', lang); } catch { /* storage unavailable */ }
  }, [lang]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  /** Change language with a short cross-fade (instant when the visitor prefers reduced motion). */
  const setLang = useCallback(next => {
    if (!I18N[next]) return;
    const root = document.documentElement;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setTargetLang(next);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.classList.remove('lang-out', 'lang-in');
      setLangNow(next);
      return;
    }
    root.classList.remove('lang-in');
    root.classList.add('lang-out');
    timers.current.push(setTimeout(() => {
      setLangNow(next);
      root.classList.remove('lang-out');
      void root.offsetWidth; // restart the fade-in animation
      root.classList.add('lang-in');
      timers.current.push(setTimeout(() => root.classList.remove('lang-in'), IN_MS));
    }, OUT_MS));
  }, []);

  // t('key', ...args) — strings or functions from data.js (Russian: i18n-ru.js)
  const t = useCallback((key, ...args) => {
    let v;
    for (const l of FALLBACK[lang]) {
      v = I18N[l]?.[key];
      if (v !== undefined) break;
    }
    if (v === undefined) return key;
    return typeof v === 'function' ? v(...args) : v;
  }, [lang]);

  // L({ ka, en, ru }) — pick the localized field of a data object (empty Russian → English)
  const L = useCallback(o => {
    if (!o || typeof o !== 'object') return o ?? '';
    for (const l of FALLBACK[lang]) {
      const v = o[l];
      if (v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)) return v;
    }
    return o.ka ?? '';
  }, [lang]);

  const value = useMemo(() => ({ lang, targetLang, setLang, t, L, locale: localeOf(lang) }), [lang, targetLang, setLang, t, L]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);
