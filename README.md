# Sealcraft

A one-screen spell game. You form seals with both hands in front of the webcam, chain two or three of them, and cast at a wave of foes before they reach your ward. The hand tracker is MediaPipe, running in the browser.

Camera frames and landmarks stay on the device. Nothing is uploaded, recorded, or stored, and there is no analytics. The hand-landmarker weights are downloaded once from Google’s MediaPipe host; that download is the model, not the camera.

The 3D lane is a valley with a dusk sky and fog. The player-facing site is static files. There is no build step. Paths are relative, so the same files work at the root of a server and under a GitHub Pages subpath such as `/handplay/`. Playwright is a dev dependency, used only to re-run the tests.

## Play

From this directory:

```bash
python3 -m http.server 8080
```

Open http://localhost:8080.

- **Start camera** needs a user gesture and a secure page (`https` or `localhost`).
- **Practice seals** shows the twelve seals, with a picture and a key for each. Form one, or press its key, and it checks off.
- **Play with keys** starts a round with no camera. Press `1`–`0`, `-`, or `=`, or click a seal along the bottom.

`file://` will not do. Browsers block both ES modules and the camera there.

### Seals

| Key | Seal | Shape |
| --- | --- | --- |
| 1 | Chuột (Rat) | Index and middle up, the other hand grips them from above |
| 2 | Trâu (Ox) | Hands crossed sideways, one index pointing up |
| 3 | Hổ (Tiger) | Both index and middle fingers up together |
| 4 | Thỏ (Hare) | Index fingers point opposite ways, one above the other |
| 5 | Rồng (Dragon) | Fingers layered, pinkies down together |
| 6 | Rắn (Snake) | Hands clasped, fingers interlaced |
| 7 | Ngựa (Horse) | Index fingertips meet in a peak |
| 8 | Dê (Ram) | One hand's index and middle up, the other wraps them |
| 9 | Khỉ (Monkey) | Both hands flat, one laid on the other |
| 0 | Gà (Bird) | Fingertips meet in a peak, palms apart |
| - | Chó (Dog) | A loose fist with the other hand flat on top |
| = | Heo (Boar) | Hands point down, curled fingertips touching |

These are the twelve zodiac seals. A seal has to hold for a few frames above a confidence line before it locks, so a flicker does not enter the chain. The same pose locks once; drop it and form it again to repeat it. Each seal needs both hands. The live seal shows as its picture, with a confidence meter.

### Spells

| Spell | Recipe | Effect |
| --- | --- | --- |
| Ember Lance | Hổ · Rắn | A fire bolt into the lead foe |
| Storm Arc | Gà · Rồng · Ngựa | Lightning through every foe |
| Aegis Shell | Chó · Trâu | Catches the next foe that reaches the ward |
| Gale Rush | Khỉ · Thỏ | Shoves the wave back and nicks every foe |

A seal counts from 60%, and spell strength follows the average match of the seals in the recipe.

The recipes are drawn across the top of the battle. The chain you are building is the row of names under the meter. It clears after a few seconds, or when a spell fires. Foes walk in from the right. Three reach the ward and the round is over. Score is 10 for each foe removed.

## Tests

The test generates a short clip from a CC0 hand photograph (the photo and a mirror of it, side by side), then launches headless Chromium with that file as the webcam.

```bash
npm install
npm test
```

`npm test` runs `tests/make_hand_clip.py` (needs ffmpeg) and then Playwright. The browser is system Chrome (`CHROME_BIN` overrides the path). Flags: `--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream`, `--use-file-for-fake-video-capture`.

What it checks:

- every seal classifies from synthetic landmarks, a slightly shifted Rat still reads as Rat, and one hand alone does not lock
- two open hands, open hands held close, two fists held apart, and open hands stacked do not lock a seal
- the four spell recipes match, and a lone seal does not cast
- a mouse click and the `6` key cast Ember Lance, and the foe’s health drops
- practice lists all twelve seals
- the hand model loads (GPU, or CPU if GPU init fails)
- both hands are detected from the fake camera, and that open-hand photograph does not lock a seal
- permission denied, no camera, an insecure page, and a failed model download each show a message and the key fallback

The photograph is one open hand. Poses it cannot form are covered by the synthetic landmark checks in `tests/play.spec.js`. `window.__game.snapshot()` exposes phase, delegate, both hands, the live seal, confidence, the chain, commits, score, lives, and enemy health. `placeEnemy` drops a foe that does not change the damage rule.

## Architecture

One canvas draws the ward, the foes, the spell effects, the seal meter, the recipes, and a mirrored webcam inset with both skeletons. DOM is the start, error, practice, and game-over screens, because `getUserMedia` needs a real button.

| File | Role |
| --- | --- |
| `index.html`, `css/styles.css` | Shell and the screens |
| `js/main.js` | Loop, screens, keys, seal pads, `window.__game` |
| `js/camera.js` | `getUserMedia` and friendly failures |
| `js/hand.js` | MediaPipe Tasks Vision `HandLandmarker` 0.10.21 from jsDelivr, two hands, GPU then CPU, One Euro on both skeletons |
| `js/euro.js` | One Euro filter |
| `js/seals.js` | Seal rules, spell recipes, synthetic hands for tests |
| `js/game.js` | Chain, spells, waves, lives |
| `js/render.js` | Canvas drawing |
| `js/audio.js` | Short synthesized sounds, no assets |

Detection runs in `requestAnimationFrame` via `detectForVideo`. Each camera frame is copied to a canvas first, and both the tracker and the preview use that copy, so the skeletons stay on the hands when inference is slower than the camera. The preview is mirrored. X in the tracker is not: classification uses distances, so left and right do not need a mirror. Landmarks are smoothed with a One Euro filter per axis so the overlay does not jitter, without adding a frame of delay on a held pose.

Lives start at 3. A foe that reaches the ward costs one, unless Aegis Shell is up, in which case that foe is broken instead.

## Fixture credit

The test photograph is a resized copy of [Linke-hand.jpg](https://commons.wikimedia.org/wiki/File:Linke-hand.jpg) by Martin Thoma, CC0. The clip composites it with a mirror of itself. See `tests/fixtures/SOURCE.md`.
