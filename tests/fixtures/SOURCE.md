# Hand fixture

`linke-hand.jpg` is a resized copy of **Linke-hand.jpg** by Martin Thoma, dedicated to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

- Source: https://commons.wikimedia.org/wiki/File:Linke-hand.jpg
- Original: 2560×1920 photograph of a left hand, back of the hand up, fingers spread, on a white background.

`tests/make_hand_clip.py` places that still and a mirrored copy side by side on a white frame and writes `hand.y4m` (gitignored). The mirror is the same CC0 photograph, not a second person. Playwright points Chromium’s fake camera at that clip. The clip is generated locally; camera frames are never uploaded.

Seal shapes that the photograph cannot form (a fist, a pinch, a point, stacked hands) are covered by synthetic landmark arrays in `js/seals.js`, checked from the Playwright suite.
