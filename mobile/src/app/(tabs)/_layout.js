import { Tabs } from 'expo-router';
import Icon from '../../components/Icon';
import { useLang } from '../../lib/i18n';
import { useShop } from '../../lib/shop';
import { C, F } from '../../lib/theme';

function TabIcon({ name, color }) {
  return <Icon name={name} color={color} size={23} />;
}

export default function TabsLayout() {
  const { t } = useLang();
  const { count } = useShop();
  return (
    <Tabs screenOptions={{
      headerShown: false, tabBarActiveTintColor: C.gold, tabBarInactiveTintColor: C.muted,
      tabBarStyle: { backgroundColor: C.bg, borderTopColor: C.line }, tabBarLabelStyle: { fontFamily: F.caps, fontSize: 10.5, letterSpacing: 0.4 },
      sceneStyle: { backgroundColor: C.bg }
    }}>
      <Tabs.Screen name="index" options={{ title: t('tab_home'), tabBarIcon: ({ color }) => <TabIcon name="home" color={color} /> }} />
      <Tabs.Screen name="shop" options={{ title: t('tab_shop'), tabBarIcon: ({ color }) => <TabIcon name="shop" color={color} /> }} />
      <Tabs.Screen name="cart" options={{ title: t('tab_cart'), tabBarIcon: ({ color }) => <TabIcon name="bag" color={color} />, tabBarBadge: count || undefined,
        tabBarBadgeStyle: { backgroundColor: C.gold, color: '#0b0908', fontSize: 11 } }} />
      <Tabs.Screen name="account" options={{ title: t('tab_account'), tabBarIcon: ({ color }) => <TabIcon name="user" color={color} /> }} />
    </Tabs>
  );
}
