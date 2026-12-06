import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const ARTIFACTS = process.env.SEAL_ARTIFACTS || "/opt/cursor/artifacts";

function log(label, value) {
  console.log(`SEAL ${label}: ${JSON.stringify(value)}`);
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(ARTIFACTS, name) });
}

async function clickSeal(page, id) {
  const pad = await page.evaluate((sealId) => {
    return window.__game.pads().find((item) => item.id === sealId) || null;
  }, id);
  expect(pad).toBeTruthy();
  await page.mouse.click(pad.x + pad.w / 2, pad.y + pad.h / 2);
}

test.beforeAll(() => {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
});

test("classifies synthetic seals and spell recipes", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("privacy")).toContainText(/never uploaded/i);
  const report = await page.evaluate(async () => {
    const mod = await import("./js/seals.js");
    const main = mod.SEALS.map((seal) => {
      const out = mod.classifySeal(mod.syntheticHands(seal.id));
      return { id: seal.id, got: out.id, confidence: out.confidence };
    });
    const solo = ["serpent", "hare", "ox"].map((id) => {
      const out = mod.classifySeal(mod.syntheticHands(id, { hands: 1 }));
      return { id, got: out.id, confidence: out.confidence };
    });
    const stag = mod.syntheticHands("stag");
    for (const hand of stag) {
      for (const point of hand.landmarks) {
        point.x += 0.004;
        point.y -= 0.003;
      }
    }
    return {
      main,
      solo,
      jitter: mod.classifySeal(stag).id,
      ember: mod.exactSpell(["stag", "serpent"])?.id || null,
      storm: mod.exactSpell(["hare", "hawk", "stag"])?.id || null,
      aegis: mod.exactSpell(["crane", "ox"])?.id || null,
      gale: mod.exactSpell(["ox", "hare"])?.id || null,
      prefix: mod.prefixedSpell(["hare", "hawk"])?.id || null,
      lone: mod.exactSpell(["stag"])?.id || null,
    };
  });
  log("synthetic", report);
  for (const row of report.main) {
    expect(row.got).toBe(row.id);
    expect(row.confidence).toBeGreaterThan(0.7);
  }
  for (const row of report.solo) {
    expect(row.got).toBe(row.id);
    expect(row.confidence).toBeGreaterThan(0.55);
  }
  expect(report.jitter).toBe("stag");
  expect(report.ember).toBe("ember");
  expect(report.storm).toBe("storm");
  expect(report.aegis).toBe("aegis");
  expect(report.gale).toBe("gale");
  expect(report.prefix).toBe("storm");
  expect(report.lone).toBeNull();
});

test("mouse and keys cast a spell that damages an enemy", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("play-keys").click();
  await page.waitForFunction(() => window.__game.pads().length === 6 && window.__game.snapshot().phase === "playing");
  await page.evaluate(() => {
    window.__game.setSpawning(false);
    window.__game.clearEnemies();
    window.__game.placeEnemy(700, 360, { hp: 4, maxHp: 4, speed: 0, kind: "brute", r: 34 });
  });

  await clickSeal(page, "stag");
  await page.waitForFunction(() => window.__game.snapshot().sequence[0] === "stag");
  await page.keyboard.press("2");
  await page.waitForFunction(() => {
    const snap = window.__game.snapshot();
    return snap.lastSpell === "ember" && snap.damageDealt >= 3;
  });

  const snap = await page.evaluate(() => window.__game.snapshot());
  log("spell", snap);
  expect(snap.mode).toBe("keys");
  expect(snap.enemies[0].hp).toBeLessThan(snap.enemies[0].maxHp);
  expect(snap.enemies[0].hp).toBe(1);
  await shot(page, "spell-damage.png");
});

test("practice shows every seal", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("practice").click();
  await page.waitForFunction(() => window.__game.snapshot().phase === "practice" && window.__game.pads().length === 6);
  await page.keyboard.press("1");
  await page.waitForFunction(() => window.__game.snapshot().practiced.stag === true);
  await shot(page, "practice-seals.png");
  for (const key of ["2", "3", "4", "5", "6"]) await page.keyboard.press(key);
  await page.waitForFunction(() => Object.values(window.__game.snapshot().practiced).every(Boolean));
  const snap = await page.evaluate(() => window.__game.snapshot());
  expect(snap.seals.map((seal) => seal.name)).toEqual(["Stag", "Serpent", "Crane", "Ox", "Hare", "Hawk"]);
  expect(snap.spells).toHaveLength(4);
  expect(Object.values(snap.practiced).every(Boolean)).toBe(true);
});

test("permission denied offers key play", async ({ page }) => {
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
  await expect(page.getByTestId("error-body")).toContainText(/keys/i);
  await expect(page.getByTestId("fallback-keys")).toBeVisible();
  await shot(page, "fallback-denied.png");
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
  await expect(page.getByTestId("error-body")).toContainText(/keys/i);
  await expect(page.getByTestId("fallback-keys")).toBeVisible();
  await shot(page, "fallback-no-camera.png");
});

test("insecure context shows the fallback", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "isSecureContext", { configurable: true, get: () => false });
  });
  await page.goto("/");
  await page.getByTestId("start-camera").click();
  await expect(page.getByTestId("error-title")).toHaveText("Camera needs a secure page");
  await expect(page.getByTestId("error-body")).toContainText(/keys/i);
  await expect(page.getByTestId("fallback-keys")).toBeVisible();
  await shot(page, "fallback-insecure.png");
});

test("model download failure shows the fallback", async ({ page }) => {
  await page.route("**/*tasks-vision*", (route) => route.abort());
  await page.route("**/*hand_landmarker*", (route) => route.abort());
  await page.goto("/");
  await page.getByTestId("start-camera").click();
  await expect(page.getByTestId("error-title")).toHaveText("Hand model didn’t load", { timeout: 30000 });
  await expect(page.getByTestId("error-body")).toContainText(/keys/i);
  await expect(page.getByTestId("fallback-keys")).toBeVisible();
  await shot(page, "fallback-model.png");
});

test("loads the hand model, sees both hands, and recognizes a seal", async ({ page }) => {
  test.setTimeout(240000);
  page.on("console", (msg) => {
    if (msg.type() === "error" || msg.text().includes("[sealcraft]")) {
      console.log(`BROWSER ${msg.type()}: ${msg.text()}`);
    }
  });
  page.on("pageerror", (error) => console.log(`PAGEERROR ${error.message}`));

  await page.goto("/");
  await page.getByTestId("start-camera").click();

  try {
    await page.waitForFunction(
      () => {
        const snap = window.__game?.snapshot();
        if (!snap || snap.phase !== "playing" || !snap.modelLoaded || snap.mode !== "camera") return false;
        window.__game.setSpawning(false);
        return true;
      },
      null,
      { timeout: 120000 },
    );
  } catch (error) {
    log("boot-fail", await page.evaluate(() => window.__game?.snapshot() || null));
    throw error;
  }

  const ready = await page.evaluate(() => {
    window.__game.setSpawning(false);
    window.__game.clearEnemies();
    window.__game.placeEnemy(820, 360, { hp: 3, speed: 0, kind: "wisp", r: 26 });
    return window.__game.snapshot();
  });
  log("model", { delegate: ready.modelDelegate, width: ready.width, height: ready.height });
  expect(ready.modelDelegate === "GPU" || ready.modelDelegate === "CPU").toBe(true);

  try {
    await page.waitForFunction(
      () => {
        const snap = window.__game.snapshot();
        return (
          snap.handCount >= 2 &&
          snap.landmarkCounts.length >= 2 &&
          snap.landmarkCounts.every((count) => count === 21) &&
          snap.sealStable &&
          snap.sealId
        );
      },
      null,
      { timeout: 45000 },
    );
  } catch (error) {
    const debug = await page.evaluate(() => ({
      snap: window.__game.snapshot(),
      hands: window.__game.hands(),
    }));
    log("detect-fail", debug);
    throw error;
  }

  await shot(page, "gameplay-seal-hud.png");
  const after = await page.evaluate(() => window.__game.snapshot());
  log("recognized", {
    seal: after.sealId,
    name: after.sealName,
    confidence: after.sealConfidence,
    stable: after.sealStable,
    hands: after.handCount,
    commits: after.commits,
    features: after.sealFeatures,
  });
  expect(after.handCount).toBeGreaterThanOrEqual(2);
  expect(after.sealId).toBe("stag");
  expect(after.sealName).toBe("Stag");
  expect(after.sealConfidence).toBeGreaterThan(0.5);
  expect(after.commits).toContain("stag");
  expect(after.lives).toBe(3);
});
