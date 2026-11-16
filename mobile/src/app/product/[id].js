import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Share, StyleSheet, Switch, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from '../../components/Icon';
import Reviews from '../../components/Reviews';
import { Stars } from '../../components/Stars';
import { Alert, Button, Caps, Field, H, Price, Stepper, Swatches, T, useGrid } from '../../components/ui';
import { useLang } from '../../lib/i18n';
import { SITE } from '../../lib/config';
import { productImage, useShop } from '../../lib/shop';
import { C, R } from '../../lib/theme';

export default function Product() {
  const { id } = useLocalSearchParams();
  const { t, L } = useLang();
  const { byId, config, add, status, wish, toggleWish } = useShop();
  const insets = useSafeAreaInsets();
  const { wide } = useGrid();
  const { width: screenW } = useWindowDimensions();
  const p = byId(id);
  const [color, setColor] = useState(null);
  const [size, setSize] = useState(null);
  const [engrave, setEngrave] = useState(false);
  const [text, setText] = useState('');
  const [qty, setQty] = useState(1);
  const [error, setError] = useState('');
  const [added, setAdded] = useState(false);

  if (!p) {
    return (
      <View style={st.center}>
        <Stack.Screen options={{ title: '' }} />
        {status === 'loading' ? <ActivityIndicator color={C.gold} /> : <T muted>{t('no_results')}</T>}
      </View>
    );
  }

  const chosen = color || p.colors[0];
  const engraving = engrave ? text.trim() : '';
  const unit = p.price + (engraving && !p.personalIncluded ? config.engravingFee : 0);

  const addToCart = () => {
    if (p.sizes && !size) { setError(t('choose_size')); return; }
    add({ id: p.id, color: chosen, size: p.sizes ? size : null, text: engraving, qty });
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setAdded(true);
    setError('');
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={{ title: L(p.name), headerRight: () => (
        <Pressable hitSlop={10} accessibilityRole="button" accessibilityLabel={t('share')}
          onPress={() => Share.share({ message: `${L(p.name)} — ${SITE}/product/${p.id}`, url: `${SITE}/product/${p.id}` }).catch(() => {})}>
          <Icon name="share" size={22} />
        </Pressable>
      ) }} />
      <ScrollView contentContainerStyle={[{ paddingBottom: 120 }, wide && st.wideRow]}>
        {/* explicit square on phones: Android's layout engine shrinks aspect-ratio boxes that have margins */}
        <View style={[st.media, wide ? st.wideMedia : { width: screenW - 32, height: screenW - 32 }]}>
          <Image source={productImage(p, chosen)} style={StyleSheet.absoluteFill} contentFit="contain" transition={250} accessibilityLabel={L(p.name)} />
        </View>

        <View style={[st.body, wide && { flex: 1, paddingTop: 16 }]}>
          <View style={[st.row, { alignItems: 'flex-start' }]}>
            <H size={26} style={{ flex: 1 }}>{L(p.name)}</H>
            <Pressable onPress={() => toggleWish(p.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('saved')}
              accessibilityState={{ selected: wish.includes(p.id) }} style={[st.heart, wish.includes(p.id) && { borderColor: C.gold }]}>
              <Icon name="heart" size={20} color={wish.includes(p.id) ? C.gold : C.ink} />
            </Pressable>
          </View>
          {p.rating?.count > 0 ? (
            <View style={st.row}><Stars value={p.rating.avg} size={15} /><T size={13} color={C.ink2}>{p.rating.avg.toFixed(1)} · {t('rev_count', p.rating.count)}</T></View>
          ) : null}
          <Price value={unit} size={30} />
          {p.short ? <T muted>{L(p.short)}</T> : null}

          <View style={st.opt}>
            <Caps size={12} color={C.ink2} spacing={0.5}>{t('color')}: <Caps size={12} color={C.ink} spacing={0.5}>{L(config.colors[chosen]) || chosen}</Caps></Caps>
            <Swatches colors={p.colors} active={chosen} onPick={setColor} />
          </View>

          {p.sizes ? (
            <View style={st.opt}>
              <Caps size={12} color={C.ink2} spacing={0.5}>{t('size')}{size ? `: ${t('size_cm', size)}` : ''}</Caps>
              <View style={st.sizes}>
                {config.beltSizes.map(n => (
                  <Pressable key={n} onPress={() => { setSize(n); setError(''); }} accessibilityRole="button" accessibilityState={{ selected: size === n }}
                    style={[st.size, size === n && { backgroundColor: C.ink, borderColor: C.ink }]}>
                    <T bold size={14} color={size === n ? '#0b0908' : C.ink}>{n}</T>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {p.personal ? (
            <View style={st.opt}>
              <View style={st.row}>
                <View style={{ flex: 1 }}>
                  <Caps size={12} color={C.ink2} spacing={0.5}>{t('engraving')}</Caps>
                  <T size={13} color={C.gold}>{p.personalIncluded ? t('engraving_included') : t('engraving_fee', config.engravingFee)}</T>
                </View>
                <Switch value={engrave} onValueChange={setEngrave} trackColor={{ true: C.gold3, false: C.surface3 }} thumbColor={engrave ? C.gold2 : C.ink2} />
              </View>
              {engrave ? (
                <Field value={text} onChangeText={v => setText(v.slice(0, config.maxEngraving))} placeholder={t('engraving_ph')}
                  autoCapitalize="characters" maxLength={config.maxEngraving} accessibilityLabel={t('engraving')} />
              ) : null}
            </View>
          ) : null}

          {p.details?.ka?.length ? (
            <View style={st.opt}>
              <Caps size={12} color={C.ink2} spacing={0.5}>{t('details')}</Caps>
              {L(p.details).map((d, i) => <T key={i} muted size={14}>•  {d}</T>)}
            </View>
          ) : null}
          <Reviews productId={p.id} />
          {p.care ? (
            <View style={st.opt}>
              <Caps size={12} color={C.ink2} spacing={0.5}>{t('care')}</Caps>
              <T muted size={14}>{L(p.care)}</T>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View style={[st.buy, { paddingBottom: insets.bottom + 12 }]}>
        {error ? <Alert>{error}</Alert> : null}
        {added ? (
          <Pressable onPress={() => router.navigate('/cart')} style={st.added} accessibilityRole="button">
            <Icon name="check" size={18} color={C.ok} />
            <T bold size={14} color={C.ok} style={{ flex: 1 }}>{t('added')}</T>
            <Caps size={12.5} color={C.ink}>{t('tab_cart')} →</Caps>
          </Pressable>
        ) : null}
        <View style={st.row}>
          <Stepper value={qty} onChange={v => setQty(Math.max(1, Math.min(99, v)))} />
          <Button title={t('add_to_cart')} icon="bag" onPress={addToCart} style={{ flex: 1 }} />
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  media: { aspectRatio: 1, margin: 16, borderRadius: R.lg, backgroundColor: '#1d1712', borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  body: { paddingHorizontal: 20, gap: 12 },
  wideRow: { flexDirection: 'row', alignItems: 'flex-start' },
  wideMedia: { width: '48%' },
  opt: { gap: 12, paddingTop: 18, marginTop: 6, borderTopWidth: 1, borderTopColor: C.line },
  sizes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  size: { width: 62, height: 44, borderRadius: 12, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heart: { width: 44, height: 44, borderRadius: 99, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center' },
  buy: { position: 'absolute', left: 0, right: 0, bottom: 0, gap: 10, paddingHorizontal: 16, paddingTop: 12, backgroundColor: 'rgba(11,9,8,0.96)', borderTopWidth: 1, borderTopColor: C.line },
  added: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: 'rgba(124,195,138,0.08)', borderWidth: 1, borderColor: 'rgba(124,195,138,0.3)' }
});
