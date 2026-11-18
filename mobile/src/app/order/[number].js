import { Image } from 'expo-image';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert as Confirm, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '../../components/Icon';
import { Alert, Button, Caps, Card, H, Price, T } from '../../components/ui';
import { ApiError, api } from '../../lib/api';
import { useLang } from '../../lib/i18n';
import { productImage, useShop } from '../../lib/shop';
import { C, money } from '../../lib/theme';

const FLOW = ['new', 'confirmed', 'shipped'];  // received → confirmed → shipped
const PAID = ['paid', 'refunded', 'partially_refunded'];

export default function Order() {
  const { number, fresh, payment } = useLocalSearchParams();
  const { t, L, lang } = useLang();
  const { byId, config, add } = useShop();
  const insets = useSafeAreaInsets();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(payment === '1');
  const [paying, setPaying] = useState(false);

  const load = useCallback(() => {
    api.getOrder(number).then(r => { setOrder(r.order); setError(''); }).catch(() => setError(t('err_network')));
  }, [number, t]);
  useFocusEffect(load); // refresh whenever the screen is shown again (e.g. back from the bank)

  // back from the bank: our server asks the bank for the real result (a few tries while it's processing)
  useEffect(() => {
    if (!checking) return undefined;
    let alive = true;
    let tries = 0;
    let timer;
    const check = async () => {
      try {
        const { order: o } = await api.paymentStatus(number);
        if (!alive) return;
        setOrder(o);
        if (o.paymentStatus === 'pending' && ++tries < 8) { timer = setTimeout(check, 2500); return; }
      } catch { /* show what we have */ }
      if (alive) setChecking(false);
    };
    check();
    return () => { alive = false; clearTimeout(timer); };
  }, [checking, number]);

  const payAgain = async () => {
    setPaying(true);
    try {
      const { redirectUrl } = await api.pay(number);
      await WebBrowser.openBrowserAsync(redirectUrl);
      setChecking(true);
    } catch {
      setError(t('err_payment'));
    } finally {
      setPaying(false);
    }
  };

  const cancel = () => Confirm.alert(t('order_cancel'), t('order_cancel_confirm'), [
    { text: t('close'), style: 'cancel' },
    { text: t('order_cancel'), style: 'destructive', onPress: async () => {
      try { setOrder((await api.cancelOrder(number)).order); } catch (err) {
        setError(err instanceof ApiError && err.code === 'not_cancellable' ? t('order_not_cancellable') : t('err_server'));
      }
    } }
  ]);
  const reorder = () => {
    order.items.filter(i => byId(i.productId)).forEach(i => add({ id: i.productId, color: i.color, size: i.size, text: i.engraving || '', qty: i.qty }));
    router.navigate('/cart');
  };

  if (!order) {
    return (
      <View style={st.center}>
        <Stack.Screen options={{ title: `${t('order')} ${number}` }} />
        {error ? <><T muted>{error}</T><Button title={t('retry')} variant="outline" small onPress={load} /></> : <ActivityIndicator color={C.gold} />}
      </View>
    );
  }

  const card = order.paymentMethod === 'card';
  const paid = PAID.includes(order.paymentStatus);
  const reached = FLOW.indexOf(order.status);
  const when = Object.fromEntries(order.events.map(e => [e.status, e.at]));
  const fmt = iso => new Date(iso).toLocaleString(lang === 'ka' ? 'ka-GE' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 32 }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={load} tintColor={C.gold} />}>
      <Stack.Screen options={{ title: `${t('order')} ${order.number}` }} />
      {(fresh === '1' || (payment === '1' && paid)) && (
        <View style={st.thanks}>
          <View style={st.check}><Icon name="check" size={30} color={C.ok} strokeWidth={2.2} /></View>
          <H size={24} style={{ textAlign: 'center' }}>{t('order_thanks')}</H>
          <T muted style={{ textAlign: 'center' }}>{t('order_next')}</T>
        </View>
      )}
      {checking ? <Alert tone="ok">{t('pay_checking')}</Alert> : null}
      {error ? <Alert>{error}</Alert> : null}

      {card && !paid && !checking && order.status !== 'cancelled' ? (
        <Card>
          <T>{t(`pay_status_${order.paymentStatus}`)}</T>
          <Button title={`${order.paymentStatus === 'failed' ? t('pay_retry') : t('pay_now')} · ${money(order.total)}`} icon="card" onPress={payAgain} loading={paying} />
        </Card>
      ) : null}

      <Card>
        {order.status === 'cancelled' ? <T color={C.err}>{t('order_cancelled')}</T> : FLOW.map((s, i) => (
          <View key={s} style={st.step}>
            <View style={[st.stepDot, i <= reached && { backgroundColor: C.gold, borderColor: C.gold }]}>
              {i <= reached ? <Icon name="check" size={14} color="#0b0908" strokeWidth={2.6} /> : null}
            </View>
            <View style={{ flex: 1 }}>
              <Caps size={12.5} spacing={0.3} color={i <= reached ? C.ink : C.faint}>{t(`status_${s}`)}</Caps>
              {when[s] ? <T size={12} muted>{fmt(when[s])}</T> : null}
            </View>
          </View>
        ))}
      </Card>

      <Card>
        <H size={18}>{t('order_items')}</H>
        {order.items.map((i, idx) => {
          const p = byId(i.productId);
          return (
            <View key={idx} style={st.item}>
              <View style={st.thumb}>{p ? <Image source={productImage(p, i.color)} style={StyleSheet.absoluteFill} contentFit="contain" /> : null}</View>
              <View style={{ flex: 1 }}>
                <Caps size={12.5} color={C.ink} spacing={0.3}>{L(i.name)}</Caps>
                <T muted size={12.5}>{[L(config.colors[i.color]), i.size && t('size_cm', i.size), i.engraving && `„${i.engraving}“`, `× ${i.qty}`].filter(Boolean).join(' · ')}</T>
              </View>
              <T bold size={14}>{money(i.lineTotal)}</T>
            </View>
          );
        })}
        <View style={st.sum}><T muted>{t('subtotal')}</T><T>{money(order.subtotal)}</T></View>
        {order.discount > 0 && <View style={st.sum}><T color={C.ok}>{t('discount')}</T><T color={C.ok}>−{money(order.discount)}</T></View>}
        <View style={st.sum}><T muted>{t('shipping')}</T><T>{order.shipping ? money(order.shipping) : t('free')}</T></View>
        <View style={[st.sum, { paddingTop: 10, borderTopWidth: 1, borderTopColor: C.line }]}><Caps size={13} color={C.ink}>{t('total')}</Caps><Price value={order.total} size={26} /></View>
      </Card>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        {order.items.some(i => byId(i.productId)) ? <Button title={t('order_again')} icon="bag" variant="outline" small onPress={reorder} style={{ flex: 1 }} /> : null}
        {order.status === 'new' && !['paid', 'pending'].includes(order.paymentStatus)
          ? <Button title={t('order_cancel')} variant="ghost" small onPress={cancel} style={{ flex: 1 }} /> : null}
      </View>

      {order.courier ? (
        <Card>
          <Caps size={13} color={C.ink}>🚚 {t('courier_title')}{order.courier.name ? ` — ${order.courier.name}` : ''}</Caps>
          {order.courier.trackingCode ? (
            <T size={14}>{t('tracking')}: <T bold size={14} color={C.gold2}>{order.courier.trackingCode}</T></T>
          ) : null}
          {order.courier.trackingUrl ? (
            <Pressable onPress={() => Linking.openURL(order.courier.trackingUrl)}><Caps size={12} color={C.gold}>{t('track_parcel')} →</Caps></Pressable>
          ) : null}
          {order.courier.phone ? (
            <Pressable onPress={() => Linking.openURL(`tel:${order.courier.phone.replace(/[^\d+]/g, '')}`)} style={st.mapLink}>
              <Icon name="phone" size={16} color={C.gold} /><T size={14} color={C.gold2}>{t('courier_hotline')}: {order.courier.phone}</T>
            </Pressable>
          ) : null}
        </Card>
      ) : null}

      <Card>
        <T muted size={13}>{t(`ship_${order.shippingMethod}`)}{order.address ? ` — ${order.city}, ${order.address}` : ''}</T>
        {order.location ? (
          <Pressable onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${order.location.lat},${order.location.lng}`)} style={st.mapLink}>
            <Icon name="pin" size={16} color={C.gold} /><Caps size={12} color={C.gold}>{t('map_view')}</Caps>
          </Pressable>
        ) : null}
        <T muted size={13}>{t(`pay_${order.paymentMethod}`)} · <T size={13} color={paid ? C.ok : C.ink2}>{t(`pay_status_${order.paymentStatus}`)}</T></T>
      </Card>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, backgroundColor: C.bg },
  thanks: { alignItems: 'center', gap: 10, paddingVertical: 12 },
  check: { width: 64, height: 64, borderRadius: 99, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(124,195,138,0.1)', borderWidth: 1, borderColor: 'rgba(124,195,138,0.4)' },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepDot: { width: 28, height: 28, borderRadius: 99, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 56, height: 56, borderRadius: 10, backgroundColor: '#1d1712', overflow: 'hidden' },
  sum: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  mapLink: { flexDirection: 'row', alignItems: 'center', gap: 6 }
});

