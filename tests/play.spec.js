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
    const solo = ["rat", "snake", "ox"].map((id) => {
      const out = mod.classifySeal(mod.syntheticHands(id, { hands: 1 }));
      return { id, got: out.id };
    });
    const rat = mod.syntheticHands("rat");
    for (const hand of rat) {
      for (const point of hand.landmarks) {
        point.x += 0.004;
        point.y -= 0.003;
      }
    }
    const rejected = ["apart", "close", "fists", "stack"].map((id) => mod.classifySeal(mod.syntheticHands(id)).id);
    return {
      main,
      solo,
      jitter: mod.classifySeal(rat).id,
      rejected,
      ember: mod.exactSpell(["tiger", "snake"])?.id || null,
      storm: mod.exactSpell(["bird", "dragon", "horse"])?.id || null,
      aegis: mod.exactSpell(["dog", "ox"])?.id || null,
      gale: mod.exactSpell(["monkey", "hare"])?.id || null,
      prefix: mod.prefixedSpell(["bird", "dragon"])?.id || null,
      lone: mod.exactSpell(["tiger"])?.id || null,
    };
  });
  log("synthetic", report);
  expect(report.main).toHaveLength(12);
  for (const row of report.main) {
    expect(row.got).toBe(row.id);
    expect(row.confidence).toBeGreaterThan(0.7);
  }
  for (const row of report.solo) expect(row.got).toBeNull();
  expect(report.jitter).toBe("rat");
  expect(report.rejected).toEqual([null, null, null, null]);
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
  await page.waitForFunction(() => window.__game.pads().length === 12 && window.__game.snapshot().phase === "playing");
  await page.evaluate(() => {
    window.__game.setSpawning(false);
    window.__game.clearEnemies();
    window.__game.placeEnemy(700, 360, { hp: 4, maxHp: 4, speed: 0, kind: "brute", r: 34 });
  });

  await clickSeal(page, "tiger");
  await page.waitForFunction(() => window.__game.snapshot().sequence[0] === "tiger");
  await page.keyboard.press("6");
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

test("camera ember damage follows the average seal match", async ({ page }) => {
  await page.goto("/");
  const report = await page.evaluate(async () => {
    const seals = await import("./js/seals.js");
    const gameMod = await import("./js/game.js");

    function perturb(hands, scale, seed) {
      const posed = hands.map((hand) => ({
        landmarks: hand.landmarks.map((point) => ({ x: point.x, y: point.y, z: point.z || 0 })),
      }));
      let state = seed >>> 0;
      const rnd = () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return (state / 4294967296) * 2 - 1;
      };
      for (const hand of posed) {
        for (const point of hand.landmarks) {
          point.x += rnd() * scale;
          point.y += rnd() * scale;
        }
      }
      return posed;
    }

    function poseInBand(id) {
      for (let step = 14; step <= 28; step += 1) {
        const scale = step / 1000;
        for (let seed = 1; seed <= 200; seed += 1) {
          const hands = perturb(seals.syntheticHands(id), scale, seed);
          const out = seals.classifySeal(hands);
          if (out.id === id && out.confidence >= 0.6 && out.confidence < 0.9) return hands;
        }
      }
      return null;
    }

    const tiger = poseInBand("tiger");
    const snake = poseInBand("snake");
    if (!tiger || !snake) throw new Error("no mid-match tiger and snake pose");
    const tigerSeen = seals.classifySeal(tiger);
    const snakeSeen = seals.classifySeal(snake);

    const game = new gameMod.Game();
    game.mode = "camera";
    game.start();
    game.setSpawning(false);
    game.clearEnemies();
    game.placeEnemy(700, 360, { hp: 12, maxHp: 12, speed: 0, r: 28 });

    const tigerConfs = [];
    for (let i = 0; i < 4; i += 1) {
      tigerConfs.push(seals.classifySeal(tiger).confidence);
      game.update(0.05, i, { hands: tiger });
    }
    const snakeConfs = [];
    for (let i = 0; i < 4; i += 1) {
      snakeConfs.push(seals.classifySeal(snake).confidence);
      game.update(0.05, 10 + i, { hands: snake });
    }
    const tigerMatch = tigerConfs.reduce((sum, value) => sum + value, 0) / tigerConfs.length;
    const snakeMatch = snakeConfs.reduce((sum, value) => sum + value, 0) / snakeConfs.length;
    const power = (tigerMatch + snakeMatch) / 2;

    let steps = 0;
    while (game.damageDealt === 0 && steps < 90) {
      game.update(0.05, 30 + steps, null);
      steps += 1;
    }

    return {
      tigerId: tigerSeen.id,
      snakeId: snakeSeen.id,
      tigerConfidence: tigerSeen.confidence,
      snakeConfidence: snakeSeen.confidence,
      power,
      damageDealt: game.damageDealt,
      lastSpell: game.lastSpell,
      enemyHp: game.enemies[0] ? game.enemies[0].hp : null,
      steps,
    };
  });
  log("match-power", report);
  expect(report.tigerId).toBe("tiger");
  expect(report.snakeId).toBe("snake");
  expect(report.tigerConfidence).toBeGreaterThanOrEqual(0.6);
  expect(report.tigerConfidence).toBeLessThan(0.9);
  expect(report.snakeConfidence).toBeGreaterThanOrEqual(0.6);
  expect(report.snakeConfidence).toBeLessThan(0.9);
  expect(report.power).toBeGreaterThanOrEqual(0.6);
  expect(report.power).toBeLessThan(0.9);
  expect(report.lastSpell).toBe("ember");
  expect(Math.abs(report.damageDealt - 3 * report.power)).toBeLessThanOrEqual(0.05);
  expect(report.enemyHp).toBeGreaterThan(0);
});

test("gale follow-through scales with power", async ({ page }) => {
  await page.goto("/");
  const report = await page.evaluate(async () => {
    const { Game } = await import("./js/game.js");
    function slide(power) {
      const game = new Game();
      game.start();
      game.setSpawning(false);
      game.placeEnemy(400, 360, { hp: 10, maxHp: 10, speed: 0, r: 22 });
      const start = game.enemies[0].x;
      game.castGale(power);
      const dt = 0.0625;
      for (let step = 0; step < 16; step += 1) game.update(dt, step * dt);
      return game.enemies[0].x - start;
    }
    return { full: slide(1), half: slide(0.5) };
  });
  log("gale-slide", report);
  expect(report.full).toBe(240);
  expect(report.half).toBe(120);
});

test("practice shows every seal", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("practice").click();
  await page.waitForFunction(() => window.__game.snapshot().phase === "practice" && window.__game.pads().length === 12);
  await page.keyboard.press("1");
  await page.waitForFunction(() => window.__game.snapshot().practiced.rat === true);
  await shot(page, "practice-seals.png");
  for (const key of ["2", "3", "4", "5", "6", "7", "8", "9", "0", "Minus", "Equal"]) await page.keyboard.press(key);
  await page.waitForFunction(() => Object.values(window.__game.snapshot().practiced).every(Boolean));
  const snap = await page.evaluate(() => window.__game.snapshot());
  expect(snap.seals.map((seal) => seal.name)).toEqual([
    "Chuột",
    "Trâu",
    "Hổ",
    "Thỏ",
    "Rồng",
    "Rắn",
    "Ngựa",
    "Dê",
    "Khỉ",
    "Gà",
    "Chó",
    "Heo",
  ]);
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

test("loads the hand model, sees both hands, and leaves an open pose unlocked", async ({ page }) => {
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
          snap.landmarkCounts.every((count) => count === 21)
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

  await page.waitForTimeout(1500);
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
  expect(after.sealId).toBeNull();
  expect(after.commits).toEqual([]);
  expect(after.lives).toBe(3);
});
