import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const ARTIFACTS = process.env.SLICE_ARTIFACTS || "/opt/cursor/artifacts";

function log(label, value) {
  console.log(`SLICE ${label}: ${JSON.stringify(value)}`);
}

async function sampleBlade(page, ms) {
  const samples = [];
  const start = Date.now();
  while (Date.now() - start < ms) {
    const snap = await page.evaluate(() => window.__game.snapshot());
    samples.push({
      blade: snap.blade,
      speed: snap.bladeSpeed,
      hand: snap.handDetected,
      t: Date.now(),
    });
    await page.waitForTimeout(40);
  }
  return samples;
}

test.beforeAll(() => {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
});

test("loads the hand model, tracks the fingertip, and slices fruit", async ({ page }) => {
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.text().includes("[slice]")) {
      console.log(`BROWSER ${msg.type()}: ${msg.text()}`);
    }
  });
  page.on("pageerror", (error) => console.log(`PAGEERROR ${error.message}`));

  await page.goto("/");
  await expect(page.getByTestId("privacy")).toContainText(/never uploaded/i);
  await page.getByTestId("start-camera").click();

  await page.waitForFunction(
    () => {
      const snap = window.__game?.snapshot();
      return snap && snap.phase === "playing" && snap.modelLoaded && snap.mode === "camera";
    },
    null,
    { timeout: 120000 },
  );

  const ready = await page.evaluate(() => {
    window.__game.setSpawning(false);
    return window.__game.snapshot();
  });
  log("model", { delegate: ready.modelDelegate, width: ready.width, height: ready.height });
  expect(ready.modelDelegate === "GPU" || ready.modelDelegate === "CPU").toBe(true);

  await page.waitForFunction(
    () => {
      const snap = window.__game.snapshot();
      return snap.handDetected && snap.landmarkCount === 21 && snap.blade;
    },
    null,
    { timeout: 30000 },
  );

  const samples = await sampleBlade(page, 1800);
  const xs = samples.map((s) => s.blade?.x).filter((v) => v != null);
  const range = Math.max(...xs) - Math.min(...xs);
  const trace = await page.evaluate(() => window.__game.trace());
  const peak = trace.reduce((max, p) => Math.max(max, p.speed), 0);
  log("blade-range", { range, samples: samples.length, trace: trace.length, peak });
  expect(range).toBeGreaterThan(40);
  expect(peak).toBeGreaterThan(480);

  let best = null;
  for (let i = 1; i < trace.length; i += 1) {
    const a = trace[i - 1];
    const b = trace[i];
    if (b.speed < 480) continue;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    if (!best || dist > best.dist) best = { a, b, speed: b.speed, dist };
  }
  expect(best).toBeTruthy();
  const target = {
    x: (best.a.x + best.b.x) / 2,
    y: (best.a.y + best.b.y) / 2,
  };
  log("fruit-target", { ...target, speed: best.speed, dist: Math.round(best.dist) });

  const before = await page.evaluate((point) => {
    window.__game.setSpawning(false);
    window.__game.placeFruit(point.x, point.y, { frozen: true, r: 48, fruit: "apple" });
    return window.__game.snapshot().slicedCount;
  }, target);

  await page.waitForFunction(
    (startCount) => window.__game.snapshot().slicedCount > startCount,
    before,
    { timeout: 12000 },
  );

  await page.screenshot({ path: path.join(ARTIFACTS, "gameplay-tracking.png") });
  const after = await page.evaluate(() => window.__game.snapshot());
  log("sliced", after);
  expect(after.score).toBeGreaterThan(0);
  expect(after.handDetected).toBe(true);
  expect(after.blade).toBeTruthy();
});

test("permission denied offers mouse play, and the mouse can slice", async ({ page }) => {
  await page.addInitScript(() => {
    const deny = () => Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: deny,
    });
  });

  await page.goto("/");
  await page.getByTestId("start-camera").click();
  await expect(page.getByTestId("error-title")).toHaveText("Camera permission denied");
  await expect(page.getByTestId("error-body")).toContainText(/play with the mouse/i);
  await expect(page.getByTestId("fallback-mouse")).toBeVisible();
  await page.screenshot({ path: path.join(ARTIFACTS, "fallback-screen.png") });

  await page.getByTestId("fallback-mouse").click();
  await page.waitForFunction(() => {
    const snap = window.__game.snapshot();
    return snap.phase === "playing" && snap.mode === "mouse";
  });

  await page.evaluate(() => {
    window.__game.setSpawning(false);
    window.__game.placeFruit(640, 360, { frozen: true, r: 46, fruit: "orange" });
    const t = performance.now();
    window.__game.pointerMove(460, 360, t);
    window.__game.pointerMove(840, 360, t + 36);
  });

  await page.waitForFunction(() => window.__game.snapshot().slicedCount >= 1, null, { timeout: 5000 });
  const snap = await page.evaluate(() => window.__game.snapshot());
  log("mouse", snap);
  expect(snap.score).toBeGreaterThan(0);
  expect(snap.mode).toBe("mouse");
});

test("no camera shows the fallback", async ({ page }) => {
  await page.addInitScript(() => {
    const missing = () => Promise.reject(new DOMException("No camera", "NotFoundError"));
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: missing,
    });
  });

  await page.goto("/");
  await page.getByTestId("start-camera").click();
  await expect(page.getByTestId("error-title")).toHaveText("No camera found");
  await expect(page.getByTestId("fallback-mouse")).toBeVisible();
  await page.screenshot({ path: path.join(ARTIFACTS, "fallback-no-camera.png") });
});

test("insecure context and model failure show a way to keep playing", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "isSecureContext", { configurable: true, get: () => false });
  });
  await page.goto("/");
  await page.getByTestId("start-camera").click();
  await expect(page.getByTestId("error-title")).toHaveText("Camera needs a secure page");
  await expect(page.getByTestId("fallback-mouse")).toBeVisible();
});

test("model download failure shows the fallback", async ({ page }) => {
  await page.route("**/*tasks-vision*", (route) => route.abort());
  await page.route("**/*hand_landmarker*", (route) => route.abort());
  await page.goto("/");
  await page.getByTestId("start-camera").click();
  await expect(page.getByTestId("error-title")).toHaveText("Hand model didn’t load", { timeout: 30000 });
  await expect(page.getByTestId("error-body")).toContainText(/play with the mouse/i);
  await expect(page.getByTestId("fallback-mouse")).toBeVisible();
});
