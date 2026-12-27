# Build for Android / Google Play

Works on Windows, macOS or Linux. You need **Node 18+**, **Android Studio** (includes the SDK and a JDK).

> These steps were prepared without network access, so the Android project itself
> (`/android`) is generated on *your* machine by `cap add android`. Run `npx cap doctor`
> if anything looks off and follow its hints - Capacitor versions move quickly.

## 1. One-time setup

```bash
npm install
# edit capacitor.config.json  ->  "appId": "com.yourstudio.warzone"   (final! cannot change after release)
npm run assets            # icons + adaptive icon + splash for every density (from /resources)
npm run cap:add:android   # creates /android
```

## 2. Landscape + fullscreen (do this once after `cap add android`)

`android/app/src/main/AndroidManifest.xml` - on the `<activity ...>` tag add / change:

```xml
android:screenOrientation="sensorLandscape"
android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode|navigation"
```

Immersive mode (hides the navigation bar). Replace `MainActivity` with:

```java
package com.yourstudio.warzone;

import android.os.Bundle;
import android.view.View;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        hideSystemBars();
    }
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }
    private void hideSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.hide(WindowInsetsCompat.Type.systemBars());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }
}
```
(Use your real package name on the first line.) In `res/values/styles.xml` set
`<item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>` so the game draws behind notches - the HUD already respects safe-area insets.

## 3. Build & test on a phone

```bash
npm run android        # = build:release + cap sync + open Android Studio
```
In Android Studio: plug in a phone with USB debugging (or start an emulator) and press ▶.

Test list: rotate, background the app (game must auto-pause), back button, play 10 min (no heat / lag), kill the app and reopen (progress kept).

## 4. Signing key (keep it safe - losing it locks you out of updates)

```bash
keytool -genkey -v -keystore warzone-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias warzone
```
Back the `.jks` file and its passwords up in two places. Never commit it (`.gitignore` already excludes it).
Use **Play App Signing** (default): Google holds the real signing key, you only keep the *upload* key.

In `android/app/build.gradle` raise `versionCode` (integer, +1 every upload) and `versionName` ("1.0.0").

## 5. Build the release bundle

Android Studio: **Build ▸ Generate Signed App Bundle / APK ▸ Android App Bundle**, pick your keystore, choose **release**.
Or CLI (after adding a `signingConfigs.release` block):

```bash
cd android && ./gradlew bundleRelease
# -> android/app/build/outputs/bundle/release/app-release.aab
```
Google Play needs the **.aab**. Use an **.apk** only for sending test builds to friends.

## 6. Play Console

1. Create a developer account (one-time fee) and verify identity.
2. **Create app** -> name "WAR ZONE", Game, Free.
3. Fill the listing from `store/google-play-listing.md`, upload graphics from `store/graphics/` and screenshots.
4. **App content**: privacy policy URL, ads = No, data safety (see `store/data-safety-and-age-rating.md`), content rating questionnaire, target audience (13+ / 18+ - **not** "children").
5. Upload the `.aab` to **Internal testing** first, then **Closed testing**. New personal developer accounts must run a closed test with a minimum number of testers for a minimum number of days before production access - check the current numbers in Play Console.
6. Promote to **Production**.

The target API level Google requires rises every year: in Play Console read the warning on the upload page and, if needed,
bump `targetSdkVersion` in `android/variables.gradle` (Capacitor upgrades usually do this for you).
