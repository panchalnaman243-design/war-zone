# Build for iOS / App Store

**You need a Mac** with Xcode (free) and an **Apple Developer Program** membership (paid, yearly).
There is no way to build or upload an iOS app from Windows/Linux - if you don't own a Mac, use a
cloud Mac service (MacinCloud, etc.) or a CI service with macOS runners.

## 1. One-time setup (on the Mac)

```bash
npm install
# edit capacitor.config.json -> "appId": "com.yourstudio.warzone"  (must match the App ID you create in Apple's portal)
npm run assets
npm run cap:add:ios        # creates /ios  (needs CocoaPods: sudo gem install cocoapods)
npm run ios                # build:release + cap sync + opens Xcode
```

## 2. Xcode settings

Select the **App** target:

- **Signing & Capabilities**: choose your Team, keep "Automatically manage signing".
- **General ▸ Deployment Info**: iPhone + iPad, iOS 14+ (or whatever Capacitor's minimum is), **Orientation: Landscape Left + Landscape Right only**.
- **General ▸ Status Bar**: tick "Hide status bar", tick "Requires full screen".
- `Info.plist`: add `UIViewControllerBasedStatusBarAppearance = NO` and `UIStatusBarHidden = YES` if they are missing.
- **Version** = `1.0.0`, **Build** = `1` (raise the build number for every upload).
- Home-indicator: the HUD already uses `env(safe-area-inset-*)`.

Run on a real iPhone (Product ▸ Destination) and repeat the test list from `BUILD_ANDROID.md`.
Haptics use the Capacitor Haptics plugin (iOS Safari/WKWebView has no `navigator.vibrate`).

## 3. Upload

1. In App Store Connect create the app (bundle ID = your `appId`).
2. Xcode: **Product ▸ Archive** -> **Distribute App ▸ App Store Connect ▸ Upload**.
3. In App Store Connect: wait for processing, add the build to **TestFlight**, test with a few people.
4. Fill the listing from `store/app-store-listing.md`, screenshots (see sizes below), privacy policy URL,
   **App Privacy** = "Data Not Collected", age-rating questionnaire, then **Submit for Review**.

Screenshot sizes change with new devices - App Store Connect always shows the currently required sizes.
Take them from the Xcode simulator (Cmd+S) with the largest iPhone and the largest iPad.

## Common rejection reasons for games like this

- **Guideline 4.2 / minimum functionality**: fine, this is a full game. Do not ship a screen that says "coming soon" for a *core* feature - only the ONLINE button does, and it is a secondary feature.
- **Guideline 5.1.1 / privacy policy** missing or not reachable.
- **Guideline 1.2 / violence**: zombie violence is fine, keep the blood setting available (it is in Settings) and answer the age-rating questions honestly.
- **Intellectual property (5.2)**: characters that look like famous game / movie characters can be rejected. See the note in `RELEASE_CHECKLIST.md`.
