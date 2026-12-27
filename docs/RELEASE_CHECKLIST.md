# Release checklist

Tick every box before you press "Submit".

## Legal / content (do this FIRST - it can block the whole release)
- [ ] **Character likeness.** The Cowboy (brown duster, hat, beard, dual holsters, revolver) is very close to Arthur Morgan from *Red Dead Redemption 2*,
      and the other three also follow familiar action-game archetypes. Stores remove apps for look-alike characters (Google Play
      "Impersonation / IP" policy, Apple guideline 5.2). Before launch change the silhouette or details (hat, hair, beard, coat colour,
      gun belt) or commission your own artwork. You do not need to change the code - only the PNGs in `art-source/` and re-run `npm run art`.
- [ ] You own or have the rights to all images. The source PNGs look AI-generated (they carried a generator watermark). Keep the
      original prompts / generation records and check the generator's terms allow **commercial** use. Both stores are adding rules
      about AI-generated content - read the current policy pages.
- [ ] Gun designs are fictional (Glock / M4 / MP5 / AWM-style shapes are real-world firearms; no logos or trademarks are visible - keep it that way).
- [ ] Privacy policy filled in and hosted at a public URL (`store/privacy-policy.md`).
- [ ] Age rating questionnaires answered honestly: cartoon/fantasy violence with blood -> expect **Teen / PEGI 12-16 / 12+ or 17+ on iOS** depending on the questionnaire. Keep the blood OFF/LOW/HIGH setting.

## Build
- [ ] `capacitor.config.json` -> real `appId` (reverse-domain you control) and `appName`.
- [ ] `npm run build:release` (or `npm run android` / `npm run ios`, they call it). Open `dist/js/config.js` and confirm `BUILD: "release"`.
- [ ] Admin button is not visible when registering as NITIN / NAMAN / LOVEKESH on the release build (it is hard-removed from the code in release builds - see `docs/ADMIN_SECURITY.md`).
- [ ] `npm run assets` was run after you last changed `resources/*` (icons + splash in the native projects).
- [ ] `versionCode`/`versionName` (Android) and Build/Version (iOS) raised.
- [ ] Signed with your upload key / distribution certificate; keystore backed up in 2 places.

## Device testing (real phones, not just the emulator)
- [ ] Low-end Android (2-3 GB RAM): steady 30+ fps in wave 8+ with blood HIGH. If not, default `settings.blood` to 1 in `core.js`.
- [ ] Rotate, lock screen, incoming call, switch apps -> game auto-pauses, resumes correctly.
- [ ] Hardware back button: closes modal -> pauses game -> minimizes on home.
- [ ] Notch / punch-hole phones: HUD not covered. iPad + iPhone SE small screen.
- [ ] Airplane mode: everything works offline.
- [ ] Kill the app, reopen: login and progress persisted. Uninstall/reinstall: progress is gone (local saves) - mention in FAQ / consider cloud saves later.
- [ ] Sound on/off, volume, vibration on/off, blood off.
- [ ] Buy each character / weapon / skin, equip, play, check the gun is in the hand for every combination.

## Store pages
- [ ] Title, short + full description (`store/`), category **Action**, contact e-mail, website (optional).
- [ ] Icon 512x512 (`store/graphics/play-store-icon-512.png`), Feature graphic 1024x500 (`store/graphics/feature-graphic-1024x500.png`).
- [ ] Screenshots from the **real device** (drafts are in `store/screenshots/`, 1920x1080).
- [ ] Data safety = "No data collected / shared", Ads = No, In-app purchases = **No** (coins are earned in game only).
      If you later add ads or real-money purchases: update policy, forms, and add an age gate / parental consent flow.
- [ ] Target audience 13+ (do **not** select "children" - that triggers Families policy).

## After launch
- [ ] Watch crash reports (Play Console Android vitals / Xcode Organizer).
- [ ] Reply to reviews; ship fixes with a new version code.
