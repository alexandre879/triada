import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '../../components/Icon';
import { Button, Caps, Card, Field, H, Price, Stepper, T } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { useLang } from '../../lib/i18n';
import { couponMessage, useQuote } from '../../lib/quote';
import { productImage, useShop } from '../../lib/shop';
import { C, money, R } from '../../lib/theme';

export default function Cart() {
  const { t, L } = useLang();
  const { cart, byId, unitPrice, setQty, subtotal, config } = useShop();
  const { customer } = useAuth();
  const insets = useSafeAreaInsets();
  const [promo, setPromo] = useState('');
  const [coupon, setCoupon] = useState('');
  const quote = useQuote('tbilisi', coupon);
  const couponOk = !!(quote?.coupon && !quote.couponError);
  const totals = quote || { subtotal, discount: 0 };

  if (!cart.length) {
    return (
      <View style={[st.empty, { paddingTop: insets.top }]}>
        <Icon name="bag" size={44} color={C.gold} strokeWidth={1.3} />
        <H size={22}>{t('cart_empty')}</H>
        <T muted>{t('cart_empty_sub')}</T>
        <Button title={t('go_shop')} onPress={() => router.navigate('/shop')} />
      </View>
    );
  }

  const goCheckout = () => router.push(customer ? '/checkout' : { pathname: '/signin', params: { next: '/checkout', reason: 'order' } });
  const left = config.freeShipFrom > 0 ? config.freeShipFrom - (totals.subtotal - totals.discount) : 0;  // 0 = no free delivery

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, padding: 16, paddingBottom: 140, gap: 14 }} keyboardShouldPersistTaps="handled">
        <H size={28}>{t('cart_title')}</H>
        {cart.map(l => {
          const p = byId(l.id);
          if (!p) return null;
          return (
            <View key={l.key} style={st.line}>
              <Pressable onPress={() => router.push(`/product/${p.id}`)} style={st.thumb}>
                <Image source={productImage(p, l.color)} style={StyleSheet.absoluteFill} contentFit="contain" />
              </Pressable>
              <View style={{ flex: 1, gap: 4 }}>
                <Caps size={12.5} color={C.ink} spacing={0.3} numberOfLines={2}>{L(p.name)}</Caps>
                <T muted size={12.5}>{[L(config.colors[l.color]), l.size && t('size_cm', l.size), l.text && `„${l.text}“`].filter(Boolean).join(' · ')}</T>
                <View style={st.lineFoot}>
                  <Stepper value={l.qty} min={0} onChange={v => setQty(l.key, v)} />
                  <Price value={unitPrice(l) * l.qty} size={19} />
                </View>
              </View>
            </View>
          );
        })}

        <Card>
          {couponOk ? (
            <View style={st.row}>
              <Icon name="tag" size={18} color={C.ok} />
              <T size={14} color={C.ok} style={{ flex: 1 }}>{t('promo_applied', quote.coupon.code)}</T>
              <Pressable onPress={() => { setCoupon(''); setPromo(''); }} hitSlop={8}><Caps size={12} color={C.ink2}>{t('remove')}</Caps></Pressable>
            </View>
          ) : (
            <View style={[st.row, { alignItems: 'flex-end' }]}>
              <Field label={t('promo')} value={promo} onChangeText={setPromo} autoCapitalize="characters" style={{ flex: 1 }}
                error={coupon && quote ? couponMessage(t, quote) : ''} />
              <Button title={t('apply')} variant="outline" small onPress={() => setCoupon(promo.trim().toUpperCase())} disabled={!promo.trim()} style={{ marginBottom: coupon && quote?.couponError ? 26 : 7 }} />
            </View>
          )}
          <View style={st.sum}><T muted>{t('subtotal')}</T><T>{money(totals.subtotal)}</T></View>
          {totals.discount > 0 && <View style={st.sum}><T color={C.ok}>{t('discount')}</T><T color={C.ok}>−{money(totals.discount)}</T></View>}
          {left > 0 && <T size={13} color={C.gold}>{t('free_left', Math.round(left * 100) / 100)}</T>}
        </Card>
      </ScrollView>
      <View style={[st.bar, { paddingBottom: 12 }]}>
        <View><T muted size={12}>{t('subtotal')}</T><Price value={totals.subtotal - totals.discount} size={24} /></View>
        <Button title={t('checkout')} icon="arrow" onPress={goCheckout} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32, backgroundColor: C.bg },
  line: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: R.md, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line },
  thumb: { width: 84, height: 84, borderRadius: 12, backgroundColor: '#1d1712', overflow: 'hidden' },
  lineFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sum: { flexDirection: 'row', justifyContent: 'space-between' },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 16, paddingTop: 12,
    backgroundColor: 'rgba(11,9,8,0.96)', borderTopWidth: 1, borderTopColor: C.line }
});
