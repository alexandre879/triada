import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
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

export function LangProvider({ children }) {
  const [lang, setLang] = useState(readLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    try { localStorage.setItem('triada_lang', lang); } catch { /* storage unavailable */ }
  }, [lang]);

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

  const value = useMemo(() => ({ lang, setLang, t, L, locale: localeOf(lang) }), [lang, t, L]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);
