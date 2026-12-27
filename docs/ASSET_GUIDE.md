# Asset guide - art, guns, skins, characters

## How the character + gun system works

Each character is 3 layers, all drawn at the same position (see `sprites.js -> drawFighter`):

1. `<id>_body.webp`  - character with the original gun **removed**
2. the **gun skin** (rotated to the aim direction, pivoting around the character's hand anchor)
3. `<id>_hands.webp` - just the gloved hands, drawn over the gun so fingers wrap around the grip

`<id>_full.webp` (character with the original gun) is used only for shop cards.

Anchors live in `www/js/art-meta.js` (auto-generated, but you may edit by hand):

```js
characters.civilian = { w, h, pivotX, feetY, anchor: [x, y] }   // pixels inside the sprite
guns.rifle_std      = { w, h, len, grip: [fx, fy], muzzle: [fx, fy] }   // fx/fy = 0..1 of the image
```
- `anchor` - where the hand holds the gun. Moving it moves every gun on that character.
- `grip`   - the point of the gun that sits in the hand. Increase `fx` = hand slides toward the muzzle.
- `muzzle` - where bullets and muzzle flash appear.
- `len`    - on-screen gun length (character-art pixels). Bigger = bigger gun.

Tip: `www/index.html` + the console: `WZ.ART.guns.rifle_std.grip = [0.3, 0.5]` changes it live, then reload art-meta.js when happy.

## Add a new gun skin (5 minutes)

1. Save a transparent PNG/WebP, **muzzle pointing right**, tightly cropped, ~300-500 px long, as `www/assets/guns/pistol_neon.webp`.
2. `www/js/art-meta.js` - add to `guns`:
   ```js
   "pistol_neon": { "w": 140, "h": 95, "len": 100, "grip": [0.2, 0.4], "muzzle": [1.0, 0.22] }
   ```
   (`w`,`h` = image pixel size).
3. `www/js/config.js` - add to `WZ.SKINS`:
   ```js
   pistol_neon: { weapon: "pistol", name: "NEON", price: 2000, rarity: "epic" },
   ```
Done - it appears in the shop under GUN SKINS -> PISTOL.

## Add a new weapon

1. Add its stats to `WZ.WEAPONS` (+ `WZ.WEAPON_ORDER`) in `config.js`.
2. Add a `<weapon>_std` skin (required - it is the default) as above.
3. Add a sound in `core.js -> Sfx.shot` (otherwise it falls back to the pistol sound).

## Add a new character

1. Put the raw PNG in `art-source/`. Run it through the pipeline (below) or make your own:
   `<id>_body.webp`, `<id>_hands.webp`, `<id>_full.webp` with the same crop, gun removed from body.
2. `art-meta.js` -> `characters.<id>` (`w,h,pivotX,feetY,anchor`).
3. `config.js` -> `WZ.CHARACTERS.<id>` and `WZ.CHARACTER_ORDER`.

## The art pipeline (`npm run art`)

Your PNGs had the transparency checkerboard **baked into the pixels** (alpha was 255 everywhere), so they
cannot be used directly. `scripts/process_art.py` removes it and builds every asset:

```bash
pip install pillow numpy scipy opencv-python
python scripts/process_art.py            # all steps
python scripts/process_art.py guns meta  # only some
```
| Step | Script | What it does |
|------|--------|--------------|
| chars | `art/chars.py` | removes checkerboard, erases the baked gun (polygons per character; Soldier's rifle is inpainted), cuts the glove layer, writes webp + anchors |
| guns | `art/guns2.py`, `art/gunsave.py` | cuts each gun from the sheet, removes rack pieces, flips to face right, makes graphite "Standard" recolors, sets grip/muzzle |
| meta | `art/make_meta.py` | writes `www/js/art-meta.js` |
| icons | `art/icons.py` | app icon, adaptive icon layers, splash, Play Store feature graphic |

**Known cosmetic limits of the current art** (worth fixing when you get artist time):
- A few 2-3 px leftovers of the display rack on the Shotgun, MP5 and Sniper cutouts.
- The Soldier's original rifle stock is kept as tactical gear on his shoulder (his rifle was in front of his chest and face and cannot be removed cleanly from a flat image).
- Ideal fix: ask for the characters again **without** a gun and with the two hands posed as a fist, on a real transparent PNG. Then `chars.py` is not needed.

## Zombie sprites

Zombies are drawn procedurally (`sprites.js -> drawZombie`) into 8 walk frames per type, so there is no art to load.
To use your own art instead: in `WZ.zombie.frame()` return frames from your own images
(`type, variant, frameIndex` -> a canvas/image of size `WZ.zombie.W x WZ.zombie.H`, feet at `(PX, FY)`, facing right).

## Sound

All effects are synthesized in `core.js -> Sfx` (no files, tiny download). To use recorded audio: load `.ogg/.mp3`
with `fetch` + `decodeAudioData` and play them in `Sfx.shot/hit/...` instead. Keep files small (mobile store limits).

## Icons & splash

`resources/` holds `icon.png`, `icon-foreground.png`, `icon-background.png`, `splash.png`.
`npm run assets` (Capacitor Assets) turns them into every Android/iOS size. Replace them with your own artwork any time.
