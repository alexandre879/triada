import { useEffect } from 'react';
import { useLang } from './i18n.jsx';

const SITE = 'ტრიადა • Triad';
const DEFAULT_DESC = 'ხელნაკეთი ქართული ტყავის ქამრები, საფულეები, ჩანთები და ნარდი. სახელის ქარგვა, კორპორატიული საჩუქრები. Handmade Georgian leather goods.';

function setMeta(name, content, attr = 'name') {
  let el = document.head.querySelector(`meta[${attr}="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

// the home page's tab title, in the language selected on the site
const TAGLINE = { ka: 'ქართული ტყავის ნაწარმი', en: 'Georgian leather goods', ru: 'Грузинские изделия из кожи' };

/** Per-page <title>, description and Open Graph tags. */
export function usePageMeta(title, description = DEFAULT_DESC, image) {
  const { lang } = useLang();
  useEffect(() => {
    const tagline = TAGLINE[lang] || TAGLINE.ka;
    const full = title ? `${title} — ${SITE}` : `${SITE} — ${tagline}`;
    document.title = full;
    setMeta('description', description);
    setMeta('og:title', full, 'property');
    setMeta('og:description', description, 'property');
    if (image) setMeta('og:image', image, 'property');
  }, [title, description, image, lang]);
}

/** Structured data (e.g. schema.org Product) for search engines. */
export function useJsonLd(data) {
  const json = data ? JSON.stringify(data) : '';
  useEffect(() => {
    if (!json) return undefined;
    const el = document.createElement('script');
    el.type = 'application/ld+json';
    el.textContent = json;
    document.head.appendChild(el);
    return () => el.remove();
  }, [json]);
}
