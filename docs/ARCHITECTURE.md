# Architecture

Plain scripts, no bundler, everything hangs off one global `WZ` object. Load order (see `index.html`):

`art-meta -> config -> core -> sprites -> fx -> game -> ui -> main`

| File | Responsibility |
|------|----------------|
| `config.js` | `WZ.CONFIG`, `WEAPONS`, `SKINS`, `CHARACTERS`, `UPGRADES`, `MISSIONS`. Pure data. |
| `core.js` | helpers, `WZ.store` (localStorage, never throws), `normalizeUser` (save migration), `hashPw`, `WZ.settings`, `WZ.sfx` (Web Audio), `WZ.haptic`, `WZ.toast` |
| `sprites.js` | `WZ.assets` (loader), `WZ.fighter` (body+gun+hands compositing & muzzle geometry), `WZ.zombie` (procedural sprite baking) |
| `fx.js` | `WZ.fx`: particles (blood drops, mist, gibs), ground decal canvas, casings, damage text, muzzle flash |
| `game.js` | `WZ.game`: input, update loop, spawning, bullets, collision, HUD, render |
| `ui.js` | `WZ.ui`: all DOM screens. Event delegation via `data-act` (the Content-Security-Policy forbids inline `onclick`) |
| `main.js` | boot, wake lock, Capacitor back-button / app-state hooks |

## Coordinate system

The world is CSS pixels of the game section. Everything is scaled by `S = screenHeight / 900` (clamped 0.5-1.3), so speeds,
sizes and distances feel identical on a phone and a 4K monitor. Entities have a **feet position** `(x, y)`; the body is drawn
above it. Blood particles carry `(x, y=ground, z=height)` so they fly in an arc and stain the floor where they land.

## Frame loop (`game.js`)

`requestAnimationFrame` -> `update(dt)` (input -> player -> aim -> reload -> shoot -> bullets -> zombies -> pickups -> fx -> wave logic)
-> `render()` (background, decals, pickups, depth-sorted actors, tracers, particles, muzzle flash, vignette, crosshair).
`dt` is capped at 50 ms so a hiccup never teleports enemies. The loop stops entirely while paused.

## Save data (`localStorage`, key `WARZONE_USERS_V4`)

```js
{ id, pw (sha256), coins, xp, level, score, bestScore, wave, kills,
  character, weapon, ownedCharacters[], ownedWeapons[],
  skin: { pistol: "pistol_std", ... }, ownedSkins[],
  upgrades: { iron_heart: 3, ... }, missionIndex, missionProgress, daily: { last, streak } }
```
`normalizeUser()` fills missing fields, so old saves keep working when you add features.

## Balance knobs (all in `config.js`)

`ECONOMY` (coins per wave/kill, drop rates), each weapon's stats, character multipliers, upgrade `base` price (cost = base x 1.55^level),
`MAX_ZOMBIES`. Zombie stats are in `ZSTAT` at the top of the zombie section in `game.js`.

> **Economy warning:** the original prices (Rifle 1,000 / SMG 10,000 / Shotgun 100,000) with only 3-4 coins per wave mean
> a rifle takes ~300 waves. If you want players to progress, raise `coinPerKill` (try 1-2) or `waveCoinsMin/Max`.

## Multiplayer

`server/server.js` is a relay prototype. The client is intentionally not connected (`FEATURES.multiplayer = false`).
Before enabling online play: add server-side hit/kill validation, authentication, room lifecycle and reconnection.
