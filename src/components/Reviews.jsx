import { useEffect, useRef, useState } from 'react';
import { COLORS, CONFIG } from '../data.js';
import { useAccount } from '../lib/account.jsx';
import { ApiError, api } from '../lib/api.js';
import { useLang } from '../lib/i18n.jsx';
import Icon from './Icon.jsx';
import { STAR, Stars } from './Stars.jsx';

function StarInput({ value, onChange }) {
  const { t } = useLang();
  const [hover, setHover] = useState(0);
  return (
    <div className="star-input" role="radiogroup" aria-label={t('rev_your_rating')} onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map(n => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={t('rev_stars', n)}
          className={(hover || value) >= n ? 'on' : ''} onMouseEnter={() => setHover(n)} onClick={() => onChange(n)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} /></svg>
        </button>
      ))}
    </div>
  );
}

const VIDEO_TYPES = /\.(mp4|mov|m4v|webm)$/i;

/** Pick a video of the product: checked here first (type, size), previewed before it's sent. */
function VideoPicker({ file, onFile, existing, onRemoveExisting, error }) {
  const { t } = useLang();
  const inputRef = useRef(null);
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (!file) { setPreview(''); return undefined; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const max = CONFIG.videoMaxMb || 28;
  return (
    <div className="rev-video-pick">
      {file ? (
        <div className="rev-video-preview">
          {preview && <video src={preview} controls playsInline preload="metadata" />}
          <button type="button" className="link-btn" onClick={() => { onFile(null); if (inputRef.current) inputRef.current.value = ''; }}>{t('rev_video_remove')}</button>
        </div>
      ) : existing ? (
        <div className="rev-video-preview">
          {existing.url ? <video src={existing.url} controls playsInline preload="metadata" /> : null}
          {existing.status === 'pending' && <p className="rev-pending"><Icon name="clock" /> {t('rev_video_pending')}</p>}
          <button type="button" className="link-btn" onClick={onRemoveExisting}>{t('rev_video_remove')}</button>
        </div>
      ) : (
        <label className="btn btn-outline rev-video-btn">
          <input ref={inputRef} type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm" className="sr-only"
            onChange={e => onFile(e.target.files?.[0] || null)} />
          <Icon name="play" /> {t('rev_video_add')}
        </label>
      )}
      <small className="field-hint">{t('rev_video_hint', max)}</small>
      {error && <p className="field-error" role="alert">{error}</p>}
    </div>
  );
}

function ReviewForm({ productId, mine, onSaved }) {
  const { t, lang } = useLang();
  const [rating, setRating] = useState(mine?.rating || 0);
  const [text, setText] = useState(mine?.text || '');
  const [state, setState] = useState('');
  const [video, setVideo] = useState(null);           // a new file to upload
  const [dropVideo, setDropVideo] = useState(false);  // remove the video already on the review
  const [videoError, setVideoError] = useState('');
  const [progress, setProgress] = useState(0);
  const max = CONFIG.videoMaxMb || 28;
  const existing = mine?.videoStatus && !dropVideo ? { url: mine.video, status: mine.videoStatus } : null;

  const pickVideo = f => {
    setVideoError('');
    setState('');
    if (f && !VIDEO_TYPES.test(f.name)) { setVideoError(t('rev_video_invalid')); return; }
    if (f && f.size > max * 1024 * 1024) { setVideoError(t('rev_video_too_large', max)); return; }
    setVideo(f);
  };

  const save = async e => {
    e.preventDefault();
    if (!rating) { setState('need_rating'); return; }
    setState('saving');
    setProgress(0);
    try {
      if (video || dropVideo) {
        const form = new FormData();
        form.append('rating', rating);
        form.append('text', text.trim());
        form.append('lang', lang);
        if (video) form.append('video', video);
        else form.append('removeVideo', 'true');
        onSaved(await api.postReviewWithVideo(productId, form, setProgress));
        setVideo(null);
        setDropVideo(false);
      } else {
        onSaved(await api.postReview(productId, { rating, text: text.trim(), lang }));
      }
      setState('saved');
    } catch (err) {
      const code = err instanceof ApiError ? err.fields?.video : '';
      if (code) {
        setVideoError(code === 'too_large' ? t('rev_video_too_large', max) : t('rev_video_invalid'));
        setState('');
      } else setState(err instanceof ApiError && err.code === 'rate_limited' ? 'rate' : 'error');
    }
  };
  const remove = async () => {
    try { onSaved({ ...(await api.deleteReview(productId)), review: null }); } catch { setState('error'); }
  };
  return (
    <form className="rev-form co-card" onSubmit={save}>
      <h3>{mine ? t('rev_edit') : t('rev_write')}</h3>
      <StarInput value={rating} onChange={n => { setRating(n); setState(''); }} />
      <label className="field">
        <span>{t('rev_text')}</span>
        <textarea value={text} onChange={e => { setText(e.target.value); setState(''); }} maxLength={1000} placeholder={t('rev_text_ph')} />
      </label>
      <VideoPicker file={video} onFile={pickVideo} existing={existing} onRemoveExisting={() => setDropVideo(true)} error={videoError} />
      {state === 'need_rating' && <p className="field-error">{t('rev_need_rating')}</p>}
      {state === 'error' && <p className="form-alert" role="alert">{t('err_server')}</p>}
      {state === 'rate' && <p className="form-alert" role="alert">{t('err_rate')}</p>}
      <div className="btn-row">
        <button className="btn btn-primary" disabled={state === 'saving'}>
          {state === 'saving' && video ? `${t('rev_uploading')} ${Math.round(progress * 100)}%` : mine ? t('rev_update') : t('rev_publish')}
        </button>
        {state === 'saved' && <span className="acc-saved"><Icon name="check" /> {t('rev_thanks')}</span>}
        {mine && <button type="button" className="link-btn" onClick={remove}>{t('rev_delete')}</button>}
      </div>
    </form>
  );
}

/** Product page: rating summary, reviews from verified buyers, and the form for customers who received it. */
export default function Reviews({ p }) {
  const { t, L, lang } = useLang();
  const { customer, signIn } = useAccount();
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);

  useEffect(() => {
    let alive = true;
    api.reviews(p.id).then(d => { if (alive) { setData(d); setPage(1); } }).catch(() => alive && setData({ summary: { count: 0 }, reviews: [] }));
    return () => { alive = false; };
  }, [p.id, customer?.phone]);

  if (!data) return null;
  const { summary } = data;
  const more = async () => {
    const next = await api.reviews(p.id, page + 1).catch(() => null);
    if (next) { setData(d => ({ ...d, reviews: [...d.reviews, ...next.reviews], more: next.more })); setPage(page + 1); }
  };
  const onSaved = res => setData(d => {
    const reviews = d.reviews.filter(r => r.id !== d.mine?.review?.id);
    return { ...d, summary: res.summary, mine: { eligible: true, review: res.review }, reviews: res.review ? [res.review, ...reviews] : reviews };
  });
  const date = iso => new Intl.DateTimeFormat(lang === 'ka' ? 'ka-GE' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));

  return (
    <section className="section reviews" id="reviews">
      <div className="wrap rev-grid">
        <div className="rev-side">
          <h2>{t('rev_title')}</h2>
          {summary.count ? (
            <div className="rev-summary">
              <strong>{summary.avg.toFixed(1)}</strong>
              <div><Stars value={summary.avg} size={20} /><p className="muted small">{t('rev_count', summary.count)}</p></div>
            </div>
          ) : <p className="muted">{t('rev_none')}</p>}
          {summary.count > 0 && (
            <ul className="rev-bars">
              {['5', '4', '3', '2', '1'].map(s => (
                <li key={s}><span>{s}★</span><i><b style={{ width: `${(summary.stars[s] / summary.count) * 100}%` }} /></i><small>{summary.stars[s]}</small></li>
              ))}
            </ul>
          )}
          {!customer ? (
            <div className="rev-cta"><p className="muted small">{t('rev_signin_text')}</p><button className="btn btn-outline" onClick={() => signIn()}><Icon name="phone" /> {t('sign_in')}</button></div>
          ) : data.mine?.eligible ? (
            <ReviewForm key={data.mine.review?.id || 'new'} productId={p.id} mine={data.mine.review} onSaved={onSaved} />
          ) : (
            <p className="muted small rev-note"><Icon name="shield" className="inline-ic" /> {t('rev_only_buyers')}</p>
          )}
        </div>

        <div className="rev-list">
          {data.reviews.map(r => (
            <article key={r.id} className="rev">
              <header>
                <Stars value={r.rating} size={15} />
                <b>{r.author || t('rev_buyer')}</b>
                <span className="rev-verified"><Icon name="check" /> {t('rev_verified')}</span>
              </header>
              {r.text && <p>{r.text}</p>}
              {r.video && (
                <figure className="rev-video">
                  <video src={r.video} controls playsInline preload="metadata" aria-label={t('rev_video_label')} />
                </figure>
              )}
              <footer className="muted small">{date(r.createdAt)}{r.color && COLORS[r.color] ? ` · ${t('rev_bought', L(COLORS[r.color]))}` : ''}</footer>
              {r.reply && <div className="rev-reply"><b>{t('rev_reply')}</b><p>{r.reply}</p></div>}
            </article>
          ))}
          {data.more && <button className="btn btn-outline" onClick={more}>{t('rev_more')}</button>}
        </div>
      </div>
    </section>
  );
}
