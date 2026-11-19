import * as Location from 'expo-location';
import { Redirect, router, Stack } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '../components/Icon';
import { Alert, Button, Caps, Card, Field, H, Price, T } from '../components/ui';
import { ApiError, api } from '../lib/api';
import { SITE } from '../lib/config';
import { formatPhone, useAuth } from '../lib/auth';
import { useLang } from '../lib/i18n';
import { useQuote } from '../lib/quote';
import { useShop } from '../lib/shop';
import { C, money, R } from '../lib/theme';

// delivery options as on the website: Tbilisi (next day / within a week), regions (city / village / township), pick-up
const SHIP_GROUPS = [['tbilisi', ['tbilisi_express', 'tbilisi']], ['regions', ['regions', 'village', 'township']], ['pickup', ['pickup']]];

function Option({ title, sub, right, active, onPress, disabled }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="radio" accessibilityState={{ checked: !!active, disabled: !!disabled }}
      style={[st.option, active && { borderColor: C.gold, backgroundColor: 'rgba(214,179,123,0.06)' }, disabled && { opacity: 0.45 }]}>
      <View style={[st.dot, active && { borderColor: C.gold }]}>{active ? <View style={st.dotIn} /> : null}</View>
      <View style={{ flex: 1 }}>
        <Caps size={13} color={C.ink} spacing={0.3}>{title}</Caps>
        {sub ? <T muted size={12.5}>{sub}</T> : null}
      </View>
      {right ? <T bold size={14} color={C.gold2}>{right}</T> : null}
    </Pressable>
  );
}

export default function Checkout() {
  const { t, L, lang } = useLang();
  const { customer, loading, setCustomer } = useAuth();
  const { cart, config, toApiItems, clear } = useShop();
  const insets = useSafeAreaInsets();
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', city: lang === 'ka' ? 'თბილისი' : 'Tbilisi', address: '', note: '' });
  const [ship, setShip] = useState('tbilisi');
  const [pay, setPay] = useState('cod');
  const banks = (config.paymentProviders || []).filter(b => b.id !== 'paypal'); // PayPal: on the website for now
  const offline = config.paymentMethods || ['cod'];
  const [chosenBank, setBank] = useState('');
  const bank = chosenBank || (banks.find(b => !b.test) || banks[0])?.id || ''; // real banks before the test bank
  const [pin, setPin] = useState(null);
  const [gift, setGift] = useState(false);
  const [giftMessage, setGiftMessage] = useState('');
  const [locStatus, setLocStatus] = useState('');
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState('');
  const [busy, setBusy] = useState(false);
  const [terms, setTerms] = useState(false);   // Terms and Conditions accepted (required for every order)
  const [filledFor, setFilledFor] = useState(null);
  const quote = useQuote(ship);

  // the account remembers name, address and the delivery pin from last time (filled in once per account)
  if (customer && filledFor !== customer.phone) {
    setFilledFor(customer.phone);
    setForm(f => ({ ...f, ...Object.fromEntries(['firstName', 'lastName', 'email', 'city', 'address'].filter(k => customer[k]).map(k => [k, customer[k]])) }));
    if (customer.lat != null) { setPin({ lat: customer.lat, lng: customer.lng }); setLocStatus('set'); }
  }

  if (!loading && !customer) return <Redirect href={{ pathname: '/signin', params: { next: '/checkout', reason: 'order' } }} />;
  if (!cart.length && !busy) return <Redirect href="/cart" />;

  const set = key => v => { setForm(f => ({ ...f, [key]: v })); setErrors(e => ({ ...e, [key]: undefined })); setAlert(''); };

  const locate = async () => {
    setLocStatus('locating');
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { setLocStatus('denied'); return; }
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const [s, w, n, e] = config.map?.bounds || [41.0, 39.9, 43.7, 46.8];
      if (coords.latitude < s || coords.latitude > n || coords.longitude < w || coords.longitude > e) { setLocStatus('outside'); return; }
      const point = { lat: Math.round(coords.latitude * 1e6) / 1e6, lng: Math.round(coords.longitude * 1e6) / 1e6 };
      setPin(point);
      setLocStatus('set');
      const where = await api.reverseGeocode(point.lat, point.lng, lang).catch(() => null);
      if (where) {
        setForm(f => ({ ...f, address: f.address.trim() ? f.address : where.address || f.address, city: where.city || f.city }));
      }
    } catch {
      setLocStatus('denied');
    }
  };

  const place = async () => {
    const e = {};
    if (!form.firstName.trim()) e.firstName = t('required');
    if (ship !== 'pickup') {
      if (!form.city.trim()) e.city = t('required');
      if (!form.address.trim()) e.address = t('required');
    }
    if (!terms) e.terms = t('terms_required');
    if (Object.keys(e).length) { setErrors(e); setAlert(Object.keys(e).length === 1 && e.terms ? t('terms_required') : t('fix')); return; }
    setBusy(true);
    setAlert('');
    try {
      const { order } = await api.createOrder({
        customer: { ...form, phone: customer.phone, ...(ship !== 'pickup' && pin ? pin : {}) },
        shippingMethod: ship, paymentMethod: pay, paymentProvider: pay === 'card' ? bank : '', lang, items: toApiItems(),
        gift, giftMessage: gift ? giftMessage.trim() : '', acceptTerms: terms
      });
      clear();
      if (pay === 'card') {
        try {
          const { redirectUrl } = await api.pay(order.number);
          await WebBrowser.openBrowserAsync(redirectUrl); // the bank's secure page; the order screen checks the result
        } catch { /* the order screen offers "pay again" */ }
        router.replace({ pathname: '/order/[number]', params: { number: order.number, payment: '1' } });
      } else {
        router.replace({ pathname: '/order/[number]', params: { number: order.number, fresh: '1' } });
      }
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.code === 'validation') {
        const fe = {};
        Object.entries(err.fields).forEach(([k]) => { if (k.startsWith('customer.')) fe[k.slice(9)] = t('required'); if (k === 'acceptTerms') fe.terms = t('terms_required'); });
        setErrors(fe);
        setAlert(Object.keys(err.fields).some(k => k.startsWith('items')) ? t('err_items') : t('fix'));
      } else if (err instanceof ApiError && err.code === 'login_required') {
        setCustomer(null);
      } else if (err instanceof ApiError && err.code === 'network') setAlert(t('err_network'));
      else if (err instanceof ApiError && err.code === 'rate_limited') setAlert(t('err_rate'));
      else setAlert(t('err_server'));
    }
  };

  const totals = quote || { subtotal: 0, discount: 0, shipping: 0, total: 0 };
  const shipCost = m => (m === 'pickup' || (config.freeShipFrom > 0 && totals.subtotal - totals.discount >= config.freeShipFrom) ? 0 : config.shipping[m]);
  const locText = { locating: t('locating'), set: t('located'), denied: t('locate_denied'), outside: t('locate_outside') }[locStatus];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ title: t('co_title') }} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 40 }} keyboardShouldPersistTaps="handled">
        <Card>
          <H size={20}>1. {t('co_contact')}</H>
          {customer ? (
            <View style={st.verified}>
              <Icon name="shield" size={20} color={C.ok} />
              <View><T size={12} muted>{t('verified')}</T><T bold>{formatPhone(customer.phone)}</T></View>
            </View>
          ) : null}
          <Field label={`${t('first')} *`} value={form.firstName} onChangeText={set('firstName')} error={errors.firstName} textContentType="givenName" autoComplete="given-name" />
          <Field label={t('last')} value={form.lastName} onChangeText={set('lastName')} textContentType="familyName" autoComplete="family-name" />
          <Field label={t('email')} value={form.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        </Card>

        <Card>
          <H size={20}>2. {t('co_delivery')}</H>
          {SHIP_GROUPS.map(([group, methods]) => (
            <View key={group} style={{ gap: 8 }}>
              {methods.length > 1 ? <Caps size={11} color={C.gold} spacing={1.4}>{t(`ship_group_${group}`)}</Caps> : null}
              {methods.map(m => (
                <Option key={m} title={t(`ship_${m}`)} sub={t(`ship_${m}_d`)} active={ship === m} onPress={() => setShip(m)}
                  right={shipCost(m) ? money(shipCost(m)) : t('free')} />
              ))}
            </View>
          ))}
          {ship !== 'pickup' ? (
            <>
              <Field label={`${['village', 'township'].includes(ship) ? t('settlement') : t('city')} *`} value={form.city} onChangeText={set('city')} error={errors.city} autoComplete="postal-address-locality" />
              <Field label={`${t('address')} *`} value={form.address} onChangeText={set('address')} error={errors.address} autoComplete="street-address" />
              <Button title={locStatus === 'locating' ? t('locating') : t('locate')} icon="locate" variant="outline" onPress={locate} disabled={locStatus === 'locating'} />
              {locText ? <T size={13} color={locStatus === 'set' ? C.ok : locStatus === 'locating' ? C.muted : '#ffb3a9'}>{locText}</T> : null}
            </>
          ) : null}
          <Field label={t('note')} value={form.note} onChangeText={set('note')} multiline style={{ minHeight: 80 }} />
          <View style={[st.gift, gift && { borderColor: 'rgba(214,179,123,0.45)', backgroundColor: 'rgba(214,179,123,0.05)' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}><Caps size={13} color={C.ink}>🎁 {t('gift_title')}</Caps><T muted size={12.5}>{t('gift_sub')}</T></View>
              <Switch value={gift} onValueChange={setGift} trackColor={{ true: C.gold3, false: C.surface3 }} thumbColor={gift ? C.gold2 : C.ink2} />
            </View>
            {gift ? <Field label={t('gift_message')} value={giftMessage} onChangeText={v => setGiftMessage(v.slice(0, 200))} placeholder={t('gift_ph')} multiline maxLength={200} /> : null}
          </View>
        </Card>

        <Card>
          <H size={20}>3. {t('co_payment')}</H>
          {/* only what the shop has switched on (default: cash, hand to hand) */}
          {offline.includes('cod') ? <Option title={t('pay_cod')} sub={t('pay_cod_d')} active={pay === 'cod'} onPress={() => setPay('cod')} /> : null}
          {offline.includes('transfer') ? <Option title={t('pay_transfer')} sub={t('pay_transfer_d')} active={pay === 'transfer'} onPress={() => setPay('transfer')} /> : null}
          {banks.length ? <Option title={t('pay_card')} sub={t('pay_card_d')} active={pay === 'card'} onPress={() => setPay('card')} /> : null}
          {pay === 'card' && banks.length > 1 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {banks.map(b => (
                <Pressable key={b.id} onPress={() => setBank(b.id)} style={[st.bank, bank === b.id && { borderColor: C.gold }]}>
                  <T bold size={13}>{L(b.name)}</T>
                </Pressable>
              ))}
            </View>
          ) : null}
        </Card>

        <Card>
          <View style={st.sum}><T muted>{t('subtotal')}</T><T>{money(totals.subtotal)}</T></View>
          {totals.discount > 0 && <View style={st.sum}><T color={C.ok}>{t('discount')}</T><T color={C.ok}>−{money(totals.discount)}</T></View>}
          <View style={st.sum}><T muted>{t('shipping')}</T><T>{totals.shipping ? money(totals.shipping) : t('free')}</T></View>
          <View style={[st.sum, st.total]}><Caps size={14} color={C.ink}>{t('total')}</Caps><Price value={totals.total} size={30} /></View>
          {/* Terms and Conditions: accepted explicitly before every order (full text opens in the browser) */}
          <Pressable onPress={() => { setTerms(v => !v); setErrors(er => ({ ...er, terms: undefined })); }} accessibilityRole="checkbox"
            accessibilityState={{ checked: terms }} style={[st.terms, errors.terms && { borderColor: C.err }]}>
            <View style={[st.check, terms && { backgroundColor: C.gold, borderColor: C.gold }]}>{terms ? <Icon name="check" size={15} color={C.bg} /> : null}</View>
            <T size={14} style={{ flex: 1 }}>
              {t('terms_a')}<T size={14} color={C.gold2} style={{ textDecorationLine: 'underline' }}
                onPress={() => WebBrowser.openBrowserAsync(`${SITE}/terms`)}>{t('terms_link')}</T> *
            </T>
          </Pressable>
          {errors.terms ? <T size={13} color={C.err}>{errors.terms}</T> : null}
          {alert ? <Alert>{alert}</Alert> : null}
          <Button title={`${pay === 'card' ? t('pay_now') : t('place')} · ${money(totals.total)}`} icon={pay === 'card' ? 'card' : 'check'} onPress={place} loading={busy} disabled={!quote} />
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  terms: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 12, borderRadius: R.md, borderWidth: 1, borderColor: C.line2 },
  check: { width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: C.line3, alignItems: 'center', justifyContent: 'center' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: C.line2 },
  dot: { width: 20, height: 20, borderRadius: 99, borderWidth: 1.5, borderColor: C.line3, alignItems: 'center', justifyContent: 'center' },
  dotIn: { width: 10, height: 10, borderRadius: 99, backgroundColor: C.gold },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: 'rgba(124,195,138,0.06)', borderWidth: 1, borderColor: 'rgba(124,195,138,0.3)' },
  gift: { gap: 12, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: C.line2 },
  bank: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: R.pill, borderWidth: 1, borderColor: C.line2 },
  sum: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  total: { paddingTop: 12, borderTopWidth: 1, borderTopColor: C.line }
});
