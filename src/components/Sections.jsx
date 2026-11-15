import { useState } from 'react';
import { COLORS, CONFIG, CORP_TIERS, FAQ, TIKTOK } from '../data.js';
import { ApiError, api, errorKey } from '../lib/api.js';
import { useLang } from '../lib/i18n.jsx';
import Icon from './Icon.jsx';
import ProductArt from './ProductArt.jsx';

export function Ticker() {
  const { t } = useLang();
  const items = t('ticker');
  return (
    <div className="ticker" aria-hidden="true">
      <div className="ticker-track">
        {[...items, ...items, ...items].map((x, i) => <span key={i}>{x}</span>)}
      </div>
    </div>
  );
}

export function PromoBand() {
  const { t } = useLang();
  return (
    <section className="promo" id="promo">
      <div className="wrap promo-grid">
        <div className="promo-copy" data-reveal>
          <p className="eyebrow light">{t('promo_eyebrow')}</p>
          <h2><span>{t('promo_title')}</span><b className="promo-price">25 ₾</b></h2>
          <p>{t('promo_text')}</p>
          <a className="btn btn-light btn-lg" href="#shop-belts">{t('promo_cta')} <Icon name="arrow" /></a>
        </div>
        <div className="promo-art" data-reveal>
          <ProductArt className="pa pa-1" type="beltCroc" color="espresso" />
          <ProductArt className="pa pa-2" type="belt" color="forest" />
          <ProductArt className="pa pa-3" type="beltBuffalo" color="cognac" />
        </div>
      </div>
    </section>
  );
}

const TEASER_COLORS = ['cognac', 'black', 'forest', 'burgundy', 'navy'];
const FONTS = ['classic', 'modern', 'block'];

export function PersonalizeTeaser() {
  const { t } = useLang();
  const [text, setText] = useState('GIORGI');
  const [color, setColor] = useState('cognac');
  const [font, setFont] = useState('block');

  return (
    <section className="section" id="personalize">
      <div className="wrap teaser-grid">
        <div className="teaser-stage" data-reveal>
          <ProductArt className="teaser-art" type="belt" color={color} text={text} font={font} />
          <div className="teaser-controls">
            <label className="field">
              <span>{t('pers_try')}</span>
              <input value={text} maxLength={CONFIG.maxEngraving} onChange={e => setText(e.target.value)} placeholder={t('personalize_ph')} />
            </label>
            <div className="teaser-row">
              <div className="swatches">
                {TEASER_COLORS.map(c => (
                  <button key={c} className={`swatch sm ${c === color ? 'is-active' : ''}`} style={{ '--sw': COLORS[c].hex }} onClick={() => setColor(c)} aria-label={COLORS[c].en} />
                ))}
              </div>
              <div className="fonts">
                {FONTS.map(f => (
                  <button key={f} className={`font-chip font-${f} ${f === font ? 'is-active' : ''}`} onClick={() => setFont(f)}>{t(`font_${f}`)}</button>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="teaser-copy" data-reveal>
          <p className="eyebrow">{t('pers_eyebrow')}</p>
          <h2>{t('pers_title')}</h2>
          <p className="lead">{t('pers_text')}</p>
          <ul className="checks">
            {t('pers_points').map(x => <li key={x}><Icon name="check" />{x}</li>)}
          </ul>
          <p className="fee">{t('pers_fee', CONFIG.engravingFee)}</p>
          <a className="btn btn-primary btn-lg" href="#shop">{t('pers_cta')} <Icon name="arrow" /></a>
        </div>
      </div>
    </section>
  );
}

const PILLAR_COLORS = ['var(--t-red)', 'var(--t-blue)', 'var(--t-green)'];

export function Pillars() {
  const { t } = useLang();
  return (
    <section className="section pillars-sec">
      <div className="wrap">
        <div className="section-head" data-reveal><div><p className="eyebrow">03 — {t('philosophy')}</p><h2>{t('pillars_title')}</h2></div></div>
        <div className="pillars">
          {t('pillars').map((p, i) => (
            <article key={p.t} className="pillar" style={{ '--c': PILLAR_COLORS[i] }} data-reveal>
              <span className="pillar-num">0{i + 1}</span>
              <h3>{p.t}</h3>
              <p>{p.d}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Corporate() {
  const { t } = useLang();
  return (
    <>
      <section className="corp-hero" id="corporate">
        <div className="wrap corp-hero-grid">
          <div data-reveal>
            <p className="eyebrow light">{t('corp_eyebrow')}</p>
            <h2 className="corp-title">{t('corp_title')}</h2>
            <p className="lead">{t('corp_sub')}</p>
            <a className="btn btn-light btn-lg" href="#corporate-form">{t('corp_cta')} <Icon name="arrow" /></a>
          </div>
          <div className="corp-art" data-reveal>
            <ProductArt className="ca-1" type="wallet" color="black" text="LOGO" font="block" />
            <ProductArt className="ca-2" type="cardholder" color="navy" text="LOGO" font="block" />
            <ProductArt className="ca-3" type="nardiCustom" color="wenge" text="YOUR BRAND" font="block" />
          </div>
        </div>
      </section>
      <section className="section corp-detail">
        <div className="wrap corp-cols">
          <div data-reveal>
            <h3 className="sub-h">{t('corp_steps_title')}</h3>
            <div className="steps">
              {t('corp_steps').map(s => (
                <div key={s.t} className="step"><h3>{s.t}</h3><p>{s.d}</p></div>
              ))}
            </div>
          </div>
          <div data-reveal>
            <h3 className="sub-h">{t('corp_tiers_title')}</h3>
            <div className="tiers">
              {CORP_TIERS.map(x => (
                <div key={x.qty} className="tier"><b>−{x.disc}</b><span>{x.qty} {t('tier_pcs')}</span></div>
              ))}
            </div>
            <p className="notice"><Icon name="building" />{t('corp_wholesale')}</p>
          </div>
        </div>
      </section>
      <CorporateForm />
    </>
  );
}

const EMPTY_INQUIRY = { company: '', contactPerson: '', phone: '', email: '', interest: '', quantity: '', message: '' };

function CorporateForm() {
  const { t } = useLang();
  const [form, setForm] = useState(EMPTY_INQUIRY);
  const [errors, setErrors] = useState({});
  const [state, setState] = useState('idle'); // idle | sending | sent
  const [alert, setAlert] = useState('');
  const set = key => e => { setForm(f => ({ ...f, [key]: e.target.value })); setErrors(er => ({ ...er, [key]: undefined })); };

  const submit = async e => {
    e.preventDefault();
    setAlert('');
    setState('sending');
    try {
      await api.createInquiry(form);
      setState('sent');
      setForm(EMPTY_INQUIRY);
    } catch (err) {
      setState('idle');
      if (err instanceof ApiError && err.code === 'validation') {
        setErrors(Object.fromEntries(Object.entries(err.fields).map(([k, code]) => [k, errorKey(k, code)])));
        setAlert(t('err_fix'));
      } else setAlert(t(err instanceof ApiError && err.code === 'network' ? 'err_network' : err?.code === 'rate_limited' ? 'err_rate' : 'err_server'));
    }
  };

  const field = (key, label, input) => (
    <label className={`field ${errors[key] ? 'has-error' : ''}`}>
      <span>{label}</span>
      {input}
      {errors[key] && <small className="err-msg" style={{ display: 'block' }}>{t(errors[key])}</small>}
    </label>
  );

  return (
    <section className="section corp-form-sec" id="corporate-form">
      <div className="wrap corp-form-wrap">
        <div data-reveal>
          <p className="eyebrow">{t('corp_eyebrow')}</p>
          <h2 className="sub-h big">{t('corp_form_title')}</h2>
          <p className="lead">{t('corp_sub')}</p>
          <ul className="contact-list">
            <li><Icon name="building" />{t('corp_steps')[0].d}</li>
            <li><Icon name="gift" />{t('corp_steps')[1].d}</li>
            <li><Icon name="truck" />{t('corp_steps')[2].d}</li>
          </ul>
        </div>
        <div className="co-card" data-reveal>
          {state === 'sent' ? (
            <div className="sent-box">
              <div className="order-check"><Icon name="check" /></div>
              <h3>{t('corp_sent')}</h3>
              <button className="btn btn-outline" onClick={() => setState('idle')}>{t('corp_send')}</button>
            </div>
          ) : (
            <form className="inquiry-form" onSubmit={submit} noValidate>
              <div className="field-row">
                {field('company', `${t('corp_company')} *`, <input value={form.company} onChange={set('company')} maxLength={100} autoComplete="organization" />)}
                {field('contactPerson', `${t('corp_person')} *`, <input value={form.contactPerson} onChange={set('contactPerson')} maxLength={80} autoComplete="name" />)}
              </div>
              <div className="field-row">
                {field('phone', `${t('co_phone')} *`, (
                  <div className="phone-input"><span>+995</span>
                    <input type="tel" inputMode="tel" value={form.phone} onChange={set('phone')} placeholder="555 12 34 56" autoComplete="tel-national" />
                  </div>
                ))}
                {field('email', t('co_email'), <input type="email" value={form.email} onChange={set('email')} maxLength={120} autoComplete="email" />)}
              </div>
              <div className="field-row">
                {field('interest', t('corp_interest'), (
                  <select value={form.interest} onChange={set('interest')}>
                    <option value="">—</option>
                    {t('corp_types').map(x => <option key={x} value={x}>{x}</option>)}
                  </select>
                ))}
                {field('quantity', t('corp_qty'), <input value={form.quantity} onChange={set('quantity')} maxLength={40} placeholder="50" />)}
              </div>
              {field('message', t('corp_msg'), <textarea value={form.message} onChange={set('message')} maxLength={1000} />)}
              {alert && <p className="form-alert" role="alert">{alert}</p>}
              <button className="btn btn-primary btn-lg btn-block" disabled={state === 'sending'}>
                {state === 'sending' ? t('co_sending') : t('corp_send')}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

export function TikTokSection() {
  const { t, L } = useLang();
  return (
    <section className="section tt-sec" id="tiktok">
      <div className="wrap">
        <div className="tt-head" data-reveal>
          <div className="tt-id">
            <span className="tt-avatar"><img src="/img/logo-original.jpg" alt="" /></span>
            <div>
              <h2>{t('tt_title')}</h2>
              <p>{t('tt_sub')}</p>
              <div className="tt-stats">
                <span><b>{CONFIG.stats.followers}</b> {t('stat_followers')}</span>
                <span><b>{CONFIG.stats.likes}</b> {t('stat_likes')}</span>
              </div>
            </div>
          </div>
          <a className="btn btn-tt btn-lg" href={CONFIG.tiktok} target="_blank" rel="noopener noreferrer"><Icon name="tiktok" /> {t('tt_follow')}</a>
        </div>
        <div className="tt-row">
          {TIKTOK.map(v => (
            <a key={v.id} className="tt-card" href={`${CONFIG.tiktok}/video/${v.id}`} target="_blank" rel="noopener noreferrer">
              <img src={`/img/${v.img}`} alt="" loading="lazy" />
              <span className="tt-plays"><Icon name="play" /> {v.plays}</span>
              <span className="tt-play"><Icon name="play" /></span>
              <span className="tt-cap">{L(v)}</span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Story() {
  const { t } = useLang();
  return (
    <section className="section" id="story">
      <div className="wrap story-grid">
        <div className="story-photos" data-reveal>
          <figure><img src="/img/tt-machines.jpg" alt="" loading="lazy" /></figure>
          <figure><img src="/img/tt-croc-hide.jpg" alt="" loading="lazy" /></figure>
        </div>
        <div className="story-copy" data-reveal>
          <p className="eyebrow">{t('story_eyebrow')}</p>
          <h2>{t('story_title')}</h2>
          <p className="lead">{t('story_text')}</p>
          <blockquote className="motto">{t('motto')}</blockquote>
          <a className="btn btn-outline btn-lg" href={CONFIG.tiktok} target="_blank" rel="noopener noreferrer"><Icon name="tiktok" /> {CONFIG.tiktokHandle}</a>
        </div>
      </div>
    </section>
  );
}

export function Faq() {
  const { t, L } = useLang();
  return (
    <section className="section faq-sec" id="faq">
      <div className="wrap">
        <div className="section-head center-head" data-reveal><div><p className="eyebrow">{t('help')}</p><h2>{t('faq_title')}</h2></div></div>
        <div className="faq-list" data-reveal>
          {FAQ.map((f, i) => (
            <details key={i} className="acc" open={i === 0}>
              <summary>{L(f.q)}<Icon name="plus" /></summary>
              <div className="acc-body">{L(f.a)}</div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
