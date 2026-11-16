import { Image } from 'expo-image';
import { Link, router } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Logo from '../../components/Logo';
import { Alert, Button, Caps, H, ProductCard, SectionHead, T, useGrid } from '../../components/ui';
import { absolute } from '../../lib/config';
import { useLang } from '../../lib/i18n';
import { useShop } from '../../lib/shop';
import { C, R } from '../../lib/theme';

export default function Home() {
  const { t, L } = useLang();
  const { products, config, status, reload } = useShop();
  const insets = useSafeAreaInsets();
  const { columns, cardWidth: cardW } = useGrid();
  const top = [...products].sort((a, b) => b.pop - a.pop).slice(0, columns * 3);
  const [line1, line2] = t('hero_title').split('\n');
  const fromPrice = cat => {
    const prices = products.filter(p => p.cat === cat).map(p => p.price);
    return prices.length ? Math.min(...prices) : null;
  };

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: 40 }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={reload} tintColor={C.gold} />}>
      <View style={st.brand}>
        <Logo size={34} />
        <View>
          <H size={22} style={{ lineHeight: 26 }}>ტრიადა</H>
          <Caps size={9} spacing={3} color={C.muted}>TRIAD · GEORGIA</Caps>
        </View>
      </View>

      {status === 'cached' && <View style={{ paddingHorizontal: 16, marginBottom: 12 }}><Alert>{t('offline')}</Alert></View>}

      <View style={st.hero}>
        <Caps>{t('hero_eyebrow')}</Caps>
        <H size={32} style={{ lineHeight: 40 }}>{line1}{'\n'}<H size={32} color={C.gold}>{line2}</H></H>
        <T muted size={15.5}>{t('hero_sub')}</T>
        <Button title={t('hero_cta')} icon="arrow" onPress={() => router.navigate('/shop')} style={{ alignSelf: 'flex-start', marginTop: 6 }} />
      </View>

      <View style={st.section}>
        <SectionHead title={t('categories')} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }} style={{ marginHorizontal: -16 }}>
          {(config.categories || []).map(c => (
            <Link key={c.id} href={{ pathname: '/shop', params: { cat: c.id } }} asChild>
              <Pressable style={st.cat} accessibilityLabel={L(c)}>
                <Image source={{ uri: absolute(`/art/cat-${c.id}.webp`) }} style={st.catArt} contentFit="contain" />
                <Caps size={12.5} color={C.ink} spacing={0.4}>{L(c)}</Caps>
                {fromPrice(c.id) != null && <T size={12} color={C.gold}>{t('from', fromPrice(c.id))}</T>}
              </Pressable>
            </Link>
          ))}
        </ScrollView>
      </View>

      <View style={st.section}>
        <SectionHead eyebrow={t('bestsellers')} title={t('bestsellers')} action={t('see_all')} href="/shop" />
        <View style={st.grid}>{top.map(p => <ProductCard key={p.id} p={p} width={cardW} />)}</View>
      </View>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 10 },
  hero: { margin: 16, padding: 24, gap: 14, borderRadius: R.lg, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line },
  section: { paddingHorizontal: 16, marginTop: 22 },
  cat: { width: 150, padding: 12, gap: 4, borderRadius: R.md, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line },
  catArt: { width: '100%', aspectRatio: 1, marginBottom: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }
});
