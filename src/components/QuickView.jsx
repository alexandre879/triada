import { useEffect, useState } from 'react';
import { COLORS, CONFIG } from '../data.js';
import { useLang } from '../lib/i18n.jsx';
import { byId, money, useStore } from '../lib/store.jsx';
import Icon from './Icon.jsx';
import ProductArt from './ProductArt.jsx';

const FONTS = ['classic', 'modern', 'block'];
const VIEWS = ['main', 'detail', 'photo'];
const recommendSize = waist => Math.min(150, Math.max(110, Math.ceil((waist + 15) / 5) * 5));

function QuickViewInner({ p, initialColor, onClose }) {
  const { t, L } = useLang();
  const { add, wish, toggleWish } = useStore();
  const [color, setColor] = useState(initialColor && p.colors.includes(initialColor) ? initialColor : p.colors[0]);
  const [size, setSize] = useState(null);
  const [sizeErr, setSizeErr] = useState(false);
  const [shake, setShake] = useState(false);
  const [waist, setWaist] = useState('');
  const [personal, setPersonal] = useState(!!p.personalIncluded);
  const [text, setText] = useState('');
  const [font, setFont] = useState('classic');
  const [qty, setQty] = useState(1);
  const [view, setView] = useState('main');

  useEffect(() => {
    const onKey = e => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const engraved = personal ? text.trim() : '';
  const unit = p.price + (engraved && !p.personalIncluded ? CONFIG.engravingFee : 0);
  const wished = wish.includes(p.id);
  const w = Number(waist);
  const rec = w >= 55 && w <= 140 ? recommendSize(w) : null;

  const submit = () => {
    if (p.sizes && !size) { setSizeErr(true); setShake(true); return; }
    add({ id: p.id, color, size, text: engraved, font, qty });
  };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={L(p.name)} onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-card qv">
        <button className="icon-btn modal-close" onClick={onClose} aria-label={t('close')}><Icon name="close" /></button>
        <div className="qv-grid">
          <div className="qv-gallery">{/* workshop photo tab only when the product has one */}
            <div className="pdp-stage">
              {view === 'photo' ? (
                <figure className="stage-photo">
                  <img src={`/img/${p.photo}`} alt="" />
                  <figcaption><Icon name="tiktok" /> {t('from_workshop')}</figcaption>
                </figure>
              ) : (
                <ProductArt key={view + color} className="stage-art" type={p.art} color={color} text={engraved} font={font} view={view} label={L(p.name)} />
              )}
            </div>
            <div className="pdp-thumbs">
              {VIEWS.filter(v => v !== 'photo' || p.photo).map(v => (
                <button key={v} className={`thumb ${view === v ? 'is-active' : ''}`} onClick={() => setView(v)} aria-label={t(`view_${v}`)}>
                  {v === 'photo' ? <img src={`/img/${p.photo}`} alt="" /> : <ProductArt type={p.art} color={color} text={engraved} font={font} view={v} />}
                </button>
              ))}
            </div>
          </div>

          <div className="pdp-info">
            <div className="pdp-badges">
              {p.badges.map(b => <span key={b} className={`badge badge-${b}`}>{t(`badge_${b}`)}</span>)}
            </div>
            <h2 className="pdp-title">{L(p.name)}</h2>
            <div className="pdp-price">
              <strong>{money(unit)}</strong>
              {engraved && !p.personalIncluded && <small>{money(p.price)} + {money(CONFIG.engravingFee)} {t('personalization').toLowerCase()}</small>}
            </div>
            <p className="pdp-short">{L(p.short)}</p>

            <div className="opt">
              <div className="opt-head"><span>{t('color')}:</span><strong>{L(COLORS[color])}</strong></div>
              <div className="swatches" role="radiogroup" aria-label={t('color')}>
                {p.colors.map(c => (
                  <button key={c} role="radio" aria-checked={c === color} aria-label={L(COLORS[c])} title={L(COLORS[c])}
                    className={`swatch ${c === color ? 'is-active' : ''}`} style={{ '--sw': COLORS[c].hex }} onClick={() => setColor(c)} />
                ))}
              </div>
            </div>

            {p.sizes && (
              <div className="opt">
                <div className="opt-head"><span>{t('size')}:</span><strong>{size ? `${size} სმ` : '—'}</strong></div>
                <div className={`sizes ${shake ? 'shake' : ''}`} onAnimationEnd={() => setShake(false)}>
                  {CONFIG.beltSizes.map(s => (
                    <button key={s} className={`size ${s === size ? 'is-active' : ''}`} onClick={() => { setSize(s); setSizeErr(false); }}>{s}</button>
                  ))}
                </div>
                {sizeErr && <p className="field-error">{t('choose_size_err')}</p>}
                <details className="sg-inline">
                  <summary><Icon name="ruler" /> {t('size_guide')}</summary>
                  <p className="muted small">{t('sg_text')}</p>
                  <label className="field">
                    <span>{t('sg_waist')}</span>
                    <input type="number" inputMode="numeric" min="55" max="140" placeholder="90" value={waist} onChange={e => setWaist(e.target.value)} />
                  </label>
                  {rec && (
                    <div className="sg-result">
                      <span dangerouslySetInnerHTML={{ __html: t('sg_result', rec) }} />
                      <button className="btn btn-primary" onClick={() => { setSize(rec); setSizeErr(false); }}>{t('sg_apply')}</button>
                    </div>
                  )}
                </details>
              </div>
            )}

            {p.personal && (
              <div className={`opt personal ${personal ? 'is-open' : ''}`}>
                {p.personalIncluded ? (
                  <span className="personal-included"><Icon name="sparkle" /> {t('personalize_included')}</span>
                ) : (
                  <label className="toggle">
                    <input type="checkbox" checked={personal} onChange={e => setPersonal(e.target.checked)} />
                    <span className="toggle-ui" />
                    <span>{t('personalize_add')} <em>+{CONFIG.engravingFee} ₾</em></span>
                  </label>
                )}
                <div className="personal-body">
                  <label className="field">
                    <span>{t('personalize_text')}</span>
                    <input type="text" maxLength={CONFIG.maxEngraving} value={text} placeholder={t('personalize_ph')} onChange={e => setText(e.target.value)} />
                    <small>{t('chars_left', CONFIG.maxEngraving - text.length)}</small>
                  </label>
                  <div className="fonts">
                    {FONTS.map(f => (
                      <button key={f} className={`font-chip font-${f} ${f === font ? 'is-active' : ''}`} onClick={() => setFont(f)}>{t(`font_${f}`)}</button>
                    ))}
                  </div>
                  <p className="muted small">{t('preview_note')}</p>
                </div>
              </div>
            )}

            <div className="buy-row">
              <div className="stepper big">
                <button onClick={() => setQty(q => Math.max(1, q - 1))} aria-label="−">−</button>
                <span>{qty}</span>
                <button onClick={() => setQty(q => Math.min(99, q + 1))} aria-label="+">+</button>
              </div>
              <button className="btn btn-primary btn-lg grow" onClick={submit}>
                <Icon name="bag" /> {t('add_to_cart')} · {money(unit * qty)}
              </button>
              <button className={`icon-btn wish-lg ${wished ? 'is-active' : ''}`} onClick={() => toggleWish(p.id)} aria-label={t('wishlist')} aria-pressed={wished}>
                <Icon name="heart" />
              </button>
            </div>

            <ul className="trust">
              <li><Icon name="leaf" />{t('trust_genuine')}</li>
              <li><Icon name="hand" />{t('trust_handmade')}</li>
              <li><Icon name="truck" />{t('trust_delivery')}</li>
              <li><Icon name="ret" />{t('trust_returns')}</li>
            </ul>

            <div className="pdp-acc">
              <details className="acc">
                <summary>{t('tab_details')}<Icon name="plus" /></summary>
                <div className="acc-body"><ul>{L(p.details).map(d => <li key={d}>{d}</li>)}</ul></div>
              </details>
              <details className="acc">
                <summary>{t('tab_care')}<Icon name="plus" /></summary>
                <div className="acc-body">{L(p.care)}</div>
              </details>
              <details className="acc">
                <summary>{t('tab_shipping')}<Icon name="plus" /></summary>
                <div className="acc-body">{t('shipping_text', CONFIG.freeShipFrom)}</div>
              </details>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function QuickView() {
  const { quickView, setQuickView } = useStore();
  if (!quickView) return null;
  const p = byId(quickView.id);
  if (!p) return null;
  return <QuickViewInner key={p.id} p={p} initialColor={quickView.color} onClose={() => setQuickView(null)} />;
}
