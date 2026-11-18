import { lazy, Suspense, useState } from 'react';
import { COLORS, CONFIG } from '../data.js';
import { useLang } from '../lib/i18n.jsx';
import { navigate } from '../lib/router.jsx';
import { money, useStore } from '../lib/store.jsx';
import Icon from './Icon.jsx';
import ProductArt from './ProductArt.jsx';
import { pickImage } from './ProductVisual.jsx';
import { photoProps, photoUrl } from '../lib/media.js';
import { Stars } from './Stars.jsx';

// the full-screen photo viewer loads only when someone taps a photo
const Lightbox = lazy(() => import('./Lightbox.jsx'));

const FONTS = ['classic', 'modern', 'block'];
export const recommendSize = waist => Math.min(150, Math.max(110, Math.ceil((waist + 15) / 5) * 5));

/** All choices a customer makes for one product (colour, size, engraving, quantity). */
const photoView = (p, color) => {
  const img = pickImage(p, color);
  return img ? `img${p.images.indexOf(img)}` : 'main';
};

export function useConfigurator(p, { initialColor, initialText = '', forcePersonal = false } = {}) {
  const [color, setColorRaw] = useState(initialColor && p.colors.includes(initialColor) ? initialColor : p.colors[0]);
  const [size, setSizeRaw] = useState(null);
  const [sizeErr, setSizeErr] = useState(false);
  const [shake, setShake] = useState(false);
  const [personal, setPersonal] = useState(!!p.personalIncluded || forcePersonal || !!initialText);
  const [text, setTextRaw] = useState(initialText.slice(0, CONFIG.maxEngraving));
  const [font, setFont] = useState('classic');
  const [qty, setQty] = useState(1);
  // with photos: start on the photo of the chosen colour; studio / personalisation start on the live preview
  const [view, setViewRaw] = useState(() => (forcePersonal || initialText ? 'main' : photoView(p, color)));
  const [chosenView, setChosenView] = useState(false); // the customer picked a view themselves
  const setView = v => { setChosenView(true); setViewRaw(v); };
  // the live catalogue (with the shop's real photos) arrives after the first render: lead with a photo then
  const hasPhotos = (p.images || []).length > 0;
  const [photosSeen, setPhotosSeen] = useState(hasPhotos);
  if (hasPhotos !== photosSeen) {
    setPhotosSeen(hasPhotos);
    if (!chosenView && !forcePersonal && !initialText) setViewRaw(photoView(p, color));
  }
  const setColor = c => {
    setColorRaw(c);
    setViewRaw(v => (v.startsWith('img') ? photoView(p, c) : v));
  };
  const setText = value => {
    setTextRaw(value);
    setViewRaw(v => (v === 'main' || v === 'detail' ? v : 'main')); // show the engraving preview while typing
  };

  const engraved = personal && p.personal ? text.trim() : '';
  const unit = p.price + (engraved && !p.personalIncluded ? CONFIG.engravingFee : 0);
  const setSize = s => { setSizeRaw(s); setSizeErr(false); };
  const validate = () => {
    if (p.sizes && !size) { setSizeErr(true); setShake(true); return false; }
    return true;
  };
  const item = () => ({ id: p.id, color, size, text: engraved, font, qty });

  return { p, color, setColor, size, setSize, sizeErr, shake, setShake, personal, setPersonal, text, setText, font, setFont, qty, setQty, view, setView, engraved, unit, validate, item };
}

export function ProductGallery({ cfg, photoCaption = true }) {
  const { t, L } = useLang();
  const { p, color, engraved, font, view, setView } = cfg;
  const photos = p.images || [];
  const views = [...photos.map((_, i) => `img${i}`), 'main', 'detail', ...(p.photo ? ['photo'] : [])];
  const current = view.startsWith('img') ? photos[Number(view.slice(3))] : null;
  // real photos (uploaded + the workshop one) open full screen; the drawings don't need zooming
  const zoomable = [...photos.map(ph => ({ src: ph.url, alt: ph.alt || L(p.name) })), ...(p.photo ? [{ src: photoUrl(p.photo), alt: L(p.name) }] : [])];
  const [zoomAt, setZoomAt] = useState(-1);
  const openZoom = () => setZoomAt(current ? photos.indexOf(current) : zoomable.length - 1);
  return (
    <div className="gallery">
      <div className="pdp-stage">
        {current ? (
          <button className="stage-zoom" onClick={openZoom} aria-label={t('lb_open')}>
            <img key={current.url} className="stage-img" src={current.url} alt={current.alt || L(p.name)} width={current.w || undefined} height={current.h || undefined} />
            <span className="zoom-hint" aria-hidden="true"><Icon name="search" /></span>
          </button>
        ) : view === 'photo' ? (
          <figure className="stage-photo">
            <button className="stage-zoom" onClick={openZoom} aria-label={t('lb_open')}>
              <img {...photoProps(p.photo)} alt={L(p.name)} />
              <span className="zoom-hint" aria-hidden="true"><Icon name="search" /></span>
            </button>
            {photoCaption && <figcaption><Icon name="tiktok" /> {t('from_workshop')}</figcaption>}
          </figure>
        ) : (
          <ProductArt key={view + color} className="stage-art" type={p.art} color={color} text={engraved} font={font} view={view} label={L(p.name)} />
        )}
      </div>
      <div className="pdp-thumbs" role="tablist" aria-label={L(p.name)}>
        {views.map(v => {
          const photo = v.startsWith('img') ? photos[Number(v.slice(3))] : null;
          return (
            <button key={v} role="tab" aria-selected={view === v} className={`thumb ${view === v ? 'is-active' : ''} ${v === 'main' && photos.length ? 'is-preview' : ''}`}
              onClick={() => setView(v)} aria-label={photo ? (photo.alt || L(p.name)) : t(`view_${v}`)} title={v === 'main' && photos.length ? t('view_preview') : undefined}>
              {photo ? <img src={photo.thumb} alt="" loading="lazy" />
                : v === 'photo' ? <img {...photoProps(p.photo)} alt="" loading="lazy" />
                : <ProductArt type={p.art} color={color} text={engraved} font={font} view={v} />}
            </button>
          );
        })}
      </div>
      {zoomAt >= 0 && (
        <Suspense fallback={null}>
          <Lightbox images={zoomable} start={zoomAt} onClose={() => setZoomAt(-1)} />
        </Suspense>
      )}
    </div>
  );
}

export function SizeCalculator({ onPick }) {
  const { t } = useLang();
  const [waist, setWaist] = useState('');
  const w = Number(waist);
  const rec = w >= 55 && w <= 140 ? recommendSize(w) : null;
  return (
    <div className="size-calc">
      <label className="field">
        <span>{t('sg_waist')}</span>
        <input type="number" inputMode="numeric" min="55" max="140" placeholder="90" value={waist} onChange={e => setWaist(e.target.value)} />
      </label>
      {rec && (
        <div className="sg-result">
          <span dangerouslySetInnerHTML={{ __html: t('sg_result', rec) }} />
          {onPick && <button className="btn btn-primary" onClick={() => onPick(rec)}>{t('sg_apply')}</button>}
        </div>
      )}
    </div>
  );
}

/**
 * The buying panel. `heading` sets the title tag (h1 on the product page),
 * `details` shows the description/care/delivery accordions, `buyNow` adds a one-click checkout button.
 */
/** The product's unique code (e.g. BLT-1001) — customers can quote it; tap to copy. */
function ProductCode({ code }) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }).catch(() => {});
  };
  return (
    <button type="button" className="pdp-code" onClick={copy} aria-live="polite">
      {copied ? <><Icon name="check" /> {t('product_code_copy')}</> : <>{t('product_code')}: <b>{code}</b></>}
    </button>
  );
}

export function ProductOptions({ cfg, heading: Heading = 'h2', details = true, buyNow = false, hideTitle = false, buyRef }) {
  const { t, L } = useLang();
  const { add, wish, toggleWish } = useStore();
  const { p } = cfg;
  const wished = wish.includes(p.id);

  const addToCart = () => cfg.validate() && add(cfg.item());
  const checkoutNow = () => {
    if (!cfg.validate()) return;
    add(cfg.item());
    navigate('/checkout');
  };

  return (
    <div className="pdp-info">
      {!hideTitle && (
        <>
          {p.badges.length > 0 && (
            <div className="pdp-badges">{p.badges.map(b => <span key={b} className={`badge badge-${b}`}>{t(`badge_${b}`)}</span>)}</div>
          )}
          <Heading className="pdp-title">{L(p.name)}</Heading>
          {p.rating?.count > 0 && (
            <a className="pdp-rating" href="#reviews"><Stars value={p.rating.avg} size={15} /> <b>{p.rating.avg.toFixed(1)}</b> <span>({t('rev_count', p.rating.count)})</span></a>
          )}
        </>
      )}
      <div className="pdp-price">
        <strong>{money(cfg.unit)}</strong>
        {cfg.engraved && !p.personalIncluded && <small>{money(p.price)} + {money(CONFIG.engravingFee)} {t('personalization').toLowerCase()}</small>}
      </div>
      {p.code && <ProductCode code={p.code} />}
      <p className="pdp-short">{L(p.short)}</p>

      <div className="opt">
        <div className="opt-head"><span>{t('color')}:</span><strong>{L(COLORS[cfg.color])}</strong></div>
        <div className="swatches" role="radiogroup" aria-label={t('color')}>
          {p.colors.map(c => (
            <button key={c} role="radio" aria-checked={c === cfg.color} aria-label={L(COLORS[c])} title={L(COLORS[c])}
              className={`swatch ${c === cfg.color ? 'is-active' : ''}`} style={{ '--sw': COLORS[c].hex }} onClick={() => cfg.setColor(c)} />
          ))}
        </div>
      </div>

      {p.sizes && (
        <div className="opt">
          <div className="opt-head"><span>{t('size')}:</span><strong>{cfg.size ? `${cfg.size} ${t('cm')}` : '—'}</strong></div>
          <div className={`sizes ${cfg.shake ? 'shake' : ''}`} onAnimationEnd={() => cfg.setShake(false)} role="radiogroup" aria-label={t('size')}>
            {CONFIG.beltSizes.map(s => (
              <button key={s} role="radio" aria-checked={s === cfg.size} className={`size ${s === cfg.size ? 'is-active' : ''}`} onClick={() => cfg.setSize(s)}>{s}</button>
            ))}
          </div>
          {cfg.sizeErr && <p className="field-error" role="alert">{t('choose_size_err')}</p>}
          <details className="sg-inline">
            <summary><Icon name="ruler" /> {t('size_guide')}</summary>
            <p className="muted small">{t('sg_text')}</p>
            <SizeCalculator onPick={cfg.setSize} />
          </details>
        </div>
      )}

      {p.personal && (
        <div className={`opt personal ${cfg.personal ? 'is-open' : ''}`}>
          {p.personalIncluded ? (
            <span className="personal-included"><Icon name="sparkle" /> {t('personalize_included')}</span>
          ) : (
            <label className="toggle">
              <input type="checkbox" checked={cfg.personal} onChange={e => cfg.setPersonal(e.target.checked)} />
              <span className="toggle-ui" />
              <span>{t('personalize_add')} <em>+{CONFIG.engravingFee} ₾</em></span>
            </label>
          )}
          <div className="personal-body">
            <label className="field">
              <span>{t('personalize_text')}</span>
              <input type="text" maxLength={CONFIG.maxEngraving} value={cfg.text} placeholder={t('personalize_ph')} onChange={e => cfg.setText(e.target.value)} />
              <small>{t('chars_left', CONFIG.maxEngraving - cfg.text.length)}</small>
            </label>
            <div className="fonts">
              {FONTS.map(f => (
                <button key={f} className={`font-chip font-${f} ${f === cfg.font ? 'is-active' : ''}`} onClick={() => cfg.setFont(f)}>{t(`font_${f}`)}</button>
              ))}
            </div>
            <p className="muted small">{t('preview_note')}</p>
          </div>
        </div>
      )}

      <div className="buy-row" ref={buyRef}>
        <div className="stepper big">
          <button onClick={() => cfg.setQty(q => Math.max(1, q - 1))} aria-label="−">−</button>
          <span aria-live="polite">{cfg.qty}</span>
          <button onClick={() => cfg.setQty(q => Math.min(99, q + 1))} aria-label="+">+</button>
        </div>
        <button className="btn btn-primary btn-lg grow" onClick={addToCart}>
          <Icon name="bag" /> {t('add_to_cart')} · {money(cfg.unit * cfg.qty)}
        </button>
        <button className={`icon-btn wish-lg ${wished ? 'is-active' : ''}`} onClick={() => toggleWish(p.id)} aria-label={t('wishlist')} aria-pressed={wished}>
          <Icon name="heart" />
        </button>
      </div>
      {buyNow && <button className="btn btn-outline btn-lg btn-block buy-now" onClick={checkoutNow}>{t('buy_now')}</button>}

      <ul className="trust">
        <li><Icon name="leaf" />{t('trust_genuine')}</li>
        <li><Icon name="hand" />{t('trust_handmade')}</li>
        <li><Icon name="truck" />{t('trust_delivery')}</li>
        <li><Icon name="ret" />{t('trust_returns')}</li>
      </ul>

      {details && (
        <div className="pdp-acc">
          <details className="acc" open>
            <summary>{t('tab_details')}<Icon name="plus" /></summary>
            <div className="acc-body"><ul>{L(p.details).map(d => <li key={d}>{d}</li>)}</ul></div>
          </details>
          <details className="acc">
            <summary>{t('tab_care')}<Icon name="plus" /></summary>
            <div className="acc-body">{L(p.care)}</div>
          </details>
          <details className="acc">
            <summary>{t('tab_shipping')}<Icon name="plus" /></summary>
            <div className="acc-body">
              {t('shipping_text', CONFIG.shipping)}{CONFIG.freeShipFrom > 0 && ` ${t('shipping_free', CONFIG.freeShipFrom)}`}{' '}
              <a className="link-btn" href="/help#delivery">{t('more_info')}</a>
            </div>
          </details>
        </div>
      )}
    </div>
  );
}
