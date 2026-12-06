import { OneEuroFilter } from "./euro.js";

const VERSION = "0.10.21";
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

const FINGERS = [
  [4, 2],
  [8, 6],
  [12, 10],
  [16, 14],
  [20, 18],
];

function modelError(cause) {
  const error = new Error("The hand-tracking model could not be downloaded.");
  error.kind = "model";
  error.cause = cause;
  return error;
}

function withTimeout(promise, ms, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(modelError(new Error(`${label} timed out`))), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function palmOpen(landmarks) {
  const wrist = landmarks[0];
  let extended = 0;
  for (const [tip, pip] of FINGERS) {
    if (distance(landmarks[tip], wrist) > distance(landmarks[pip], wrist) * 1.12) {
      extended += 1;
    }
  }
  return extended >= 4;
}

async function createLandmarker(HandLandmarker, fileset, delegate) {
  return HandLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: MODEL,
      delegate,
    },
    runningMode: "VIDEO",
    numHands: 1,
    minHandDetectionConfidence: 0.35,
    minHandPresenceConfidence: 0.35,
    minTrackingConfidence: 0.35,
  });
}

export async function createHandTracker() {
  let FilesetResolver;
  let HandLandmarker;
  try {
    ({ FilesetResolver, HandLandmarker } = await import(`${CDN}/vision_bundle.mjs`));
  } catch (error) {
    throw modelError(error);
  }

  let fileset;
  try {
    fileset = await withTimeout(
      FilesetResolver.forVisionTasks(`${CDN}/wasm`),
      30000,
      "Wasm",
    );
  } catch (error) {
    throw modelError(error);
  }

  let delegate = "GPU";
  let landmarker;
  try {
    landmarker = await withTimeout(createLandmarker(HandLandmarker, fileset, "GPU"), 20000, "GPU");
  } catch (gpuError) {
    delegate = "CPU";
    try {
      landmarker = await withTimeout(
        createLandmarker(HandLandmarker, fileset, "CPU"),
        40000,
        "CPU",
      );
    } catch (cpuError) {
      throw modelError(cpuError.cause || gpuError);
    }
  }

  const filterX = new OneEuroFilter();
  const filterY = new OneEuroFilter();
  let lastTimestamp = -1;
  let lastSeen = 0;

  return {
    delegate,
    close() {
      landmarker.close?.();
    },
    detect(video, timeMs) {
      let timestamp = timeMs;
      if (timestamp <= lastTimestamp) timestamp = lastTimestamp + 1;
      lastTimestamp = timestamp;

      const result = landmarker.detectForVideo(video, timestamp);
      const landmarks = result.landmarks?.[0];
      if (!landmarks) {
        if (lastSeen && timestamp - lastSeen > 180) {
          filterX.reset();
          filterY.reset();
        }
        return {
          detected: false,
          landmarkCount: 0,
          landmarks: null,
          fingertip: null,
          palmOpen: false,
        };
      }

      lastSeen = timestamp;
      const tip = landmarks[8];
      // Mirror so the player's right is the blade's right.
      const mirroredX = 1 - tip.x;
      const t = timestamp / 1000;
      return {
        detected: true,
        landmarkCount: landmarks.length,
        landmarks: landmarks.map((point) => ({ x: point.x, y: point.y, z: point.z })),
        fingertip: {
          x: filterX.filter(mirroredX, t),
          y: filterY.filter(tip.y, t),
        },
        palmOpen: palmOpen(landmarks),
      };
    },
  };
}
