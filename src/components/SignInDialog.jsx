import { useEffect, useRef, useState } from 'react';
import { ApiError, api } from '../lib/api.js';
import { useLang } from '../lib/i18n.jsx';
import Icon from './Icon.jsx';

export const formatPhone = p => (p || '').replace(/^\+995(\d{3})(\d{2})(\d{2})(\d{2})$/, '+995 $1 $2 $3 $4');

function authError(t, err) {
  if (!(err instanceof ApiError)) return t('err_server');
  switch (err.code) {
    case 'validation': return t('auth_err_phone');
    case 'wait': return t('auth_err_wait', err.retryAfter);
    case 'too_many_codes': return t('auth_err_too_many_codes');
    case 'sms_unavailable': case 'sms_failed': case 'unavailable': return t('auth_err_sms');
    case 'wrong_code': return t('auth_err_wrong_code');
    case 'expired': return t('auth_err_expired');
    case 'too_many_attempts': return t('auth_err_too_many_attempts');
    case 'account_disabled': return t('auth_err_disabled');
    case 'rate_limited': return t('err_rate');
    case 'network': return t('err_network');
    default: return t('err_server');
  }
}

/** Sign in with a phone number: 1) number → SMS code, 2) code → signed in. No passwords. */
export default function SignInDialog({ initialPhone = '', reason = '', onDone, onClose }) {
  const { t, lang } = useLang();
  const [step, setStep] = useState('phone');
  const [phone, setPhone] = useState(initialPhone);
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const inputRef = useRef(null);
  const busyRef = useRef(false);

  // modal behaviour: lock page scroll, Esc closes, focus returns to where it was
  useEffect(() => {
    const before = document.activeElement;
    document.body.classList.add('no-scroll');
    const onKey = e => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.classList.remove('no-scroll');
      document.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, [onClose]);

  useEffect(() => { inputRef.current?.focus(); }, [step]);

  useEffect(() => {
    if (resendAt <= Date.now()) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [resendAt]);
  const resendIn = Math.max(0, Math.ceil((resendAt - now) / 1000));

  const sendCode = async e => {
    e?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await api.requestCode(phone, lang);
      setSentTo(res.phone);
      setDevCode(res.devCode || '');
      setResendAt(Date.now() + res.resendIn * 1000);
      setNow(Date.now());
      setCode('');
      setStep('code');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'wait' && err.body.error === 'wait') {
        // a code was sent to this number moments ago — let them type that one
        setSentTo(sentTo || `+995${phone.replace(/\D/g, '').slice(-9)}`);
        setResendAt(Date.now() + err.retryAfter * 1000);
        setNow(Date.now());
        setStep('code');
      } else {
        setError(authError(t, err));
      }
    } finally {
      setBusy(false);
    }
  };

  const verify = async value => {
    const digits = (value ?? code).replace(/\D/g, '');
    if (digits.length !== 6 || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    try {
      const { customer } = await api.verifyCode(sentTo, digits);
      onDone(customer);
    } catch (err) {
      setError(authError(t, err));
      if (err instanceof ApiError && ['too_many_attempts', 'expired'].includes(err.code)) setResendAt(0);
      setCode('');
      inputRef.current?.focus();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  // Android Chrome: read the code straight from the SMS (the SMS ends with "@site #123456")
  useEffect(() => {
    if (step !== 'code' || !('OTPCredential' in window)) return undefined;
    const ac = new AbortController();
    navigator.credentials.get({ otp: { transport: ['sms'] }, signal: ac.signal })
      .then(otp => { if (otp?.code) { setCode(otp.code); verify(otp.code); } })
      .catch(() => {});
    return () => ac.abort();
  }, [step, sentTo]); // eslint-disable-line react-hooks/exhaustive-deps

  const onCode = e => {
    const v = e.target.value.replace(/\D/g, '').slice(0, 6);
    setCode(v);
    setError('');
    if (v.length === 6) verify(v);
  };

  return (
    <div className="modal-layer">
      <div className="scrim" onClick={onClose} />
      <div className="modal signin" role="dialog" aria-modal="true" aria-labelledby="signin-title">
        <button className="icon-btn modal-close" onClick={onClose} aria-label={t('close')}><Icon name="close" /></button>
        <div className="signin-icon"><Icon name={step === 'phone' ? 'phone' : 'shield'} /></div>
        <h2 id="signin-title">{step === 'phone' ? t('sign_in_title') : t('code_title')}</h2>

        {step === 'phone' ? (
          <form onSubmit={sendCode} noValidate>
            <p className="muted">{reason === 'order' ? t('sign_in_order') : t('sign_in_sub')}</p>
            <label className="field">
              <span>{t('co_phone')}</span>
              <div className="phone-input">
                <span>+995</span>
                <input ref={inputRef} type="tel" inputMode="tel" autoComplete="tel-national" placeholder="555 12 34 56"
                  value={phone} onChange={e => { setPhone(e.target.value); setError(''); }} maxLength={20} aria-invalid={!!error} />
              </div>
            </label>
            {error && <p className="form-alert" role="alert">{error}</p>}
            <button className="btn btn-primary btn-lg btn-block" disabled={busy || phone.replace(/\D/g, '').length < 9}>
              {busy ? '…' : t('send_code')}
            </button>
            <p className="muted small signin-note"><Icon name="shield" className="inline-ic" /> {t('sign_in_privacy')}</p>
          </form>
        ) : (
          <form onSubmit={e => { e.preventDefault(); verify(); }} noValidate>
            <p className="muted">
              {t('code_sent', formatPhone(sentTo))}{' '}
              <button type="button" className="link-btn" onClick={() => { setStep('phone'); setError(''); }}>{t('change_number')}</button>
            </p>
            <label className="field">
              <span>{t('code_label')}</span>
              <input ref={inputRef} className="otp-input" type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="one-time-code"
                value={code} onChange={onCode} maxLength={6} placeholder="••••••" aria-invalid={!!error} />
            </label>
            {devCode && <p className="test-note">{t('dev_code', devCode)}</p>}
            {error && <p className="form-alert" role="alert">{error}</p>}
            <button className="btn btn-primary btn-lg btn-block" disabled={busy || code.length !== 6}>{busy ? '…' : t('verify')}</button>
            <button type="button" className="link-btn signin-resend" onClick={sendCode} disabled={busy || resendIn > 0}>
              {resendIn > 0 ? t('resend_in', resendIn) : t('resend')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
