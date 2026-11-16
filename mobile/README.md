# Triada — mobile app (Android & iPhone)

React Native app built with Expo (SDK 58, Expo Router). It talks to the same Django API as the website, so products,
prices, accounts and orders are shared: customers can use the website, the app, or both.

**What's in it:** home, shop with categories and search, product pages (colour, belt size, name embroidery),
cart with promo codes, phone sign-in with an SMS code (one account per number), checkout with "pin my location"
for the courier, card payment through the bank's page, order tracking and "My orders". Georgian headings use the
same Mtavruli fonts as the website (`assets/fonts`, made by `scripts/build-mtavruli.py`). Product pictures are
real photos when uploaded in the admin, otherwise the illustrations rendered by `scripts/render-art.mjs`.

## Run it during development

```sh
cd mobile
npm install
echo "EXPO_PUBLIC_API_URL=http://192.168.1.20:5173" > .env   # your computer's address on the Wi-Fi (npm run dev in the project root)
npx expo start                                               # scan the QR code with Expo Go
```

## Build the app

Builds run on Expo's servers (no Xcode or Android Studio needed). One-time: `npm i -g eas-cli && eas login && eas init`.
Set the shop's real address in `eas.json` (`EXPO_PUBLIC_API_URL`) first.

| What | Command | Result |
|---|---|---|
| Android file for your website | `eas build -p android --profile apk` | `.apk` — upload it to the site, e.g. `public/download/triada.apk`, and set `CONFIG.app.apk` in `src/data.js` |
| Google Play | `eas build -p android --profile production` then `eas submit -p android` | `.aab` for the Play Console (Google developer account, one-time $25) |
| iPhone / iPad (App Store) | `eas build -p ios --profile production` then `eas submit -p ios` | Apple Developer Program ($99/year); Apple reviews the app |

iPhones can only install apps from the App Store — an iPhone app can't be offered as a download on the website.
Until the App Store version exists, iPhone customers can add the website to their home screen (see `/app`).

After publishing, put the store links in `src/data.js` → `CONFIG.app` (`android`, `ios`, `apk`): the website's
"get the app" offer and the `/app` page pick them up automatically.

## What the Android build contains

Checked on a real release build (`npx expo prebuild -p android && cd android && ./gradlew assembleRelease`):

- **≈ 50 MB APK** for phones (ARM 64- and 32-bit). Google Play builds (.aab) are split per phone, ≈ 25 MB to download.
- **Permissions:** location (only when the customer taps "pin my location"), internet, vibration, network state.
  Unneeded ones that libraries add are removed in `app.json` → `android.blockedPermissions`.
- Package `ge.triada.app`, minimum Android 7.

A local build like the one above is signed with Android's **debug key** — fine for testing on your own phone,
never for customers (updates must be signed with the same key forever). For the file customers download, use
`eas build -p android --profile apk`: Expo creates and keeps the real signing key.

## Keep in mind

- Change `version` in `app.json` for every store release.
- The Android signing key is created and stored by Expo (EAS). Don't lose access to that Expo account — app updates
  must be signed with the same key.
- Checks before a build: `npx expo-doctor`, `npx expo lint`, `npx expo export --platform android --platform ios`.
