# Slice

A one-screen fruit game. The blade is your index fingertip, tracked in the browser with MediaPipe. Fruit (and the occasional bomb) arc up from the bottom of the screen. A fast swipe cuts a fruit into halves, sprays juice, and scores a point. Several fruit in one swipe count as a combo. Slicing a bomb, or letting three fruit fall, costs a life. On game over, click restart or hold an open palm for about a second.

Camera frames and landmarks stay on the device. Nothing is uploaded, recorded, or stored, and there is no analytics.

The player-facing site is static files. There is no build step. Playwright is a dev dependency, used only to re-run the fake-camera test.

## Run locally

From this directory:

```bash
python3 -m http.server 8080
```

Open http://localhost:8080 and choose **Start camera** (the camera needs a user gesture, and a secure page). **Play with mouse** works without a camera: move the pointer through the fruit.

`file://` will not do. Browsers block both ES modules and the camera there.

## Tests

The test generates a short clip from a CC0 hand photograph, then launches headless Chromium with that file as the webcam.

```bash
npm install
npm test
```

`npm test` runs `tests/make_hand_clip.py` (needs ffmpeg) and then Playwright. The browser is system Chrome (`CHROME_BIN` overrides the path). Flags: `--use-fake-ui-for-media-stream`, `--use-fake-device-for-media-stream`, `--use-file-for-fake-video-capture`.

What it checks:

- the hand model loads (GPU, or CPU if GPU init fails)
- a hand is detected and the smoothed index fingertip moves the blade
- a fruit on that path gets sliced
- permission denied, no camera, an insecure page, and a failed model download each show a message and a mouse fallback
- mouse mode can slice

`window.__game.snapshot()` exposes phase, delegate, landmarks, blade position, score, and `slicedCount` for the test. `placeFruit` drops a target without changing the slice rule.

## Architecture

One canvas draws the world, the blade trail, and a mirrored webcam inset with the hand skeleton. DOM is only the start, error, and game-over screens, because `getUserMedia` needs a real button.

| File | Role |
| --- | --- |
| `index.html`, `css/styles.css` | Shell and the screens |
| `js/main.js` | Loop, screens, mouse/touch, `window.__game` |
| `js/camera.js` | `getUserMedia` and friendly failures |
| `js/hand.js` | MediaPipe Tasks Vision `HandLandmarker` from jsDelivr, GPU then CPU, One Euro filter, mirrored fingertip, open-palm test |
| `js/euro.js` | One Euro filter |
| `js/game.js` | Tosses, segment slice tests, combo, lives |
| `js/render.js` | Canvas drawing |
| `js/audio.js` | Short synthesized sounds, no assets |

Detection runs in `requestAnimationFrame` via `detectForVideo`. Each camera frame is copied to a canvas first, and both the tracker and the preview use that copy, so the skeleton stays on the hand even when inference is slower than the camera. A slice is a fast segment between two consecutive smoothed fingertip points, so a swipe cannot skip a fruit by jumping over it. X is mirrored: moving your hand right moves the blade right. The inset preview is mirrored the same way.

Lives start at 3. Every third fruit that leaves the bottom costs one. A sliced bomb costs one immediately. Fallen bombs do not.

## Fixture credit

The test photograph is a resized copy of [Linke-hand.jpg](https://commons.wikimedia.org/wiki/File:Linke-hand.jpg) by Martin Thoma, CC0. See `tests/fixtures/SOURCE.md`.
