import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '../../components/Icon';
import { Button, Caps, Card, H, Price, T } from '../../components/ui';
import { api } from '../../lib/api';
import { formatPhone, useAuth } from '../../lib/auth';
import { SITE } from '../../lib/config';
import { useLang } from '../../lib/i18n';
import { productImage, useShop } from '../../lib/shop';
import { C, R, STATUS_COLORS } from '../../lib/theme';

function LanguageRow() {
  const { t, lang, setLang } = useLang();
  return (
    <View style={st.langRow}>
      <Icon name="globe" size={20} color={C.muted} />
      <T style={{ flex: 1 }}>{t('language')}</T>
      {[['ka', 'ქართული'], ['en', 'English']].map(([k, label]) => (
        <Pressable key={k} onPress={() => setLang(k)} style={[st.langBtn, lang === k && { backgroundColor: C.ink }]} accessibilityState={{ selected: lang === k }}>
          <T bold size={13} color={lang === k ? '#0b0908' : C.ink2}>{label}</T>
        </Pressable>
      ))}
    </View>
  );
}

export default function Account() {
  const { t, L, lang } = useLang();
  const { customer, loading, signOut } = useAuth();
  const { byId, wish } = useShop();
  const insets = useSafeAreaInsets();
  const [orders, setOrders] = useState(null);

  useFocusEffect(useCallback(() => {
    if (customer) api.myOrders().then(r => setOrders(r.orders)).catch(() => setOrders(o => o || []));
  }, [customer]));

  const links = (
    <Card style={{ gap: 4, paddingVertical: 8 }}>
      <LanguageRow />
      {[['website', '/'], ['terms', '/terms'], ['privacy', '/privacy']].map(([key, path]) => (
        <Pressable key={key} onPress={() => Linking.openURL(`${SITE}${path}`)} style={st.linkRow}>
          <T style={{ flex: 1 }}>{t(key)}</T><Icon name="arrow" size={16} color={C.muted} />
        </Pressable>
      ))}
    </Card>
  );

  const saved = wish.map(byId).filter(Boolean);
  const savedCard = saved.length ? (
    <Card>
      <H size={18}>{t('saved')} ({saved.length})</H>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {saved.map(p => (
          <Pressable key={p.id} onPress={() => router.push(`/product/${p.id}`)} style={st.savedItem} accessibilityLabel={L(p.name)}>
            <View style={st.savedThumb}><Image source={productImage(p, p.colors[0])} style={StyleSheet.absoluteFill} contentFit="contain" /></View>
            <T size={12} numberOfLines={2}>{L(p.name)}</T>
            <Price value={p.price} size={16} />
          </Pressable>
        ))}
      </ScrollView>
    </Card>
  ) : null;

  if (loading) return <View style={st.center}><ActivityIndicator color={C.gold} /></View>;

  if (!customer) {
    return (
      <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: insets.top + 24, padding: 16, gap: 16 }}>
        <View style={st.signedOut}>
          <View style={st.badge}><Icon name="user" size={28} color={C.gold} /></View>
          <H size={24}>{t('acc_title')}</H>
          <T muted style={{ textAlign: 'center' }}>{t('acc_signed_out')}</T>
          <Button title={t('sign_in')} icon="phone" onPress={() => router.push('/signin')} />
        </View>
        {savedCard}
        {links}
      </ScrollView>
    );
  }

  const date = iso => new Date(iso).toLocaleDateString(lang === 'ka' ? 'ka-GE' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: insets.top + 16, padding: 16, gap: 16, paddingBottom: 40 }}>
      <View style={{ gap: 6 }}>
        <Caps>{t('acc_title')}</Caps>
        <H size={28}>{t('acc_hello', customer.firstName)}</H>
        <T muted>{formatPhone(customer.phone)}</T>
      </View>

      <Card>
        <H size={18}>{t('acc_orders')}</H>
        {orders === null ? <ActivityIndicator color={C.gold} /> : !orders.length ? <T muted>{t('acc_no_orders')}</T> : orders.map(o => {
          const first = o.items[0];
          const p = first && byId(first.productId);
          return (
            <Pressable key={o.number} onPress={() => router.push({ pathname: '/order/[number]', params: { number: o.number } })} style={st.order}>
              <View style={st.thumb}>{p ? <Image source={productImage(p, first.color)} style={StyleSheet.absoluteFill} contentFit="contain" /> : null}</View>
              <View style={{ flex: 1, gap: 3 }}>
                <T bold size={14}>{o.number}</T>
                <T muted size={12}>{date(o.createdAt)} · {t('acc_items', o.items.reduce((n, i) => n + i.qty, 0))}</T>
                <View style={[st.status, { borderColor: STATUS_COLORS[o.status] }]}><Caps size={10.5} spacing={0.4} color={STATUS_COLORS[o.status]}>{t(`status_${o.status}`)}</Caps></View>
              </View>
              <Price value={o.total} size={19} />
            </Pressable>
          );
        })}
      </Card>

      {savedCard}
      {links}
      <Button title={t('acc_signout')} icon="logout" variant="outline" onPress={signOut} />
    </ScrollView>
  );
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  signedOut: { alignItems: 'center', gap: 12, padding: 24, borderRadius: R.lg, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line },
  badge: { width: 64, height: 64, borderRadius: 99, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(214,179,123,0.08)', borderWidth: 1, borderColor: 'rgba(214,179,123,0.3)' },
  order: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line },
  thumb: { width: 56, height: 56, borderRadius: 10, backgroundColor: '#1d1712', overflow: 'hidden' },
  status: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99, borderWidth: 1 },
  langRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  langBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, borderWidth: 1, borderColor: C.line2 },
  savedItem: { width: 120, gap: 4 },
  savedThumb: { width: 120, height: 120, borderRadius: 12, backgroundColor: '#1d1712', overflow: 'hidden' },
  linkRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.line }
});
