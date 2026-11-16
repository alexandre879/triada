import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AuthProvider } from '../lib/auth';
import { LangProvider } from '../lib/i18n';
import { ShopProvider } from '../lib/shop';
import WishlistSync from '../lib/wishlistSync';
import { C, F, FONT_FILES } from '../lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [loaded, error] = useFonts(FONT_FILES);
  useEffect(() => { if (loaded || error) SplashScreen.hideAsync().catch(() => {}); }, [loaded, error]);
  if (!loaded && !error) return null;

  return (
    <LangProvider>
      <ShopProvider>
        <AuthProvider>
          <StatusBar style="light" />
          <WishlistSync />
          <Stack screenOptions={{
            headerStyle: { backgroundColor: C.bg }, headerTintColor: C.ink, headerShadowVisible: false,
            headerTitleStyle: { fontFamily: F.caps, fontSize: 15 }, headerBackButtonDisplayMode: 'minimal',
            contentStyle: { backgroundColor: C.bg }
          }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="signin" options={{ presentation: 'modal', headerShown: false }} />
          </Stack>
        </AuthProvider>
      </ShopProvider>
    </LangProvider>
  );
}
