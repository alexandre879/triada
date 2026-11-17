import { useEffect, useRef, useState } from 'react';
import { loadChat, saveChat, streamChat, toApi } from '../lib/assistant.js';
import { useLang } from '../lib/i18n.jsx';
import { useRoute } from '../lib/router.jsx';
import { byId, money } from '../lib/store.jsx';
import { AiIcon } from './Assistant.jsx';
import Icon from './Icon.jsx';
import ProductVisual from './ProductVisual.jsx';

const PHONE = '(max-width: 599px)';
const isPhone = () => matchMedia(PHONE).matches;

/* ---- the assistant's replies: plain text with **bold**, "- " lists and links. Built as React elements, never as HTML. ---- */
const INLINE = /(\*\*[^*\n]+\*\*|https?:\/\/[^\s<>()]*[^\s<>().,!?;:'"»“”]|\/(?:product|shop|order|help|account|personalize|corporate|wishlist)(?:\/[\w-]+)?(?![\w/]))/g;

function prettyUrl(url) {
  const u = url.replace(/^https?:\/\/(www\.)?/, '');
  if (/^wa\.me\//.test(u)) return 'WhatsApp';
  if (/tiktok\.com\/@/.test(u)) return 'TikTok @triada25';
  return u.length > 32 ? `${u.slice(0, 30)}…` : u;
}

function Inline({ text }) {
  return text.split(INLINE).map((s, i) => {
    if (i % 2 === 0) return s;
    if (s.startsWith('**')) return <strong key={i}>{s.slice(2, -2)}</strong>;
    if (s.startsWith('/')) return <a key={i} href={s}>{s}</a>;
    return <a key={i} href={s} target="_blank" rel="noopener noreferrer">{prettyUrl(s)}</a>;
  });
}

function RichText({ text }) {
  const blocks = [];
  let para = [];
  let list = null;
  const flush = () => {
    if (para.length) blocks.push({ type: 'p', lines: para });
    if (list) blocks.push(list);
    para = [];
    list = null;
  };
  for (const raw of text.split('\n')) {
    const line = raw.replace(/^#{1,6}\s+/, '');
    const bullet = line.match(/^\s*(?:[-•*]|(\d+)[.)])\s+(.*)$/);
    if (bullet) {
      if (para.length) { blocks.push({ type: 'p', lines: para }); para = []; }
      const type = bullet[1] ? 'ol' : 'ul';
      if (!list || list.type !== type) { if (list) blocks.push(list); list = { type, items: [] }; }
      list.items.push(bullet[2]);
    } else if (!line.trim()) {
      flush();
    } else {
      if (list) { blocks.push(list); list = null; }
      para.push(line);
    }
  }
  flush();
  return blocks.map((b, i) => {
    if (b.type === 'p') return <p key={i}>{b.lines.map((l, j) => <span key={j}>{j > 0 && <br />}<Inline text={l} /></span>)}</p>;
    const List = b.type;
    return <List key={i}>{b.items.map((it, j) => <li key={j}><Inline text={it} /></li>)}</List>;
  });
}

function ProductCards({ ids, onNavigate }) {
  const { t, L } = useLang();
  const products = ids.map(byId).filter(Boolean);
  if (!products.length) return null;
  return (
    <ul className="ai-products">
      {products.map(p => (
        <li key={p.id}>
          <a className="ai-product" href={`/product/${p.id}`} onClick={onNavigate}>
            <ProductVisual className="ai-product-art" p={p} color={p.colors[0]} label={L(p.name)} />
            <span className="ai-product-name">{L(p.name)}</span>
            <span className="ai-product-foot"><b>{money(p.price)}</b><span>{t('ai_view')} <Icon name="arrow" /></span></span>
          </a>
        </li>
      ))}
    </ul>
  );
}

const ERRORS = { busy: 'ai_err_busy', limit: 'ai_err_limit', unavailable: 'ai_err_unavailable', refused: 'ai_err_refused', network: 'ai_err_network' };

function Message({ m, last, busy, onRetry, onNavigate }) {
  const { t } = useLang();
  if (m.role === 'user') return <div className="ai-msg ai-user"><p>{m.text}</p></div>;
  const waiting = m.pending && !m.text && !m.products?.length;
  return (
    <div className={`ai-msg ai-bot ${m.pending ? 'is-streaming' : ''}`}>
      {waiting ? (
        <p className="ai-typing" aria-label={t('ai_thinking')}><i /><i /><i /><span>{t('ai_thinking')}</span></p>
      ) : m.text ? <div className="ai-text"><RichText text={m.text} /></div> : null}
      {m.products?.length > 0 && <ProductCards ids={m.products} onNavigate={onNavigate} />}
      {m.error && (
        <p className="ai-error">
          <Icon name="info" /> <span>{t(ERRORS[m.error] || 'ai_err_unavailable')}</span>
          {last && !busy && m.error !== 'refused' && <button className="link-btn" onClick={onRetry}>{t('ai_retry')}</button>}
        </p>
      )}
    </div>
  );
}

export default function AssistantPanel({ open, onClose }) {
  const { t, lang } = useLang();
  const { path } = useRoute();
  const [messages, setMessages] = useState(loadChat);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const abortRef = useRef(null);
  const logRef = useRef(null);
  const inputRef = useRef(null);
  const stick = useRef(true); // keep scrolled to the newest message unless the customer scrolled up to read

  useEffect(() => { if (!busy) saveChat(messages); }, [messages, busy]);
  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    if (!open) return;
    if (matchMedia('(pointer: fine)').matches) inputRef.current?.focus({ preventScroll: true });
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const lock = isPhone();
    if (lock) document.body.classList.add('no-scroll');
    return () => {
      document.removeEventListener('keydown', onKey);
      if (lock) document.body.classList.remove('no-scroll');
    };
  }, [open, onClose]);

  useEffect(() => {
    const log = logRef.current;
    if (open && log && stick.current) log.scrollTop = log.scrollHeight;
  }, [messages, open]);

  const send = async (raw, base = messages) => {
    const text = raw.trim().slice(0, 1500);
    if (!text || busy) return;
    const history = [...base, { role: 'user', text }];
    setMessages([...history, { role: 'assistant', text: '', products: [], pending: true }]);
    setInput('');
    if (inputRef.current) inputRef.current.style.height = '';
    setBusy(true);
    stick.current = true;
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    // changes the reply being written (if the chat was cleared meanwhile, there is nothing to change)
    const update = fn => setMessages(ms => {
      const m = ms.at(-1);
      if (!m || m.role !== 'assistant' || !m.pending) return ms;
      const next = fn(m);
      return next ? [...ms.slice(0, -1), next] : ms.slice(0, -1);
    });
    try {
      await streamChat({
        messages: toApi(history), lang, page: path, signal: ctrl.signal,
        onEvent: ev => {
          if (ev.t === 'text') update(m => ({ ...m, text: m.text + ev.v }));
          else if (ev.t === 'products') update(m => ({ ...m, products: [...new Set([...(m.products || []), ...ev.v])] }));
          else if (ev.t === 'error') update(m => (ev.v === 'refused' ? { ...m, text: '', products: [], error: 'refused' } : { ...m, error: ev.v }));
        }
      });
    } catch (e) {
      if (e.name !== 'AbortError') update(m => ({ ...m, error: e.code || 'network' }));
    } finally {
      // stopped before anything arrived: drop the empty bubble
      update(m => (m.text || m.products?.length || m.error ? { ...m, pending: false } : null));
      setBusy(false);
      if (abortRef.current === ctrl) abortRef.current = null;
    }
  };

  const retry = () => {
    const at = messages.findLastIndex(m => m.role === 'user');
    if (at >= 0) send(messages[at].text, messages.slice(0, at));
  };

  const reset = () => {
    abortRef.current?.abort();
    setMessages([]);
    setInput('');
    inputRef.current?.focus();
  };

  const onNavigate = () => { if (isPhone()) onClose(); };
  const chips = [...(path.startsWith('/product/') ? [t('ai_chip_product')] : []), ...t('ai_chips')].slice(0, 4);

  return (
    <section id="ai-panel" className="ai-panel" hidden={!open} role="dialog" aria-label={t('ai_title')}>
      <header className="ai-head">
        <span className="ai-orb" aria-hidden="true"><AiIcon /></span>
        <div className="ai-head-text">
          <h2>{t('ai_title')}</h2>
          <p><i className="ai-live" /> {t('ai_sub')}</p>
        </div>
        {messages.length > 0 && (
          <button className="icon-btn" onClick={reset} aria-label={t('ai_new')} title={t('ai_new')}><Icon name="plus" /></button>
        )}
        <button className="icon-btn" onClick={onClose} aria-label={t('close')}><Icon name="close" /></button>
      </header>

      <div className="ai-log" ref={logRef} role="log" aria-live="polite" aria-busy={busy}
        onScroll={e => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }}>
        <div className="ai-msg ai-bot ai-hello">
          <div className="ai-text"><p>{t('ai_hello')}</p></div>
        </div>
        {messages.length === 0 && (
          <div className="ai-chips">
            {chips.map(c => <button key={c} className="ai-chip" onClick={() => send(c)}>{c}</button>)}
          </div>
        )}
        {messages.map((m, i) => (
          <Message key={i} m={m} last={i === messages.length - 1} busy={busy} onRetry={retry} onNavigate={onNavigate} />
        ))}
      </div>

      <form className="ai-compose" onSubmit={e => { e.preventDefault(); send(input); }}>
        <textarea ref={inputRef} value={input} rows={1} maxLength={1500} placeholder={t('ai_placeholder')} aria-label={t('ai_placeholder')}
          onChange={e => {
            setInput(e.target.value);
            e.target.style.height = 'auto';
            e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
          }}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(input); }
          }} />
        {busy ? (
          <button type="button" className="ai-send is-stop" onClick={() => abortRef.current?.abort()} aria-label={t('ai_stop')}><i /></button>
        ) : (
          <button type="submit" className="ai-send" disabled={!input.trim()} aria-label={t('ai_send')}><Icon name="arrow" /></button>
        )}
      </form>
      <p className="ai-note">{t('ai_note')}</p>
    </section>
  );
}
