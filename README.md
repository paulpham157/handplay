# Sealcraft

A one-screen spell game. You form seals with both hands in front of the webcam, chain two or three of them, and cast at a wave of foes before they reach your ward. The hand tracker is MediaPipe, running in the browser.

Camera frames and landmarks stay on the device. Nothing is uploaded, recorded, or stored, and there is no analytics. The hand-landmarker weights are downloaded once from Google’s MediaPipe host; that download is the model, not the camera.

The player-facing site is static files. There is no build step. Paths are relative, so the same files work at the root of a server and under a GitHub Pages subpath such as `/handplay/`. Playwright is a dev dependency, used only to re-run the tests.

## Play

From this directory:

```bash
python3 -m http.server 8080
```

Open http://localhost:8080.

- **Start camera** needs a user gesture and a secure page (`https` or `localhost`).
- **Practice seals** shows the six seals, with a diagram and a key for each. Form one, or press its key, and it checks off.
- **Play with keys** starts a round with no camera. Press `1`–`6` or click a seal along the bottom.

`file://` will not do. Browsers block both ES modules and the camera there.

### Seals

| Key | Seal | Shape |
| --- | --- | --- |
| 1 | Stag | Both hands open, held apart |
| 2 | Serpent | Point with the index finger |
| 3 | Crane | Both open hands brought together |
| 4 | Ox | Both hands closed into fists |
| 5 | Hare | Pinch the thumb to the index |
| 6 | Hawk | Open hands, one above the other |

Letters `Q W E R A S` are the same six seals. A seal has to hold for a few frames above a confidence line before it locks, so a flicker does not enter the chain. The same pose locks once; drop it and form it again to repeat it. Serpent, Hare, and Ox still read from one hand when the other is hidden. The name and a confidence meter stay on screen.

### Spells

| Spell | Recipe | Effect |
| --- | --- | --- |
| Ember Lance | Stag · Serpent | A fire bolt into the lead foe |
| Storm Arc | Hare · Hawk · Stag | Lightning through every foe |
| Aegis Shell | Crane · Ox | Catches the next foe that reaches the ward |
| Gale Rush | Ox · Hare | Shoves the wave back and nicks every foe |

The recipes are drawn across the top of the battle. The chain you are building is the row of names under the meter. It clears after a few seconds, or when a spell fires. Foes walk in from the right. Three reach the ward and the round is over. Score is 10 for each foe removed.

## Tests

The test generates a short clip from a CC0 hand photograph (the photo and a mirror of it, side by side), then launches headless Chromium with that file as the webcam.

```bash
npm install
npm test
```

`npm test` runs `tests/make_hand_clip.py` (needs ffmpeg) and then Playwright. The browser is system Chrome (`CHROME_BIN` overrides the path). Flags: `--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream`, `--use-file-for-fake-video-capture`.

What it checks:

- every seal classifies from synthetic landmarks, including one-hand Serpent, Hare, and Ox, and a slightly shifted Stag
- the four spell recipes match, and a lone seal does not cast
- a mouse click and the `2` key cast Ember Lance, and the foe’s health drops
- practice lists all six seals
- the hand model loads (GPU, or CPU if GPU init fails)
- both hands are detected from the fake camera and a seal locks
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
