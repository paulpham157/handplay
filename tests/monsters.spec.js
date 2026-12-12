import { expect, test } from "@playwright/test";

function log(label, value) {
  console.log(`MONSTER ${label}: ${JSON.stringify(value)}`);
}

const ROSTER = [
  { id: "wisp", name: "Wisp", hp: 2, speed: 78, r: 22, color: "#8d7cff" },
  { id: "brute", name: "Brute", hp: 4, speed: 50, r: 32, color: "#e39a86" },
  { id: "bat", name: "Bat", hp: 1, speed: 120, r: 16, color: "#ff7ab8" },
  { id: "serpent", name: "Serpent", hp: 3, speed: 66, r: 20, color: "#7fd67a" },
  { id: "toad", name: "Toad", hp: 3, speed: 60, r: 26, color: "#c9d24f" },
  { id: "hound", name: "Hound", hp: 2, speed: 96, r: 20, color: "#9fb4c7" },
  { id: "lantern", name: "Lantern", hp: 2, speed: 58, r: 22, color: "#ff8f3d" },
  { id: "oni", name: "Oni", hp: 6, speed: 40, r: 36, color: "#d6453d" },
];

test("lists the eight monster kinds", async ({ page }) => {
  await page.goto("/");
  const report = await page.evaluate(async () => {
    const { MONSTERS } = await import("./js/monsters.js");
    await import("./js/game.js");
    return MONSTERS.map((monster) => ({
      id: monster.id,
      name: monster.name,
      hp: monster.hp,
      speed: monster.speed,
      r: monster.r,
      color: monster.color,
    }));
  });
  log("roster", report);
  expect(report.map((monster) => monster.id)).toEqual(ROSTER.map((monster) => monster.id));
  for (let i = 0; i < ROSTER.length; i += 1) {
    expect(report[i]).toEqual(ROSTER[i]);
  }
});

test("spawns kinds from their place in the round", async ({ page }) => {
  await page.goto("/");
  const report = await page.evaluate(async () => {
    const { MONSTERS } = await import("./js/monsters.js");
    const { Game } = await import("./js/game.js");
    const want = MONSTERS.map((monster) => monster.id);

    function kindsOf() {
      const game = new Game();
      game.start();
      game.setSpawning(false);
      const kinds = [];
      for (let i = 0; i < 48; i += 1) {
        game.spawnEnemy();
        kinds.push(game.enemies.at(-1).kind);
        game.clearEnemies();
      }
      return kinds;
    }

    const kinds = kindsOf();
    const again = kindsOf();
    const firstSeen = want.map((id) => kinds.indexOf(id) + 1);
    const windows = [];
    for (let start = 24; start + 16 <= kinds.length; start += 1) {
      const missing = want.filter((id) => !kinds.slice(start, start + 16).includes(id));
      if (missing.length) windows.push({ start: start + 1, missing });
    }
    return {
      firstThree: kinds.slice(0, 3),
      firstSeen,
      windows,
      sameAgain: kinds.join() === again.join(),
      kinds: kinds.slice(0, 40),
    };
  });
  log("spawn", report);
  expect(report.firstThree).toEqual(["wisp", "wisp", "brute"]);
  expect(report.firstSeen).toEqual([1, 3, 5, 8, 11, 14, 17, 20]);
  expect(report.windows).toEqual([]);
  expect(report.sameAgain).toBe(true);
});

test("a spawned foe keeps the roster health, speed, and size", async ({ page }) => {
  await page.goto("/");
  const report = await page.evaluate(async () => {
    const { MONSTERS } = await import("./js/monsters.js");
    const { Game } = await import("./js/game.js");
    const rows = [];
    for (const monster of MONSTERS) {
      const game = new Game();
      game.start();
      game.setSpawning(false);
      let foe = null;
      for (let i = 0; i < 60 && !foe; i += 1) {
        game.spawnEnemy();
        const made = game.enemies.at(-1);
        if (made.kind === monster.id) foe = made;
        else game.clearEnemies();
      }
      rows.push(foe
        ? { id: monster.id, hp: foe.hp, maxHp: foe.maxHp, speed: foe.speed, r: foe.r }
        : { id: monster.id, missing: true });
    }
    return rows;
  });
  log("stats", report);
  expect(report).toHaveLength(ROSTER.length);
  for (let i = 0; i < ROSTER.length; i += 1) {
    expect(report[i]).toEqual({
      id: ROSTER[i].id,
      hp: ROSTER[i].hp,
      maxHp: ROSTER[i].hp,
      speed: ROSTER[i].speed,
      r: ROSTER[i].r,
    });
  }
});

test("each kind moves its own way, toward the ward, inside the lane", async ({ page }) => {
  await page.goto("/");
  const report = await page.evaluate(async () => {
    const { MONSTERS } = await import("./js/monsters.js");
    const { Game } = await import("./js/game.js");

    function turns(values) {
      let count = 0;
      let prev = 0;
      for (let i = 1; i < values.length; i += 1) {
        const delta = values[i] - values[i - 1];
        if (Math.abs(delta) < 1e-9) continue;
        const sign = Math.sign(delta);
        if (prev && sign !== prev) count += 1;
        prev = sign;
      }
      return count;
    }

    function watch(kind, phase) {
      const game = new Game();
      game.start();
      game.setSpawning(false);
      let foe = null;
      for (let i = 0; i < 60 && !foe; i += 1) {
        game.spawnEnemy();
        const made = game.enemies.at(-1);
        if (made.kind === kind) foe = made;
        else game.clearEnemies();
      }
      if (!foe) return { id: kind, missing: true };
      if (phase !== undefined) foe.phase = phase;
      const pace = Math.min(1.65, Math.max(1, 1 + game.spawned * 0.035));
      const seconds = kind === "bat" ? 4 : 8;
      const steps = Math.round(seconds / 0.05);
      const across = [];
      const forward = [];
      let lastX = foe.x;
      const startX = foe.x;
      let now = 0;
      let retreated = false;
      let leftLane = false;
      for (let step = 0; step < steps; step += 1) {
        now += 50;
        game.update(0.05, now, null);
        if (foe.x > lastX + 1e-6) retreated = true;
        if (foe.drawY < 150 || foe.drawY > game.height - 108) leftLane = true;
        forward.push(lastX - foe.x);
        across.push(foe.drawY);
        lastX = foe.x;
      }
      const stepMin = Math.min(...forward);
      const stepMax = Math.max(...forward);
      return {
        id: kind,
        ySpan: Math.max(...across) - Math.min(...across),
        turns: turns(across),
        stepMin,
        stepMax,
        rate: (startX - foe.x) / seconds,
        pace,
        retreated,
        leftLane,
        alive: game.enemies.includes(foe),
      };
    }

    const rows = MONSTERS.map((monster) => watch(monster.id));
    const sweep = {};
    for (const kind of ["toad", "hound"]) {
      const speed = MONSTERS.find((monster) => monster.id === kind).speed;
      let ratioMin = Infinity;
      let ratioMax = -Infinity;
      let worstSit = -Infinity;
      let weakestLeap = Infinity;
      let slowest = Infinity;
      let leastContrast = Infinity;
      let broken = 0;
      let pace = 0;
      for (let i = 0; i < 200; i += 1) {
        const row = watch(kind, (i / 200) * Math.PI * 2);
        if (row.missing || row.retreated || row.leftLane || !row.alive) {
          broken += 1;
          continue;
        }
        const ratio = row.rate / (speed * row.pace);
        if (ratio < ratioMin) ratioMin = ratio;
        if (ratio > ratioMax) ratioMax = ratio;
        if (row.stepMin > worstSit) worstSit = row.stepMin;
        if (row.stepMax < weakestLeap) weakestLeap = row.stepMax;
        if (row.stepMin < slowest) slowest = row.stepMin;
        if (!(row.stepMin > 0)) leastContrast = 0;
        else if (row.stepMax / row.stepMin < leastContrast) leastContrast = row.stepMax / row.stepMin;
        pace = row.pace;
      }
      sweep[kind] = { ratioMin, ratioMax, worstSit, weakestLeap, slowest, leastContrast, broken, pace };
    }
    return { rows, sweep };
  });
  log("move", report.rows);
  log("pace", report.sweep);
  const byId = Object.fromEntries(report.rows.map((row) => [row.id, row]));
  for (const row of report.rows) {
    expect(row.missing).toBeUndefined();
    expect(row.retreated).toBe(false);
    expect(row.leftLane).toBe(false);
    expect(row.alive).toBe(true);
    const speed = ROSTER.find((monster) => monster.id === row.id).speed;
    expect(row.rate).toBeGreaterThan(speed * row.pace * 0.99);
    expect(row.rate).toBeLessThan(speed * row.pace * 1.01);
  }
  for (const id of ["brute", "oni", "toad", "hound"]) expect(byId[id].ySpan).toBeLessThan(1);
  for (const id of ["brute", "oni"]) expect(byId[id].stepMax - byId[id].stepMin).toBeLessThan(0.05);
  expect(byId.wisp.ySpan).toBeGreaterThan(10);
  expect(byId.wisp.ySpan).toBeLessThan(18);
  expect(byId.wisp.turns).toBeGreaterThanOrEqual(5);
  expect(byId.serpent.ySpan).toBeGreaterThan(28);
  expect(byId.serpent.ySpan).toBeLessThan(42);
  expect(byId.serpent.turns).toBeGreaterThanOrEqual(14);
  expect(byId.lantern.ySpan).toBeGreaterThan(60);
  expect(byId.lantern.turns).toBeLessThanOrEqual(3);
  expect(byId.bat.ySpan).toBeGreaterThan(90);
  expect(byId.toad.stepMin).toBeLessThan(0.05);
  expect(byId.toad.stepMax).toBeGreaterThan(4);
  expect(byId.hound.stepMin).toBeGreaterThan(0.2);
  expect(byId.hound.stepMax).toBeGreaterThan(byId.hound.stepMin * 2.5);
  for (const kind of ["toad", "hound"]) {
    expect(report.sweep[kind].broken).toBe(0);
    expect(report.sweep[kind].ratioMin).toBeGreaterThan(0.99);
    expect(report.sweep[kind].ratioMax).toBeLessThan(1.01);
  }
  expect(report.sweep.toad.worstSit).toBeLessThan(0.05);
  expect(report.sweep.toad.weakestLeap).toBeGreaterThan(4);
  expect(report.sweep.hound.slowest).toBeGreaterThan(0.2);
  expect(report.sweep.hound.leastContrast).toBeGreaterThan(2.5);
});

test("ember lance hits a moving lead foe of every kind", async ({ page }) => {
  await page.goto("/");
  const report = await page.evaluate(async () => {
    const { MONSTERS } = await import("./js/monsters.js");
    const { Game } = await import("./js/game.js");
    const rows = [];
    for (const monster of MONSTERS) {
      const game = new Game();
      game.start();
      game.setSpawning(false);
      let foe = null;
      for (let i = 0; i < 60 && !foe; i += 1) {
        game.spawnEnemy();
        const made = game.enemies.at(-1);
        if (made.kind === monster.id) foe = made;
        else game.clearEnemies();
      }
      if (!foe) {
        rows.push({ id: monster.id, missing: true });
        continue;
      }
      let now = 0;
      for (let step = 0; step < 60; step += 1) {
        now += 50;
        game.update(0.05, now, null);
      }
      game.castEmber(1);
      for (let step = 0; step < 40 && game.damageDealt === 0; step += 1) {
        now += 50;
        game.update(0.05, now, null);
      }
      rows.push({ id: monster.id, damageDealt: game.damageDealt, hp: monster.hp });
    }
    return rows;
  });
  log("ember", report);
  for (let i = 0; i < ROSTER.length; i += 1) {
    const want = Math.min(3, ROSTER[i].hp);
    expect(report[i].missing).toBeUndefined();
    expect(Math.abs(report[i].damageDealt - want)).toBeLessThan(1e-9);
  }
});

test("placeEnemy takes a missing radius from the roster and leaves the foe where it was put", async ({ page }) => {
  await page.goto("/");
  const report = await page.evaluate(async () => {
    const { MONSTERS } = await import("./js/monsters.js");
    const { Game } = await import("./js/game.js");
    const game = new Game();
    game.start();
    game.setSpawning(false);
    const placed = [];
    for (const monster of MONSTERS) {
      game.clearEnemies();
      game.placeEnemy(640, 360, { kind: monster.id, hp: 4, maxHp: 4, speed: 0 });
      const foe = game.enemies[0];
      const start = { x: foe.x, y: foe.drawY, r: foe.r };
      for (let step = 0; step < 20; step += 1) game.update(0.05, step * 50, null);
      placed.push({
        id: monster.id,
        r: start.r,
        stayed: foe.x === start.x && foe.drawY === start.y,
      });
    }
    game.clearEnemies();
    game.placeEnemy(700, 360, { hp: 4, maxHp: 4, speed: 0, kind: "brute", r: 34 });
    const explicit = game.enemies[0].r;
    const sparks = [];
    for (const monster of MONSTERS) {
      const round = new Game();
      round.start();
      round.setSpawning(false);
      round.placeEnemy(480, 360, { kind: monster.id, hp: 1, maxHp: 1, speed: 0 });
      round.castGale(1);
      const spark = round.effects.find((effect) => effect.kind === "spark");
      sparks.push(spark ? spark.color : null);
    }
    return { placed, explicit, sparks };
  });
  log("place", report);
  expect(report.placed.map((row) => row.r)).toEqual(ROSTER.map((monster) => monster.r));
  expect(report.placed.every((row) => row.stayed)).toBe(true);
  expect(report.explicit).toBe(34);
  expect(report.sparks).toEqual(ROSTER.map((monster) => monster.color));
});

test("the ember bolt meets a swaying lead foe when the hit lands", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => window.__game && window.__game.snapshot);
  const report = await page.evaluate(async () => {
    const { MONSTERS } = await import("./js/monsters.js");
    const { Game } = await import("./js/game.js");

    function strike(kind) {
      const roster = MONSTERS.find((monster) => monster.id === kind);
      const game = new Game();
      game.start();
      game.setSpawning(false);
      let foe = null;
      for (let i = 0; i < 60 && !foe; i += 1) {
        game.spawnEnemy();
        const made = game.enemies.at(-1);
        if (made.kind === kind) foe = made;
        else game.clearEnemies();
      }
      if (!foe) return { id: kind, missing: true };
      const mid = 150 + (game.height - 108 - 150) / 2;
      let now = 0;
      for (let step = 0; step < 240; step += 1) {
        const prev = foe.drawY;
        now += 50;
        game.update(0.05, now, null);
        if ((prev - mid) * (foe.drawY - mid) <= 0) break;
      }
      const castAt = foe.drawY;
      game.castEmber(1);
      let landed = null;
      for (let step = 0; step < 40 && !landed; step += 1) {
        now += 50;
        game.update(0.05, now, null);
        if (game.damageDealt > 0) {
          const bolt = game.effects.find((effect) => effect.kind === "bolt");
          const trailYs = bolt ? bolt.trail.map((point) => point.y) : [];
          landed = {
            id: kind,
            boltY: bolt ? bolt.y : null,
            foeY: foe.drawY,
            gap: bolt ? Math.abs(bolt.y - foe.drawY) : null,
            swayed: Math.abs(foe.drawY - castAt),
            speed: foe.speed,
            rosterSpeed: roster.speed,
            trail: trailYs.length,
            trailSpan: trailYs.length ? Math.max(...trailYs) - Math.min(...trailYs) : 0,
          };
        }
      }
      return landed || { id: kind, missed: true };
    }

    return ["bat", "lantern"].map(strike);
  });
  log("bolt-meets", report);
  for (const row of report) {
    expect(row.missing).toBeUndefined();
    expect(row.missed).toBeUndefined();
    expect(row.speed).toBe(row.rosterSpeed);
    expect(row.swayed).toBeGreaterThan(8);
    expect(row.trail).toBeGreaterThan(1);
    expect(row.trailSpan).toBeGreaterThan(4);
    expect(row.gap).toBeLessThan(4);
  }
});
