import { CAMERA_COPY, classifyCameraError, openCamera, stopStream } from "./camera.js";
import { createAudio } from "./audio.js";
import { Game } from "./game.js";
import { render } from "./render.js";

const canvas = document.querySelector("#view");
const ctx = canvas.getContext("2d", { alpha: false });
const video = document.querySelector("#camera");
const overlay = document.querySelector("#overlay");
const menu = document.querySelector("#screen-menu");
const loading = document.querySelector("#screen-loading");
const loadingText = document.querySelector("#loading-text");
const errorScreen = document.querySelector("#screen-error");
const errorTitle = document.querySelector("#error-title");
const errorBody = document.querySelector("#error-body");
const over = document.querySelector("#screen-over");
const finalScore = document.querySelector("#final-score");
const palmHint = document.querySelector("#palm-hint");
const palmFill = document.querySelector("#palm-fill");

const game = new Game();
const audio = createAudio();
const frameGrab = document.createElement("canvas");
const frameGrabCtx = frameGrab.getContext("2d", { alpha: false });
let tracker = null;
let booting = false;
let last = performance.now();

function grabFrame() {
  if (video.readyState < 2 || !video.videoWidth) return false;
  if (frameGrab.width !== video.videoWidth || frameGrab.height !== video.videoHeight) {
    frameGrab.width = video.videoWidth;
    frameGrab.height = video.videoHeight;
  }
  frameGrabCtx.drawImage(video, 0, 0, frameGrab.width, frameGrab.height);
  return true;
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  game.width = window.innerWidth;
  game.height = window.innerHeight;
  canvas.width = Math.round(game.width * dpr);
  canvas.height = Math.round(game.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function syncOverlay() {
  overlay.hidden = game.phase === "playing";
  menu.hidden = game.phase !== "menu";
  loading.hidden = game.phase !== "loading";
  errorScreen.hidden = game.phase !== "error";
  over.hidden = game.phase !== "gameover";
  if (game.phase === "loading") loadingText.textContent = game.loadingMessage;
  if (game.phase === "error" && game.error) {
    errorTitle.textContent = game.error.title;
    errorBody.textContent = game.error.body;
  }
  if (game.phase === "gameover") {
    finalScore.textContent = String(game.score);
    const camera = game.mode === "camera";
    palmHint.hidden = !camera;
    palmFill.parentElement.hidden = !camera;
    palmFill.style.width = `${Math.min(100, game.palmHoldMs / 10)}%`;
  }
}

function stopCamera() {
  tracker?.close?.();
  tracker = null;
  stopStream(video);
}

async function bootCamera() {
  if (booting) return;
  booting = true;
  audio.unlock();
  try {
    if (!window.isSecureContext) {
      const copy = CAMERA_COPY.insecure;
      game.setError("insecure", copy.title, copy.body);
      syncOverlay();
      return;
    }

    stopCamera();
    game.setLoading("Opening the camera…");
    syncOverlay();

    try {
      await openCamera(video);
    } catch (error) {
      const kind = classifyCameraError(error);
      const copy = CAMERA_COPY[kind];
      game.setError(kind, copy.title, copy.body);
      syncOverlay();
      return;
    }

    game.setLoading("Loading the hand model…");
    syncOverlay();

    try {
      const hand = await import("./hand.js");
      tracker = await hand.createHandTracker();
    } catch (error) {
      stopCamera();
      const copy = CAMERA_COPY.model;
      game.setError("model", copy.title, copy.body);
      syncOverlay();
      return;
    }

    game.modelLoaded = true;
    game.modelDelegate = tracker.delegate;
    game.mode = "camera";
    game.start();
    console.info(`[slice] hand model ready (${tracker.delegate})`);
    syncOverlay();
  } finally {
    booting = false;
  }
}

function playWithMouse() {
  audio.unlock();
  stopCamera();
  game.modelLoaded = false;
  game.modelDelegate = null;
  game.mode = "mouse";
  game.start();
  syncOverlay();
}

document.querySelector("#start-camera").addEventListener("click", () => {
  bootCamera();
});
document.querySelector("#retry-camera").addEventListener("click", () => {
  bootCamera();
});
document.querySelector("#play-mouse").addEventListener("click", playWithMouse);
document.querySelector("#fallback-mouse").addEventListener("click", playWithMouse);
document.querySelector("#restart").addEventListener("click", () => {
  audio.unlock();
  game.restart();
  syncOverlay();
});

window.addEventListener("pointermove", (event) => {
  if (game.mode !== "mouse" || game.phase !== "playing") return;
  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  if (x < -40 || y < -40 || x > rect.width + 40 || y > rect.height + 40) {
    game.clearPointer();
    return;
  }
  game.pointerMove(x, y, performance.now());
});

window.addEventListener("pointerdown", (event) => {
  if (game.phase !== "gameover") return;
  if (event.target.closest("button")) return;
  audio.unlock();
  game.restart();
  syncOverlay();
});

window.addEventListener("resize", resize);

window.__game = {
  snapshot: () => game.snapshot(),
  placeFruit: (x, y, opts) => game.placeFruit(x, y, opts),
  trace: () => game.trace.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y), speed: Math.round(p.speed) })),
  landmarks: () => (game.rawLandmarks || []).map((p) => ({ x: p.x, y: p.y })),
  placeBomb: (x, y, opts) => game.placeFruit(x, y, { ...opts, bomb: true }),
  setSpawning: (on) => game.setSpawning(on),
  pointerMove: (x, y, t) => game.pointerMove(x, y, t),
  restart: () => {
    game.restart();
    syncOverlay();
  },
};

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  let hand = null;
  let preview = null;
  if (tracker && game.mode === "camera" && grabFrame()) {
    preview = frameGrab;
    try {
      hand = tracker.detect(frameGrab, now);
    } catch (error) {
      console.warn("[slice] detect failed", error);
      hand = { detected: false, landmarkCount: 0, landmarks: null, fingertip: null, palmOpen: false };
    }
  }

  const events = game.update(dt, now, hand);
  for (const event of events) audio.play(event);
  render(ctx, game, preview);
  if (game.phase !== "playing") syncOverlay();
  else if (overlay.hidden === false) syncOverlay();
  requestAnimationFrame(frame);
}

resize();
syncOverlay();
requestAnimationFrame(frame);
