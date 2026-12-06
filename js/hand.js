import { OneEuroFilter } from "./euro.js";

const VERSION = "0.10.21";
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

const FILTER = { minCutoff: 1.35, beta: 0.7, dCutoff: 1 };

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

function makeSlot() {
  const filters = [];
  for (let i = 0; i < 42; i += 1) filters.push(new OneEuroFilter(FILTER));
  return { filters, wrist: null };
}

function smooth(slot, landmarks, t) {
  return landmarks.map((point, index) => ({
    x: slot.filters[index * 2].filter(point.x, t),
    y: slot.filters[index * 2 + 1].filter(point.y, t),
    z: point.z || 0,
  }));
}

function resetSlot(slot) {
  for (const filter of slot.filters) filter.reset();
  slot.wrist = null;
}

// Keep a filter bank glued to the same hand across frames so a swap in
// detection order does not smear one skeleton into the other.
function assignSlots(detected, slots) {
  const assigned = [null, null];
  const prev = slots.map((slot) => slot.wrist);
  const usedH = new Set();
  const usedS = new Set();
  if (prev.some(Boolean)) {
    const pairs = [];
    detected.forEach((hand, hi) => {
      const wrist = hand.landmarks[0];
      prev.forEach((point, si) => {
        if (!point) return;
        pairs.push({ hi, si, d: Math.hypot(wrist.x - point.x, wrist.y - point.y) });
      });
    });
    pairs.sort((a, b) => a.d - b.d);
    for (const pair of pairs) {
      if (pair.d > 0.35) continue;
      if (usedH.has(pair.hi) || usedS.has(pair.si)) continue;
      usedH.add(pair.hi);
      usedS.add(pair.si);
      assigned[pair.si] = detected[pair.hi];
    }
  }
  let slot = 0;
  detected.forEach((hand, hi) => {
    if (usedH.has(hi)) return;
    while (slot < 2 && assigned[slot]) slot += 1;
    if (slot < 2) {
      assigned[slot] = hand;
      slot += 1;
    }
  });
  return assigned;
}

async function createLandmarker(HandLandmarker, fileset, delegate) {
  return HandLandmarker.createFromOptions(fileset, {
    baseOptions: {
      modelAssetPath: MODEL,
      delegate,
    },
    runningMode: "VIDEO",
    numHands: 2,
    minHandDetectionConfidence: 0.3,
    minHandPresenceConfidence: 0.3,
    minTrackingConfidence: 0.3,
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
    fileset = await withTimeout(FilesetResolver.forVisionTasks(`${CDN}/wasm`), 30000, "Wasm");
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
      landmarker = await withTimeout(createLandmarker(HandLandmarker, fileset, "CPU"), 40000, "CPU");
    } catch (cpuError) {
      throw modelError(cpuError.cause || gpuError);
    }
  }

  const slots = [makeSlot(), makeSlot()];
  let lastTimestamp = -1;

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
      const raw = result.landmarks || [];
      const handed = result.handedness || [];
      const detected = [];
      for (let i = 0; i < raw.length && detected.length < 2; i += 1) {
        const landmarks = raw[i];
        if (!landmarks || landmarks.length < 21) continue;
        const label = handed[i]?.[0];
        detected.push({
          landmarks: landmarks.map((point) => ({ x: point.x, y: point.y, z: point.z || 0 })),
          handedness: label?.categoryName || "",
          score: label?.score || 0,
        });
      }

      const assigned = assignSlots(detected, slots);
      const t = timestamp / 1000;
      const hands = [];
      for (let i = 0; i < 2; i += 1) {
        const hand = assigned[i];
        if (!hand) {
          resetSlot(slots[i]);
          continue;
        }
        const landmarks = smooth(slots[i], hand.landmarks, t);
        slots[i].wrist = { x: landmarks[0].x, y: landmarks[0].y };
        hands.push({ landmarks, handedness: hand.handedness, score: hand.score });
      }

      return {
        detected: hands.length > 0,
        handCount: hands.length,
        hands,
        frameWidth: video.videoWidth || video.width || 0,
        frameHeight: video.videoHeight || video.height || 0,
      };
    },
  };
}
