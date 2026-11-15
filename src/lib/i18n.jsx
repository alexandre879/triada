import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { I18N } from '../data.js';

const LangContext = createContext(null);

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

  // t('key', ...args) — strings or functions from data.js, falling back to Georgian
  const t = useCallback((key, ...args) => {
    let v = I18N[lang][key];
    if (v === undefined) v = I18N.ka[key];
    if (v === undefined) return key;
    return typeof v === 'function' ? v(...args) : v;
  }, [lang]);

  // L({ ka, en }) — pick the localized field of a data object
  const L = useCallback(o => (o && typeof o === 'object' ? (o[lang] ?? o.ka) : (o ?? '')), [lang]);

  const value = useMemo(() => ({ lang, setLang, t, L }), [lang, t, L]);
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);
