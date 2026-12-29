# WearCircle on Android

There are three steps. The first one is done, and each one builds on the one before.

| | What people get | Work | When |
| --- | --- | --- | --- |
| **Installable website (PWA)** | An icon on the home screen, no browser bar | Done in S4.5 | Now |
| **(a) Trusted Web Activity (TWA)** | The same website, from the Play Store | About a day, plus the waiting time of Google | After launch |
| **(b) Expo / React Native** | A real Android app | Weeks | When the website is not enough: notifications, a better camera, sharing from the gallery |

Checked against the official pages in December 2026. Commands and store rules change, so look at the links before starting.

## Now: the installable website

- Chrome on Android offers it on the home page from the second visit ("Keep WearCircle on your phone"). It is also in the menu of Chrome.
- On an iPhone: Share → Add to Home Screen. Apple gives websites no way to ask.
- The settings are in `apps/web/pwa.config.ts`. The service worker keeps the files of the app and small photos of clothes. It never keeps answers of the API.
- It only works over `https` (or on `localhost`), and not with `pnpm dev`. To try it: `pnpm --filter web build`, then `pnpm --filter web preview`. The preview runs on another port, so set `WEB_ORIGIN` in `apps/api/.env` to that address while you try it, or the page says "We could not reach WearCircle".

## (a) Play Store with a Trusted Web Activity

[Bubblewrap](https://developer.chrome.com/docs/android/trusted-web-activity/quick-start) makes a small Android app that opens our website in full screen. Updates of the website need no new version in the store.

**Before you start:** the website on its own domain, Node 18 or newer, and JDK 17 exactly. Bubblewrap offers to download the JDK and the Android SDK.

1. Make the app. Choose a package name such as `in.wearcircle.app`; it can never be changed.

   ```powershell
   npm i -g @bubblewrap/cli
   bubblewrap validate --url=https://<domain>/app
   bubblewrap init --manifest=https://<domain>/manifest.webmanifest
   bubblewrap build
   ```

   This gives `app-release-bundle.aab` for the store and `app-release-signed.apk` for your own phone.

2. **Keep the signing key safe.** `init` creates a key file with two passwords. Never commit them. Put a copy in your password manager: without the key you cannot update the app.

3. Prove that the website and the app belong together. Create `apps/web/public/.well-known/assetlinks.json`:

   ```json
   [
     {
       "relation": ["delegate_permission/common.handle_all_urls"],
       "target": {
         "namespace": "android_app",
         "package_name": "in.wearcircle.app",
         "sha256_cert_fingerprints": ["<fingerprint>"]
       }
     }
   ]
   ```

   Google signs the app again before it reaches phones, so use the fingerprint of the **app signing key** in Play Console, and add the one of your own key as well for testing. If the file is wrong, the app still works but shows a browser bar at the top.

4. In Play Console:
   - A personal account made after 13 November 2023 first needs a closed test with [at least 12 testers for 14 days in a row](https://support.google.com/googleplay/android-developer/answer/14151465). Start this early.
   - Apps with accounts need [a way to delete the account in the app, and a web page for it](https://support.google.com/googleplay/android-developer/answer/13327111). Both come from S4.6.
   - Fill in the Data safety form: photos, email address, and that photos are analysed by OpenAI.

## (b) A real app with Expo

Start this only when people ask for something the website cannot do.

- **What stays:** the whole API, and `packages/shared` with its types, schemas and rules.
- **What is new:** every screen. React Native has no HTML, so the components of `apps/web` do not carry over.
- **Start:** `apps/mobile` in this repo, made with `pnpm create expo-app`. Sign-in comes from [`@clerk/expo`](https://clerk.com/docs/quickstarts/expo), and the Android package name has to be added in the Clerk dashboard.
- **Uploads:** the same signed upload from the phone to Cloudinary. Photos never pass through the API.
- It can replace the TWA in the store if it uses the same package name and the same signing key.
