import { CAMERA_COPY, classifyCameraError, openCamera, stopStream } from "./camera.js";
import { createAudio } from "./audio.js";
import { Game } from "./game.js?v=monsters1";
import { render } from "./render.js?v=monsters1";
import { WebGLRenderer } from "../vendor/three.module.js";
import { createBattleView } from "./battle3d.js";

const KEY_SEAL = {
  1: "rat",
  2: "ox",
  3: "tiger",
  4: "hare",
  5: "dragon",
  6: "snake",
  7: "horse",
  8: "ram",
  9: "monkey",
  0: "bird",
  "-": "dog",
  "=": "boar",
};

const canvas = document.querySelector("#view");
const ctx = canvas.getContext("2d", { alpha: true });
const battleCanvas = document.querySelector("#battle");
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
const practiceBar = document.querySelector("#practice-bar");
const practiceCamera = document.querySelector("#practice-camera");

const game = new Game();
const audio = createAudio();
let battle = null;
try {
  const renderer = new WebGLRenderer({ canvas: battleCanvas, antialias: false, alpha: true });
  battle = createBattleView(renderer);
} catch (error) {
  console.warn("[sealcraft] 3D lane unavailable", error);
  battle = null;
}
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
  if (battle) battle.resize(game.width, game.height, dpr);
}

function syncOverlay() {
  const field = game.phase === "playing" || game.phase === "practice";
  overlay.hidden = field;
  practiceBar.hidden = game.phase !== "practice";
  if (practiceCamera) practiceCamera.hidden = game.mode === "camera";
  menu.hidden = game.phase !== "menu";
  loading.hidden = game.phase !== "loading";
  errorScreen.hidden = game.phase !== "error";
  over.hidden = game.phase !== "gameover";
  if (game.phase === "loading") loadingText.textContent = game.loadingMessage;
  if (game.phase === "error" && game.error) {
    errorTitle.textContent = game.error.title;
    errorBody.textContent = game.error.body;
  }
  if (game.phase === "gameover") finalScore.textContent = String(game.score);
}

function stopCamera() {
  tracker?.close?.();
  tracker = null;
  stopStream(video);
}

async function bootCamera(dest) {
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
    if (dest === "practice") game.startPractice();
    else game.start();
    console.info(`[sealcraft] hand model ready (${tracker.delegate})`);
    syncOverlay();
  } finally {
    booting = false;
  }
}

function playWithKeys() {
  audio.unlock();
  stopCamera();
  game.modelLoaded = false;
  game.modelDelegate = null;
  game.mode = "keys";
  game.start();
  syncOverlay();
}

function startPractice() {
  audio.unlock();
  stopCamera();
  game.modelLoaded = false;
  game.modelDelegate = null;
  game.mode = "keys";
  game.startPractice();
  syncOverlay();
}

document.querySelector("#start-camera").addEventListener("click", () => {
  bootCamera("play");
});
document.querySelector("#retry-camera").addEventListener("click", () => {
  bootCamera("play");
});
document.querySelector("#play-keys").addEventListener("click", playWithKeys);
document.querySelector("#fallback-keys").addEventListener("click", playWithKeys);
document.querySelector("#practice").addEventListener("click", startPractice);
document.querySelector("#practice-camera").addEventListener("click", () => {
  bootCamera("practice");
});
document.querySelector("#practice-battle").addEventListener("click", () => {
  audio.unlock();
  game.start();
  syncOverlay();
});
document.querySelector("#practice-back").addEventListener("click", () => {
  stopCamera();
  game.phase = "menu";
  syncOverlay();
});
document.querySelector("#restart").addEventListener("click", () => {
  audio.unlock();
  game.restart();
  syncOverlay();
});

function pressSeal(id) {
  audio.unlock();
  game.inputSeal(id);
}

window.addEventListener("keydown", (event) => {
  if (event.repeat) return;
  if (event.key === "Enter" && game.phase === "gameover") {
    audio.unlock();
    game.restart();
    syncOverlay();
    return;
  }
  const id = KEY_SEAL[event.key.toLowerCase()];
  if (!id) return;
  if (game.phase !== "playing" && game.phase !== "practice") return;
  event.preventDefault();
  pressSeal(id);
});

window.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  if (game.phase !== "playing" && game.phase !== "practice") return;
  if (event.target.closest("button")) return;
  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const pad = (game.pads || []).find((item) => x >= item.x && y >= item.y && x <= item.x + item.w && y <= item.y + item.h);
  if (!pad) return;
  pressSeal(pad.id);
});

window.addEventListener("pointermove", (event) => {
  if (game.phase !== "playing" && game.phase !== "practice") {
    canvas.style.cursor = "default";
    return;
  }
  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const hot = (game.pads || []).some((item) => x >= item.x && y >= item.y && x <= item.x + item.w && y <= item.y + item.h);
  canvas.style.cursor = hot ? "pointer" : "default";
});

window.addEventListener("resize", resize);

window.__game = {
  snapshot: () => game.snapshot(),
  pads: () => game.pads.map((pad) => ({ id: pad.id, x: pad.x, y: pad.y, w: pad.w, h: pad.h })),
  placeEnemy: (x, y, opts) => game.placeEnemy(x, y, opts),
  clearEnemies: () => game.clearEnemies(),
  setSpawning: (on) => game.setSpawning(on),
  pressSeal: (id) => game.inputSeal(id),
  laneFoes: () => (battle ? battle.foes() : []),
  hands: () =>
    game.hands.map((hand) => ({
      handedness: hand.handedness,
      landmarks: hand.landmarks.map((point) => ({
        x: Math.round(point.x * 1000) / 1000,
        y: Math.round(point.y * 1000) / 1000,
      })),
    })),
};

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  let vision = null;
  let preview = null;
  if (tracker && game.mode === "camera" && grabFrame()) {
    preview = frameGrab;
    try {
      vision = tracker.detect(frameGrab, now);
    } catch (error) {
      console.warn("[sealcraft] detect failed", error);
      vision = { detected: false, handCount: 0, hands: [], frameWidth: 0, frameHeight: 0 };
    }
  }

  const events = game.update(dt, now, vision);
  for (const event of events) audio.play(event);
  const lane = game.phase === "playing" || game.phase === "gameover";
  if (battle && lane) battle.draw(game);
  render(ctx, game, preview, { lane3d: Boolean(battle) && lane });
  if (game.phase !== "playing") syncOverlay();
  else if (!overlay.hidden || !practiceBar.hidden) syncOverlay();
  requestAnimationFrame(frame);
}

resize();
syncOverlay();
requestAnimationFrame(frame);
