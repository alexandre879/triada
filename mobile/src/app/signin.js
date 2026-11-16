import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '../components/Icon';
import { Alert, Button, Caps, Field, H, T } from '../components/ui';
import { ApiError, api } from '../lib/api';
import { formatPhone, useAuth } from '../lib/auth';
import { useLang } from '../lib/i18n';
import { C, F } from '../lib/theme';

function authError(t, err) {
  if (!(err instanceof ApiError)) return t('err_server');
  const map = {
    validation: t('auth_err_phone'), wait: t('auth_err_wait', err.retryAfter), too_many_codes: t('auth_err_too_many_codes'),
    sms_unavailable: t('auth_err_sms'), sms_failed: t('auth_err_sms'), unavailable: t('auth_err_sms'),
    wrong_code: t('auth_err_wrong_code'), expired: t('auth_err_expired'), too_many_attempts: t('auth_err_too_many_attempts'),
    account_disabled: t('auth_err_disabled'), rate_limited: t('err_rate'), network: t('err_network')
  };
  return map[err.code] || t('err_server');
}

/** Sign in with a phone number: number → SMS code → signed in (one account per number, no passwords). */
export default function SignIn() {
  const { t, lang } = useLang();
  const { verify } = useAuth();
  const { next, reason } = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState('phone');
  const [phone, setPhone] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const codeRef = useRef(null);

  useEffect(() => {
    if (resendAt <= Date.now()) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [resendAt]);
  const resendIn = Math.max(0, Math.ceil((resendAt - now) / 1000));

  const sendCode = async () => {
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
      setTimeout(() => codeRef.current?.focus(), 250);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'wait' && step === 'phone') {
        setSentTo(`+995${phone.replace(/\D/g, '').slice(-9)}`); // a code was sent moments ago: type that one
        setResendAt(Date.now() + err.retryAfter * 1000);
        setStep('code');
      } else {
        setError(authError(t, err));
      }
    } finally {
      setBusy(false);
    }
  };

  const submit = async value => {
    const digits = (value ?? code).replace(/\D/g, '');
    if (digits.length !== 6 || busy) return;
    setBusy(true);
    setError('');
    try {
      await verify(sentTo, digits);
      if (next) router.replace(next);
      else router.back();
    } catch (err) {
      setError(authError(t, err));
      setCode('');
      setBusy(false);
    }
  };

  const onCode = v => {
    const digits = v.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    setError('');
    if (digits.length === 6) submit(digits);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.surface }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[st.wrap, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={st.close} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('close')}>
          <Icon name="close" size={22} />
        </Pressable>
        <View style={st.badge}><Icon name={step === 'phone' ? 'phone' : 'shield'} color={C.gold} size={24} /></View>
        <H size={24}>{step === 'phone' ? t('sign_in_title') : t('code_title')}</H>

        {step === 'phone' ? (
          <>
            <T muted>{reason === 'order' ? t('sign_in_order') : t('sign_in_sub')}</T>
            <Field label={t('phone')} prefix="+995" value={phone} onChangeText={v => { setPhone(v); setError(''); }} placeholder="555 12 34 56"
              keyboardType="phone-pad" textContentType="telephoneNumber" autoComplete="tel" autoFocus maxLength={20}
              returnKeyType="send" onSubmitEditing={() => phone.replace(/\D/g, '').length >= 9 && sendCode()} />
            {error ? <Alert>{error}</Alert> : null}
            <Button title={t('send_code')} onPress={sendCode} loading={busy} disabled={phone.replace(/\D/g, '').length < 9} />
          </>
        ) : (
          <>
            <T muted>{t('code_sent', formatPhone(sentTo))}</T>
            <Pressable onPress={() => { setStep('phone'); setError(''); }} hitSlop={8}><Caps size={12.5} color={C.gold}>{t('change_number')}</Caps></Pressable>
            <TextInput ref={codeRef} value={code} onChangeText={onCode} keyboardType="number-pad" maxLength={6} placeholder="••••••" placeholderTextColor={C.faint}
              textContentType="oneTimeCode" autoComplete="sms-otp" returnKeyType="done" onSubmitEditing={() => submit()} style={st.otp} accessibilityLabel={t('code_title')} selectionColor={C.gold} />
            {devCode ? <T size={13} color="#ffb3a9">{t('dev_code', devCode)}</T> : null}
            {error ? <Alert>{error}</Alert> : null}
            <Button title={t('verify')} onPress={() => submit()} loading={busy} disabled={code.length !== 6} />
            <Pressable onPress={sendCode} disabled={busy || resendIn > 0} style={{ alignSelf: 'center', padding: 8 }}>
              <T size={14} color={resendIn > 0 ? C.faint : C.ink2}>{resendIn > 0 ? t('resend_in', resendIn) : t('resend')}</T>
            </Pressable>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: 24, gap: 16 },
  close: { alignSelf: 'flex-end', width: 40, height: 40, borderRadius: 99, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  badge: { width: 56, height: 56, borderRadius: 99, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(214,179,123,0.08)', borderWidth: 1, borderColor: 'rgba(214,179,123,0.3)' },
  otp: { height: 66, borderRadius: 14, borderWidth: 1, borderColor: C.gold, backgroundColor: C.bg2, color: C.ink, textAlign: 'center', fontSize: 30, letterSpacing: 12, fontFamily: F.bodyBold }
});
