# How the admin panel is protected

## The problem this fixes

The admin console was originally gated only by `CONFIG.ADMIN_IDS` - a list of usernames
(`NITIN`, `NAMAN`, `LOVEKESH`). Because the game has **no server**, "logging in" only means
picking a username and password that gets saved in that browser's own `localStorage`. There
is nothing tying a username to a real person, so **anyone, on any device, who registers an
account with one of those names becomes admin** - this was a real bug, not something
specific to your account.

Two independent fixes now exist. You need both.

## Fix 1 - the admin panel does not exist in the real app (this is the one that matters)

`npm run build:release` (which `npm run android` and `npm run ios` call automatically) flips
`CONFIG.BUILD` from `"dev"` to `"release"` in the copy that gets shipped (`dist/`). When
`BUILD !== "dev"`, `isAdmin()` in `www/js/ui.js` always returns `false` - the admin button
never renders and every admin action is refused, no matter what a player names their account.

**This means: as long as you build with `npm run android` / `npm run ios` (not by manually
copying `www/` into the native project), no real player will ever see an admin panel.**
Confirm it any time with:
```bash
npm run build:release
grep BUILD: dist/js/config.js        # must print:  BUILD: "release",
```

## Fix 2 - a real passcode for YOUR OWN testing (`npm run dev` / opening `index.html`)

While you're developing, `BUILD` stays `"dev"`, so admin is reachable again - but now it also
needs a secret passcode, not just a recognizable username. By default `ADMIN_PASSCODE_HASH` in
`www/js/config.js` is empty, which means **admin is locked even for NITIN/NAMAN/LOVEKESH** until
you set it.

### To unlock it for yourself
1. Open the game in a browser (`npm run dev`), open DevTools console (F12).
2. Run: `await WZ.sha256("pick-your-own-secret-phrase")`
3. Copy the long hex string it prints.
4. Paste it into `www/js/config.js`:
   ```js
   ADMIN_PASSCODE_HASH: "<paste the hex string here>",
   ```
5. Reload, log in as NITIN (or NAMAN/LOVEKESH), click ADMIN - it will now ask for the passcode
   before opening the panel. Enter the phrase from step 2 (not the hash).

The phrase itself is never written to disk - only its one-way SHA-256 hash is, so reading
`config.js` doesn't reveal it.

### Important honesty note
This game ships its **entire source code inside the app** (there's no server to hide it
behind). A determined person could extract the installed app, find `ADMIN_PASSCODE_HASH`,
and try to crack a weak phrase offline. That is why Fix 1 is the one that actually matters -
**the admin code is entirely removed from anything you publish**, so there is nothing to
crack in the real app. Fix 2 only exists to stop someone from casually guessing a username
while you're testing locally; it is not meant to protect a feature you intend to ship.

If you ever want admin-style tools (granting coins, resetting a player) in the *live* game,
that requires a real backend server that checks a password you control, not anything that
lives in the client. That is a larger project than this game currently has (see
`docs/ARCHITECTURE.md` -> Multiplayer).
