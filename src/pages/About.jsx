import { CONFIG } from '../data.js';
import Icon from '../components/Icon.jsx';
import { Pillars, TikTokSection } from '../components/Sections.jsx';
import { useLang } from '../lib/i18n.jsx';
import { usePageMeta } from '../lib/seo.js';
import { photoProps } from '../lib/media.js';

export default function About() {
  const { t } = useLang();
  usePageMeta(t('nav_about'), t('about_lead'));
  return (
    <>
      <section className="page-hero about-hero">
        <div className="wrap">
          <p className="eyebrow">{t('about_eyebrow')}</p>
          <h1 className="page-title">{t('about_title')}</h1>
          <p className="lead">{t('about_lead')}</p>
          <blockquote className="motto">{t('motto')}</blockquote>
        </div>
      </section>

      <section className="section">
        <div className="wrap about-blocks">
          {t('about_blocks').map(b => (
            <article key={b.t} className="about-block" data-reveal>
              <figure><img {...photoProps(b.img)} alt={b.t} loading="lazy" /></figure>
              <div><h2>{b.t}</h2><p>{b.d}</p></div>
            </article>
          ))}
        </div>
      </section>

      <section className="section timeline-sec">
        <div className="wrap">
          <div className="section-head" data-reveal><h2>{t('timeline_title')}</h2></div>
          <ol className="timeline">
            {t('timeline').map(x => (
              <li key={x.y} className="tl-item" data-reveal><b>{x.y}</b><p>{x.t}</p></li>
            ))}
          </ol>
        </div>
      </section>

      <Pillars />
      <TikTokSection />

      <section className="section">
        <div className="wrap cta-band" data-reveal>
          <h2>{t('hero_title').replace(/<[^>]+>/g, ' ')}</h2>
          <div className="btn-row">
            <a className="btn btn-primary btn-lg" href="/shop">{t('hero_cta')} <Icon name="arrow" /></a>
            <a className="btn btn-outline btn-lg" href={CONFIG.tiktok} target="_blank" rel="noopener noreferrer"><Icon name="tiktok" /> {CONFIG.tiktokHandle}</a>
            <a className="btn btn-outline btn-lg" href={CONFIG.facebook} target="_blank" rel="noopener noreferrer"><Icon name="facebook" /> Facebook</a>
            <a className="btn btn-outline btn-lg" href={CONFIG.instagram} target="_blank" rel="noopener noreferrer"><Icon name="instagram" /> Instagram</a>
          </div>
        </div>
      </section>
    </>
  );
}
