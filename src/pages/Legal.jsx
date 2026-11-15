import { CONFIG } from '../data.js';
import { LEGAL_UPDATED, PRIVACY, TERMS } from '../legal.js';
import { useLang } from '../lib/i18n.jsx';
import { usePageMeta } from '../lib/seo.js';

const DOCS = { terms: TERMS, privacy: PRIVACY };

export default function Legal({ doc }) {
  const { t, L } = useLang();
  const content = L(DOCS[doc]);
  usePageMeta(content.title, content.intro);
  return (
    <>
      <section className="page-hero">
        <div className="wrap legal-wrap">
          <nav className="crumbs" aria-label="breadcrumb"><a href="/">{t('nav_home')}</a><span>/</span><span aria-current="page">{content.title}</span></nav>
          <h1 className="page-title">{content.title}</h1>
          <p className="page-sub">{content.intro}</p>
          <p className="muted small">{t('legal_updated')}: {LEGAL_UPDATED}</p>
        </div>
      </section>
      <article className="wrap legal-wrap legal">
        {doc === 'terms' && (CONFIG.legalName || CONFIG.legalId) && (
          <p className="legal-entity">{[CONFIG.legalName, CONFIG.legalId && `ს/კ ${CONFIG.legalId}`].filter(Boolean).join(' · ')}</p>
        )}
        {content.sections.map((s, i) => (
          <section key={s.h}>
            <h2>{i + 1}. {s.h}</h2>
            {s.p.map(p => <p key={p}>{p}</p>)}
          </section>
        ))}
        <nav className="legal-links">
          <a href="/terms">{t('footer_terms')}</a>
          <a href="/privacy">{t('footer_privacy')}</a>
          <a href="/help">{t('help_title')}</a>
        </nav>
      </article>
    </>
  );
}
