import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { COLORS, CONFIG } from '../data.js';
import Icon from '../components/Icon.jsx';
import ProductArt from '../components/ProductArt.jsx';
import { formatPhone } from '../components/SignInDialog.jsx';
import { useAccount } from '../lib/account.jsx';
import { ApiError, api, errorKey } from '../lib/api.js';
import { byId, useCatalog } from '../lib/catalog.jsx';
import { designLink, rememberDesign, savedDesigns } from '../lib/designs.js';
import { useLang } from '../lib/i18n.jsx';
import { useRoute } from '../lib/router.jsx';
import { usePageMeta } from '../lib/seo.js';

/*
 * "Your own design": the customer picks an item, uploads up to 3 pictures (logo, sketch, photo) and describes it.
 * The workshop prices it in the admin; the customer then confirms on their private page (DesignStatus.jsx).
 */
const MAX_IMAGES = 3;
const MapPicker = lazy(() => import('../components/MapPicker.jsx'));
const IMAGE_TYPES = /\.(jpe?g|png|webp|heic|heif)$/i;

export const DESIGN_STATUS = ['new', 'quoted', 'accepted', 'declined', 'rejected'];

/** The requests this device has sent, with their current status. */
function MyDesigns() {
  const { t, L } = useLang();
  const [items, setItems] = useState([]);
  useEffect(() => {
    let alive = true;
    const saved = savedDesigns().slice(0, 6);
    Promise.allSettled(saved.map(d => api.design(d.number, d.k))).then(results => {
      if (!alive) return;
      setItems(results.map((r, i) => (r.status === 'fulfilled' ? { ...r.value.request, k: saved[i].k } : null)).filter(Boolean));
    });
    return () => { alive = false; };
  }, []);
  if (!items.length) return null;
  return (
    <div className="co-card dz-mine">
      <h2>{t('design_mine')}</h2>
      <ul>
        {items.map(d => (
          <li key={d.number}>
            <a href={designLink(d.number, d.k)}>
              <b>{d.number}</b>
              <span className="muted">{d.productName ? L(d.productName) : t('design_other')}</span>
              <span className={`dz-pill is-${d.status}`}>{t(`design_status_${d.status}`)}</span>
              <Icon name="arrow" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Sent({ number, k, onAnother }) {
  const { t } = useLang();
  return (
    <div className="co-card dz-sent">
      <div className="order-check"><Icon name="check" /></div>
      <h2>{t('design_sent_title')}</h2>
      <p>{t('design_sent_text', number)}</p>
      <div className="btn-row">
        <a className="btn btn-primary btn-lg" href={designLink(number, k)}>{t('design_open')} <Icon name="arrow" /></a>
        <button type="button" className="btn btn-outline btn-lg" onClick={onAnother}>{t('design_another')}</button>
      </div>
    </div>
  );
}

function Pictures({ files, onAdd, onRemove, error }) {
  const { t } = useLang();
  const input = useRef(null);
  const previews = useMemo(() => files.map(f => ({ f, url: URL.createObjectURL(f) })), [files]);
  useEffect(() => () => previews.forEach(p => URL.revokeObjectURL(p.url)), [previews]);
  return (
    <div className="dz-pictures">
      <div className="dz-thumbs">
        {previews.map(({ f, url }, i) => (
          <figure key={url} className="dz-thumb">
            <img src={url} alt="" onError={e => { e.currentTarget.replaceWith(Object.assign(document.createElement('span'), { className: 'dz-file', textContent: f.name })); }} />
            <button type="button" className="icon-btn dz-remove" onClick={() => onRemove(i)} aria-label={`${t('design_remove')} ${f.name}`}><Icon name="close" /></button>
          </figure>
        ))}
        {files.length < MAX_IMAGES && (
          <button type="button" className="dz-add" onClick={() => input.current?.click()}>
            <Icon name="plus" /><span>{t('design_upload')}</span>
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/*,.heic,.heif" multiple hidden
        onChange={e => { onAdd([...e.target.files]); e.target.value = ''; }} />
      <small className={error ? 'err-msg' : 'field-hint'} role={error ? 'alert' : undefined}>{error || t('design_upload_hint', MAX_IMAGES, CONFIG.imageMaxMb)}</small>
    </div>
  );
}

export default function Design() {
  const { t, L, lang } = useLang();
  const { query } = useRoute();
  const { products } = useCatalog();
  const { customer } = useAccount();
  usePageMeta(t('nav_design'), t('design_sub'));
  const [item, setItem] = useState(() => (query.product && byId(query.product) ? query.product : ''));
  const [files, setFiles] = useState([]);
  const [form, setForm] = useState({ description: '', color: '', qty: 1, firstName: '', lastName: '', phone: '', email: '', city: '', address: '' });
  const [pin, setPin] = useState(null);                 // where to deliver, marked on the map (as at checkout)
  const mapFilled = useRef({ address: '', city: '' });
  const [rights, setRights] = useState(false);
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState('');
  const [progress, setProgress] = useState(null);   // 0…100 while uploading
  const [sent, setSent] = useState(null);           // { number, k }
  const product = item && item !== 'other' ? byId(item) : null;

  useEffect(() => { // signed in: fill in what the account knows
    if (!customer) return;
    setForm(f => ({ ...f, firstName: f.firstName || customer.firstName || '', lastName: f.lastName || customer.lastName || '',
      email: f.email || customer.email || '', city: f.city || customer.city || '', address: f.address || customer.address || '',
      phone: f.phone || (customer.phone || '').replace(/^\+995/, '') }));
    if (customer.lat != null && customer.lng != null) setPin(pt => pt || { lat: customer.lat, lng: customer.lng });
  }, [customer]);

  const set = k => e => { setForm(f => ({ ...f, [k]: e.target.value })); setErrors(er => ({ ...er, [k]: undefined })); };
  // street name for the pin → the address fields, unless the customer typed something of their own
  const onMapAddress = ({ address, city }) => {
    setForm(f => {
      const next = { ...f };
      if (address && (!f.address.trim() || f.address === mapFilled.current.address)) { next.address = address; mapFilled.current.address = address; }
      if (city && (!f.city.trim() || f.city === mapFilled.current.city)) { next.city = city; mapFilled.current.city = city; }
      return next;
    });
    setErrors(er => ({ ...er, location: undefined }));
  };
  const addFiles = list => {
    const ok = [];
    let problem = '';
    for (const f of list) {
      if (!IMAGE_TYPES.test(f.name) && !(f.type || '').startsWith('image/')) problem = t('design_err_type');
      else if (f.size > CONFIG.imageMaxMb * 1024 * 1024) problem = t('design_err_too_large', CONFIG.imageMaxMb);
      else ok.push(f);
    }
    const all = [...files, ...ok];
    if (all.length > MAX_IMAGES) problem = t('design_err_too_many');
    setFiles(all.slice(0, MAX_IMAGES));
    setErrors(er => ({ ...er, images: problem || undefined }));
  };

  const localErrors = () => {
    const e = {};
    if (!item) e.item = t('err_required');
    if (form.description.trim().length < 5) e.description = t('err_required');
    if (!form.firstName.trim()) e.firstName = t('err_required');
    const digits = form.phone.replace(/\D/g, '').replace(/^995(?=\d{9}$)/, '');
    if (digits.length !== 9) e.phone = t(form.phone.trim() ? 'err_phone' : 'err_required');
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email)) e.email = t('err_email');
    if (!rights) e.rights = t('err_required');
    return e;
  };

  const submit = async e => {
    e.preventDefault();
    if (progress !== null) return;
    const local = localErrors();
    setErrors(local);
    if (Object.keys(local).length) {
      setAlert(t('err_fix'));
      document.querySelector(`[data-field="${Object.keys(local)[0]}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    setAlert('');
    const data = new FormData();
    data.append('product', item);
    data.append('color', product ? form.color : '');
    data.append('qty', String(form.qty));
    ['description', 'firstName', 'lastName', 'phone', 'email', 'city', 'address'].forEach(k => data.append(k, form[k].trim()));
    if (pin) { data.append('lat', String(pin.lat)); data.append('lng', String(pin.lng)); }
    data.append('lang', lang);
    data.append('rights', 'true');
    files.forEach(f => data.append('images', f, f.name));
    setProgress(0);
    try {
      const res = await api.createDesign(data, p => setProgress(Math.round(p * 100)));
      rememberDesign(res.number, res.token);
      setSent({ number: res.number, k: res.token });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'validation') {
        const fe = {};
        Object.entries(err.fields).forEach(([k, code]) => {
          fe[k === 'product' ? 'item' : k] = k === 'images'
            ? t({ too_many: 'design_err_too_many', too_large: 'design_err_too_large', invalid_type: 'design_err_type' }[code] || 'design_err_type', CONFIG.imageMaxMb)
            : t(errorKey(k, code));
        });
        setErrors(fe);
        setAlert(t('err_fix'));
      } else {
        setAlert(t(err instanceof ApiError && err.status === 429 ? 'err_rate' : err?.code === 'network' ? 'err_network' : 'err_server'));
      }
    } finally {
      setProgress(null);
    }
  };

  const another = () => {
    setSent(null); setFiles([]); setRights(false); setErrors({});
    setForm(f => ({ ...f, description: '', color: '', qty: 1 }));  // name, phone and place stay for the next one
  };

  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <nav className="crumbs" aria-label="breadcrumb"><a href="/">{t('nav_home')}</a><span>/</span><span aria-current="page">{t('nav_design')}</span></nav>
          <p className="eyebrow">{t('design_eyebrow')}</p>
          <h1 className="page-title">{t('design_title')}</h1>
          <p className="page-sub">{t('design_sub')}</p>
          <ol className="dz-steps">{t('design_steps').map((s, i) => <li key={s}><b>{i + 1}</b><span>{s}</span></li>)}</ol>
        </div>
      </section>

      <section className="wrap dz">
        <MyDesigns key={sent?.number || 'none'} />
        {sent ? <Sent number={sent.number} k={sent.k} onAnother={another} /> : (
          <form className="dz-form" onSubmit={submit} noValidate>
            <fieldset className="co-card" data-field="item">
              <legend>{t('design_step_item')}</legend>
              <div className="item-chips" role="radiogroup" aria-label={t('design_step_item')}>
                {products.map(p => (
                  <button key={p.id} type="button" role="radio" aria-checked={item === p.id} className={`item-chip ${item === p.id ? 'is-active' : ''}`}
                    onClick={() => { setItem(p.id); setForm(f => ({ ...f, color: '' })); setErrors(er => ({ ...er, item: undefined })); }}>
                    <ProductArt type={p.art} color={p.colors[0]} />
                    <span>{L(p.name)}</span>
                  </button>
                ))}
                <button type="button" role="radio" aria-checked={item === 'other'} className={`item-chip dz-other ${item === 'other' ? 'is-active' : ''}`}
                  onClick={() => { setItem('other'); setErrors(er => ({ ...er, item: undefined })); }}>
                  <span className="dz-other-ic"><Icon name="sparkle" /></span>
                  <span>{t('design_other')}<small>{t('design_other_hint')}</small></span>
                </button>
              </div>
              {errors.item && <small className="err-msg" role="alert">{errors.item}</small>}
            </fieldset>

            <fieldset className="co-card">
              <legend>{t('design_step_design')}</legend>
              <div data-field="images"><Pictures files={files} onAdd={addFiles} onRemove={i => setFiles(fs => fs.filter((_, n) => n !== i))} error={errors.images} /></div>
              <label className="field" data-field="description">
                <span>{t('design_desc')} *</span>
                <textarea value={form.description} onChange={set('description')} placeholder={t('design_desc_ph')} maxLength={1500} rows={4}
                  aria-invalid={!!errors.description} />
                {errors.description && <small className="err-msg" role="alert">{errors.description}</small>}
              </label>
              <div className="dz-row">
                {product && (
                  <div className="field">
                    <span>{t('design_color')}</span>
                    <div className="swatches">
                      <button type="button" className={`dz-any ${!form.color ? 'is-active' : ''}`} onClick={() => setForm(f => ({ ...f, color: '' }))}>{t('design_color_any')}</button>
                      {product.colors.map(c => (
                        <button key={c} type="button" className={`swatch sm ${form.color === c ? 'is-active' : ''}`} style={{ '--sw': COLORS[c]?.hex }}
                          aria-label={L(COLORS[c])} title={L(COLORS[c])} onClick={() => setForm(f => ({ ...f, color: c }))} />
                      ))}
                    </div>
                  </div>
                )}
                <div className="field">
                  <span>{t('design_qty')}</span>
                  <div className="dz-qty">
                    <button type="button" className="icon-btn" onClick={() => setForm(f => ({ ...f, qty: Math.max(1, f.qty - 1) }))} aria-label="−"><Icon name="minus" /></button>
                    <b aria-live="polite">{form.qty}</b>
                    <button type="button" className="icon-btn" onClick={() => setForm(f => ({ ...f, qty: Math.min(50, f.qty + 1) }))} aria-label="+"><Icon name="plus" /></button>
                  </div>
                </div>
              </div>
            </fieldset>

            <fieldset className="co-card">
              <legend>{t('design_step_contact')}</legend>
              <div className="field-row">
                <label className="field" data-field="firstName">
                  <span>{t('co_first')} *</span>
                  <input value={form.firstName} onChange={set('firstName')} autoComplete="given-name" maxLength={60} aria-invalid={!!errors.firstName} />
                  {errors.firstName && <small className="err-msg" role="alert">{errors.firstName}</small>}
                </label>
                <label className="field">
                  <span>{t('co_last')}</span>
                  <input value={form.lastName} onChange={set('lastName')} autoComplete="family-name" maxLength={60} />
                </label>
              </div>
              <div className="field-row">
                <label className="field" data-field="phone">
                  <span>{t('co_phone')} *</span>
                  <div className="phone-input">
                    <span>+995</span>
                    <input type="tel" inputMode="tel" placeholder="555 12 34 56" value={form.phone} onChange={set('phone')} autoComplete="tel-national" maxLength={20}
                      aria-invalid={!!errors.phone} />
                  </div>
                  {errors.phone ? <small className="err-msg" role="alert">{errors.phone}</small>
                    : customer?.phone && <small className="field-hint">{formatPhone(customer.phone)}</small>}
                </label>
                <label className="field" data-field="email">
                  <span>{t('co_email')}</span>
                  <input type="email" value={form.email} onChange={set('email')} autoComplete="email" maxLength={120} aria-invalid={!!errors.email} />
                  {errors.email && <small className="err-msg" role="alert">{errors.email}</small>}
                </label>
              </div>
              <div className="field-row">
                <label className="field">
                  <span>{t('co_city')}</span>
                  <input value={form.city} onChange={set('city')} autoComplete="address-level2" maxLength={60} />
                </label>
                <label className="field">
                  <span>{t('co_address')}</span>
                  <input value={form.address} onChange={set('address')} autoComplete="street-address" maxLength={200} />
                </label>
              </div>
              <div className="map-field" data-field="location">
                <p className="map-field-head"><b>{t('map_title')}</b> <small>{t('map_sub')}</small></p>
                <Suspense fallback={<div className="map-picker is-loading" />}>
                  <MapPicker value={pin} onChange={pt => { setPin(pt); setErrors(er => ({ ...er, location: undefined })); }}
                    onAddress={onMapAddress} error={errors.location} />
                </Suspense>
              </div>
              <label className={`terms-check dz-rights ${errors.rights ? 'has-error' : ''}`} data-field="rights">
                <input type="checkbox" checked={rights} onChange={e => { setRights(e.target.checked); setErrors(er => ({ ...er, rights: undefined })); }} />
                <span className="terms-box-ui" aria-hidden="true"><Icon name="check" /></span>
                <span>{t('design_rights')} *</span>
              </label>
              {errors.rights && <small className="err-msg" role="alert">{errors.rights}</small>}
            </fieldset>

            <div className="dz-submit">
              <p className="muted"><Icon name="info" /> {t('design_note')}</p>
              {alert && <p className="form-alert" role="alert">{alert}</p>}
              <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={progress !== null}>
                {progress !== null ? t('design_sending', progress) : <>{t('design_send')} <Icon name="arrow" /></>}
              </button>
            </div>
          </form>
        )}
      </section>
    </>
  );
}
