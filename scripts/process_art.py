#!/usr/bin/env python3
"""
WAR ZONE art pipeline
=====================
Takes the raw AI-generated sheets in /art-source (checkerboard baked into the
pixels, so no real transparency) and produces game-ready transparent WebP
sprites, gun skins, app icons and store graphics into /www and /resources.

    pip install pillow numpy scipy opencv-python
    python scripts/process_art.py              # everything
    python scripts/process_art.py chars guns   # only some steps

Steps: chars -> guns -> meta -> icons
Tune scripts/art/chars.py (erase polygons, hand anchors) or scripts/art/gunsave.py
(gun length, grip point, muzzle point) and re-run.
"""
import os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, "art")
WORK = os.path.join(HERE, "_work")
os.makedirs(WORK, exist_ok=True)
STEPS = {
    "chars": ["chars.py"],
    "guns":  ["guns2.py", "gunsave.py"],
    "meta":  ["make_meta.py"],
    "icons": ["icons.py"],
}
want = sys.argv[1:] or list(STEPS)
for step in want:
    for script in STEPS[step]:
        print(f"== {step}: {script}")
        subprocess.check_call([sys.executable, os.path.join(ART, script)], cwd=WORK)
print("done")
