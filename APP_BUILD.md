# CareBite Android app: step by step

The app is a real installed Android app (Capacitor). All screens and photos are inside the app, so it opens fast. It talks to your CareBite server over HTTPS for orders, AI chat, payments and push. **No keys or secrets are inside the app.**

## What you need once
1. **A server with HTTPS** running `backend/` (example: Render, Railway, a VPS). Use a disk that is not wiped on restart for `carebite.db` and `public/assets/meals/uploads/`.
2. On the server set the keys in `backend/.env` (see `.env.example`): `JWT_SECRET`, `ADMIN_PASSWORD`, `AI_API_KEY`, Razorpay, Firebase (admin), SMS.
3. A **GitHub account** (free) OR a PC with Android Studio. The GitHub way needs no Android Studio.

## Way 1: build in the cloud with GitHub (easiest)
1. Create a new private GitHub repository and upload the whole `carebite` folder (keep `.github` and `android-wrapper` inside).
2. Repo > Settings > Secrets and variables > Actions > **Variables** > New: `API_URL` = `https://your-domain.com` (no slash at the end).
3. Optional, for push notifications: Firebase console > Project settings > add an Android app with package name `com.carebite.app` > download `google-services.json` > convert to base64 > add as **Secret** `GOOGLE_SERVICES_JSON`.
4. Actions tab > **Build Android app** > Run workflow. In about 8 minutes download **CareBite-debug-apk** from the run page, copy it to your phone and install. This one is for testing.

## Way 2: build on your PC
1. Install Node 20, JDK 17 and Android Studio.
2. In `android-wrapper`: `npm install`
3. Windows: `set API_URL=https://your-domain.com` then `npm run sync` (Mac/Linux: `API_URL=https://your-domain.com npm run sync`)
4. `npm run open` opens Android Studio. Build > Build APK(s).

## Play Store version
1. Make a Google Play developer account (one-time fee). New personal accounts must run a closed test with about 12 testers for 14 days before they can publish. Check the current Play rules.
2. Create a signing key once (keep it safe, never lose it): `keytool -genkey -v -keystore carebite.keystore -alias carebite -keyalg RSA -keysize 2048 -validity 10000`
3. Add GitHub Secrets: `KEYSTORE_BASE64` (base64 of the file), `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`. Run the workflow with **release = true** and download **CareBite-release-aab**. Upload that file to Play Console.
4. Play Console forms you must fill: app content (privacy policy URL = `https://your-domain.com/privacy.html`), Data safety, Health apps declaration, content rating, target audience, account deletion (the app has Profile > Delete my account), store listing text, screenshots (phone), icon `public/assets/icon-512.png`, feature graphic 1024x500.
5. Increase `versionCode` in `android-wrapper/android/app/build.gradle` for every new upload.

## Things to test on a real phone before launch
- Sign up, login, logout. Home, meal photos, ad video plays with sound when opened.
- AI Meal Helper, then the Speak button (uses the phone's speech dialog) and Voice order.
- Place a Cash on delivery order and a Razorpay payment (UPI apps, cards). If UPI apps do not open from the payment screen, tell me: the fix is the native Razorpay plugin.
- Location permission on the address screen. Notification permission, then a push when the kitchen accepts the order.
- Hardware Back button moves back one screen and leaves the app on Home.
- Delete my account with a test user.

## Honest status
This project was generated and synced here, but **I could not build or run the APK** (no Android SDK in my environment). The web side, server and the app-style cross-origin mode were tested. The native parts (speech, push, back button, splash, permissions) are written but untested on a phone.
