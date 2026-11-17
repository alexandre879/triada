import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { CONFIG } from '../data.js';
import { useCatalog } from '../lib/catalog.jsx';
import { useLang } from '../lib/i18n.jsx';
import { useRoute } from '../lib/router.jsx';
import Icon from './Icon.jsx';

// the chat itself is a separate download, fetched when someone shows interest (hover, focus, tap)
const loadPanel = () => import('./AssistantPanel.jsx');
const Panel = lazy(loadPanel);
const HINT_KEY = 'triada_ai_hint';

/** Sparkles: the "AI" mark, filled with the brand's champagne-gold gradient. */
export function AiIcon({ className = '' }) {
  const id = useId();
  return (
    <svg className={`ai-ic ${className}`} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset=".5" stopColor="#f1dcb4" />
          <stop offset="1" stopColor="#d6b37b" />
        </linearGradient>
      </defs>
      <path fill={`url(#${id})`} d="M10 2.5c.5 4.3 2.2 6 6.5 6.5-4.3.5-6 2.2-6.5 6.5-.5-4.3-2.2-6-6.5-6.5 4.3-.5 6-2.2 6.5-6.5Z" />
      <path fill={`url(#${id})`} d="M18 13c.3 2.2 1.1 3 3.3 3.3-2.2.3-3 1.1-3.3 3.3-.3-2.2-1.1-3-3.3-3.3 2.2-.3 3-1.1 3.3-3.3Z" />
      <circle fill={`url(#${id})`} cx="5.6" cy="18.6" r="1.3" />
    </svg>
  );
}

/**
 * The glowing AI button (bottom right) and its chat panel. Shown only when the server has the assistant
 * switched on (ANTHROPIC_API_KEY set); hidden on checkout so nothing distracts from paying.
 */
export default function Assistant() {
  const { t } = useLang();
  const { path } = useRoute();
  useCatalog(); // re-render once the server config (CONFIG.assistant) has arrived
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [hint, setHint] = useState(false);
  const fabRef = useRef(null);
  const show = !!CONFIG.assistant && path !== '/checkout';

  useEffect(() => {
    document.body.classList.toggle('has-assistant', show);
    return () => document.body.classList.remove('has-assistant');
  }, [show]);

  // one gentle hint per visitor, on larger screens only, and never once they've opened the chat
  useEffect(() => {
    if (!show || !matchMedia('(min-width: 600px)').matches) return;
    try { if (localStorage.getItem(HINT_KEY)) return; } catch { return; }
    const on = setTimeout(() => setHint(true), 6000);
    const off = setTimeout(() => setHint(false), 15000);
    return () => { clearTimeout(on); clearTimeout(off); };
  }, [show]);

  if (!show) return null;

  const prefetch = () => { loadPanel(); };
  const toggle = () => {
    setLoaded(true);
    setHint(false);
    try { localStorage.setItem(HINT_KEY, '1'); } catch { /* storage unavailable */ }
    setOpen(o => !o);
  };
  const close = () => {
    setOpen(false);
    fabRef.current?.focus();
  };

  return (
    <>
      {hint && !open && (
        <button className="ai-hint" onClick={toggle}>
          {t('ai_hint')}
        </button>
      )}
      <button ref={fabRef} className={`ai-fab ${open ? 'is-open' : ''}`} onClick={toggle} onPointerEnter={prefetch} onFocus={prefetch}
        onTouchStart={prefetch} aria-label={open ? t('close') : t('ai_open')} aria-expanded={open} aria-controls="ai-panel">
        <span className="ai-fab-halo" aria-hidden="true" />
        <span className="ai-fab-ring" aria-hidden="true" />
        <span className="ai-fab-core">{open ? <Icon name="close" /> : <AiIcon />}</span>
        {!open && <span className="ai-fab-tag" aria-hidden="true">AI</span>}
      </button>
      {loaded && (
        <Suspense fallback={null}>
          <Panel open={open} onClose={close} />
        </Suspense>
      )}
    </>
  );
}
