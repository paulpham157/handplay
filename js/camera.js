export async function openCamera(video) {
  if (!navigator.mediaDevices?.getUserMedia) {
    const error = new Error("This browser has no camera API.");
    error.kind = "no-camera";
    throw error;
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: "user",
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
  });

  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  await video.play();
  return stream;
}

export function stopStream(video) {
  const stream = video.srcObject;
  if (!stream) return;
  for (const track of stream.getTracks()) track.stop();
  video.srcObject = null;
}

export function classifyCameraError(error) {
  const name = error?.name || "";
  if (error?.kind === "insecure" || name === "SecurityError") return "insecure";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") return "denied";
  if (
    name === "NotFoundError" ||
    name === "DevicesNotFoundError" ||
    name === "NotReadableError" ||
    name === "OverconstrainedError" ||
    error?.kind === "no-camera"
  ) {
    return "no-camera";
  }
  return "camera-unknown";
}

export const CAMERA_COPY = {
  insecure: {
    title: "Camera needs a secure page",
    body: "Browsers only allow the camera on https or localhost. Open the game from a local server, or play with the mouse.",
  },
  denied: {
    title: "Camera permission denied",
    body: "The browser blocked the camera. Allow it in the site settings and try again, or play with the mouse.",
  },
  "no-camera": {
    title: "No camera found",
    body: "No usable camera is connected. Plug one in and try again, or play with the mouse.",
  },
  "camera-unknown": {
    title: "Camera unavailable",
    body: "The camera could not be started. Try again, or play with the mouse.",
  },
  model: {
    title: "Hand model didn’t load",
    body: "The hand-tracking model could not be downloaded. Check your connection and try again, or play with the mouse.",
  },
};
