import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Chip, Field, H, ProductCard, T, useGrid } from '../../components/ui';
import { useLang } from '../../lib/i18n';
import { useShop } from '../../lib/shop';
import { C } from '../../lib/theme';

export default function Shop() {
  const { t, L } = useLang();
  const { products, config } = useShop();
  const params = useLocalSearchParams();
  const [cat, setCat] = useState(params.cat || '');
  const [query, setQuery] = useState('');
  const [seenParam, setSeenParam] = useState(params.cat);
  if (params.cat !== seenParam) { setSeenParam(params.cat); setCat(params.cat || ''); }
  const insets = useSafeAreaInsets();
  const { columns, cardWidth: cardW } = useGrid();

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products
      .filter(p => !cat || p.cat === cat)
      .filter(p => !q || [p.name?.ka, p.name?.en].some(n => n?.toLowerCase().includes(q)))
      .sort((a, b) => b.pop - a.pop);
  }, [products, cat, query]);

  return (
    <FlatList
      style={{ backgroundColor: C.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: 40, gap: 12 }}
      columnWrapperStyle={{ gap: 12 }}
      key={columns} // FlatList needs a remount when the column count changes (rotation)
      numColumns={columns}
      data={list}
      keyExtractor={p => p.id}
      renderItem={({ item }) => <ProductCard p={item} width={cardW} />}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={(
        <View style={{ gap: 14, marginBottom: 4 }}>
          <H size={28}>{t('tab_shop')}</H>
          <Field placeholder={t('search')} value={query} onChangeText={setQuery} returnKeyType="search" clearButtonMode="while-editing" accessibilityLabel={t('search')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            <Chip label={t('all')} active={!cat} onPress={() => setCat('')} />
            {(config.categories || []).map(c => <Chip key={c.id} label={L(c)} active={cat === c.id} onPress={() => setCat(c.id)} />)}
          </ScrollView>
        </View>
      )}
      ListEmptyComponent={<T muted style={st.empty}>{t('no_results')}</T>}
    />
  );
}

const st = StyleSheet.create({ empty: { textAlign: 'center', paddingVertical: 40 } });
