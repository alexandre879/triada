import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLang } from '../lib/i18n.jsx';
import Icon from './Icon.jsx';

/**
 * Full-screen photo viewer: swipe or arrow keys between photos, Esc / backdrop to close,
 * click (desktop) to look closer at the leather and stitching. Phones can also pinch-zoom.
 */
export default function Lightbox({ images, start = 0, onClose }) {
  const { t } = useLang();
  const [i, setI] = useState(start);
  const [zoom, setZoom] = useState(null); // {x, y} in % while zoomed
  const closeRef = useRef(null);
  const touch = useRef(null);
  const n = images.length;
  const go = d => { setZoom(null); setI(k => (k + d + n) % n); };

  useEffect(() => {
    const before = document.activeElement;
    document.body.classList.add('no-scroll');
    closeRef.current?.focus();
    const onKey = e => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight' && n > 1) go(1);
      else if (e.key === 'ArrowLeft' && n > 1) go(-1);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('no-scroll');
      document.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, [n, onClose]); // eslint-disable-line react-hooks/exhaustive-deps

  const img = images[i];
  const toggleZoom = e => {
    if (zoom) { setZoom(null); return; }
    const r = e.currentTarget.getBoundingClientRect();
    setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
  };

  // rendered at the end of <body>: inside an animated (transformed) section a fixed overlay would be trapped
  return createPortal(
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={img.alt}
      onClick={e => e.target === e.currentTarget && onClose()}
      onTouchStart={e => { touch.current = e.touches.length === 1 ? e.touches[0].clientX : null; }}
      onTouchEnd={e => {
        if (touch.current == null || n < 2 || zoom) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
      }}>
      <button ref={closeRef} className="icon-btn lb-close" onClick={onClose} aria-label={t('close')}><Icon name="close" /></button>
      <figure className={`lb-figure ${zoom ? 'is-zoomed' : ''}`}>
        <img key={img.src} src={img.src} alt={img.alt} onClick={toggleZoom}
          style={zoom ? { transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined} />
      </figure>
      {n > 1 && (
        <>
          <button className="icon-btn lb-nav lb-prev" onClick={() => go(-1)} aria-label={t('lb_prev')}><Icon name="arrow" /></button>
          <button className="icon-btn lb-nav lb-next" onClick={() => go(1)} aria-label={t('lb_next')}><Icon name="arrow" /></button>
          <p className="lb-count" aria-live="polite">{i + 1} / {n}</p>
        </>
      )}
    </div>,
    document.body
  );
}
