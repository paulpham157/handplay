import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const ARTIFACTS = process.env.SEAL_ARTIFACTS || "/opt/cursor/artifacts";

function log(label, value) {
  console.log(`MODEL ${label}: ${JSON.stringify(value)}`);
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(ARTIFACTS, name) });
}

test.beforeAll(() => {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
});

test("every kind has its own model and an unknown kind is a wisp", async ({ page }) => {
  await page.goto("/");
  const report = await page.evaluate(async () => {
    const { Box3, Vector3 } = await import("./vendor/three.module.js");
    const { MONSTERS } = await import("./js/monsters.js");
    const { buildMonsterModel } = await import("./js/monster-models.js");

    function shapeOf(monster) {
      const model = buildMonsterModel(monster);
      const parts = [];
      model.traverse((node) => {
        if (node.isMesh) parts.push(node.geometry.type);
      });
      model.updateMatrixWorld(true);
      const size = new Box3().setFromObject(model).getSize(new Vector3());
      const shape = [parts.length, parts.slice().sort().join("+"), ...size.toArray().map((value) => value.toFixed(1))].join("|");
      return { id: monster.id, kind: model.userData.kind, parts: parts.length, shape };
    }

    const models = MONSTERS.map(shapeOf);
    const unknown = shapeOf({ id: "no-such-kind", color: "#112233" });
    return { models, unknown, wisp: models[0].shape };
  });
  log("shapes", report);
  expect(report.models).toHaveLength(8);
  const seen = new Set();
  for (const model of report.models) {
    expect(model.parts).toBeGreaterThanOrEqual(4);
    expect(model.kind).toBe(model.id);
    expect(seen.has(model.shape)).toBe(false);
    seen.add(model.shape);
  }
  expect(report.unknown.kind).toBe("wisp");
  expect(report.unknown.shape).toBe(report.wisp);
});

test("a hit flash turns every part pale and the colours come back", async ({ page }) => {
  await page.goto("/");
  const report = await page.evaluate(async () => {
    const { MONSTERS } = await import("./js/monsters.js");
    const { buildMonsterModel, setMonsterFlash } = await import("./js/monster-models.js");

    function look(model) {
      const rows = [];
      model.traverse((node) => {
        if (!node.isMesh) return;
        rows.push([
          node.material.color.getHexString(),
          node.material.emissive.getHexString(),
          node.material.emissiveIntensity,
        ].join(":"));
      });
      return rows;
    }

    return MONSTERS.map((monster) => {
      const model = buildMonsterModel(monster);
      const rest = look(model);
      setMonsterFlash(model, true);
      const pale = look(model);
      setMonsterFlash(model, false);
      return { id: monster.id, rest, pale, back: look(model) };
    });
  });
  log("flash", report.map((row) => row.id));
  expect(report).toHaveLength(8);
  for (const row of report) {
    expect(row.rest.length).toBeGreaterThanOrEqual(4);
    expect(row.pale.every((item) => {
      const [color, emissive, intensity] = item.split(":");
      return color === "fff6ea" && emissive === "fff6ea" && Number(intensity) >= 0.8;
    })).toBe(true);
    expect(row.back).toEqual(row.rest);
  }
});

test("every kind stays on the lane while it moves", async ({ page }) => {
  await page.goto("/");
  const report = await page.evaluate(async () => {
    const { Box3 } = await import("./vendor/three.module.js");
    const { MONSTERS } = await import("./js/monsters.js");
    const { buildMonsterModel, animateMonsterModel } = await import("./js/monster-models.js");
    const box = new Box3();
    return MONSTERS.map((monster) => {
      const model = buildMonsterModel(monster);
      model.scale.setScalar(Math.max(0.28, monster.r / 46));
      function low() {
        model.updateMatrixWorld(true);
        return box.setFromObject(model).min.y;
      }
      const rest = low();
      let moving = rest;
      let time = 0;
      for (let step = 0; step < 400; step += 1) {
        time += 0.016;
        animateMonsterModel(model, time, 180);
        moving = Math.min(moving, low());
      }
      return { id: monster.id, rest, moving };
    });
  });
  log("bounds", report);
  expect(report).toHaveLength(8);
  for (const row of report) {
    expect(row.rest).toBeGreaterThanOrEqual(0);
    expect(row.moving).toBeGreaterThanOrEqual(0);
  }
});

test("a round draws all eight kinds in the lane", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("play-keys").click();
  await page.waitForFunction(() => window.__game && window.__game.snapshot().phase === "playing");
  await page.evaluate(() => {
    window.__game.setSpawning(false);
    window.__game.clearEnemies();
    const near = ["bat", "serpent", "toad", "hound"];
    const far = ["wisp", "brute", "lantern", "oni"];
    near.forEach((kind, index) => {
      window.__game.placeEnemy(330, 200 + index * 120, { kind, speed: 0 });
    });
    far.forEach((kind, index) => {
      window.__game.placeEnemy(560, 200 + index * 120, { kind, speed: 0 });
    });
  });
  await page.waitForFunction(() => {
    const foes = window.__game && window.__game.laneFoes && window.__game.laneFoes();
    if (!foes || foes.length !== 8) return false;
    const kinds = foes.map((foe) => foe.kind).sort();
    return kinds.join() === "bat,brute,hound,lantern,oni,serpent,toad,wisp";
  });
  await page.waitForTimeout(200);
  const foes = await page.evaluate(() => window.__game.laneFoes());
  log("lineup", foes);
  expect(foes).toHaveLength(8);
  for (const foe of foes) expect(foe.parts).toBeGreaterThanOrEqual(4);
  await shot(page, "monsters-lineup.png");
});
