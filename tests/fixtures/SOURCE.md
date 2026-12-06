# Hand fixture

`linke-hand.jpg` is a resized copy of **Linke-hand.jpg** by Martin Thoma, dedicated to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

- Source: https://commons.wikimedia.org/wiki/File:Linke-hand.jpg
- Original: 2560×1920 photograph of a left hand, palm side down, fingers spread, on a white background.

`tests/make_hand_clip.py` pans this still across a white frame and writes `hand.y4m` (gitignored). Playwright points Chromium’s fake camera at that clip. The clip is generated locally; camera frames are never uploaded.
