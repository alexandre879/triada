import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CONFIG } from '../data.js';
import { LEGAL_UPDATED, TERMS } from '../legal.js';
import { useLang } from '../lib/i18n.jsx';
import Icon from './Icon.jsx';

/** The full Terms and Conditions inside the checkout, so customers can read them without leaving their order. */
export default function TermsDialog({ onClose, onAccept }) {
  const { t, L } = useLang();
  const doc = L(TERMS);
  const acceptRef = useRef(null);

  useEffect(() => {
    const before = document.activeElement;
    document.body.classList.add('no-scroll');
    acceptRef.current?.focus({ preventScroll: true });
    const onKey = e => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('no-scroll');
      document.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, [onClose]);

  return createPortal(
    <div className="modal-layer">
      <div className="scrim" onClick={onClose} />
      <div className="modal terms-modal" role="dialog" aria-modal="true" aria-labelledby="terms-title">
        <button className="icon-btn modal-close" onClick={onClose} aria-label={t('close')}><Icon name="close" /></button>
        <h2 id="terms-title">{doc.title}</h2>
        <p className="muted small">{t('legal_updated')}: {LEGAL_UPDATED}</p>
        <div className="terms-body legal">
          <p>{doc.intro}</p>
          {(CONFIG.legalName || CONFIG.legalId) && (
            <p className="legal-entity">{[CONFIG.legalName, CONFIG.legalId && `ს/კ ${CONFIG.legalId}`].filter(Boolean).join(' · ')}</p>
          )}
          {doc.sections.map((s, i) => (
            <section key={s.h}>
              <h3>{i + 1}. {s.h}</h3>
              {s.p.map(x => <p key={x}>{x}</p>)}
            </section>
          ))}
        </div>
        <div className="terms-actions">
          <button ref={acceptRef} className="btn btn-primary" onClick={onAccept}><Icon name="check" /> {t('co_terms_accept_btn')}</button>
          <button className="btn btn-ghost" onClick={onClose}>{t('close')}</button>
        </div>
      </div>
    </div>,
    document.body
  );
}
