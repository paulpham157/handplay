import {
  SEALS,
  SPELLS,
  classifySeal,
  exactSpell,
  isPrefix,
  sealName,
} from "./seals.js?v=match1";
import { kindForSpawn, monsterById } from "./monsters.js";

const STARTING_LIVES = 3;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function segmentHitsCircle(x1, y1, x2, y2, cx, cy, r) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;
  let t = 0;
  if (lengthSq > 1e-6) {
    t = ((cx - x1) * dx + (cy - y1) * dy) / lengthSq;
    t = clamp(t, 0, 1);
  }
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  return Math.hypot(px - cx, py - cy) <= r;
}

function timeInBand(start, end, cycle, band) {
  let span = end - start;
  if (!(span > 0) || !(cycle > 0) || !(band > 0)) return 0;
  if (band >= cycle) return span;
  const whole = Math.floor(span / cycle);
  let covered = whole * band;
  span -= whole * cycle;
  let pos = start % cycle;
  if (pos < 0) pos += cycle;
  const first = Math.min(span, cycle - pos);
  const lead = Math.min(pos + first, band) - pos;
  if (lead > 0) covered += lead;
  const rest = span - first;
  if (rest > 0) covered += Math.min(rest, band);
  return covered;
}

export class Game {
  constructor() {
    this.phase = "menu";
    this.mode = null;
    this.width = 1280;
    this.height = 720;
    this.modelLoaded = false;
    this.modelDelegate = null;
    this.loadingMessage = "";
    this.error = null;
    this.spawning = true;
    this.pads = [];
    this.resetRound();
  }

  resetRound() {
    this.score = 0;
    this.lives = STARTING_LIVES;
    this.defeats = 0;
    this.damageDealt = 0;
    this.spellsCast = 0;
    this.lastSpell = null;
    this.enemies = [];
    this.effects = [];
    this.floaters = [];
    this.sequence = [];
    this.sequenceMatches = [];
    this.sequenceTimer = 0;
    this.commits = [];
    this.banner = null;
    this.shake = 0;
    this.time = 0;
    this.spawnIn = 1.5;
    this.spawned = 0;
    this.shieldCharges = 0;
    this.shieldTimer = 0;
    this.wardX = 112;
    this.handCount = 0;
    this.hands = [];
    this.frameWidth = 0;
    this.frameHeight = 0;
    this.sealId = null;
    this.sealName = null;
    this.sealConfidence = 0;
    this.sealStable = false;
    this.sealFeatures = null;
    this.pressedPad = null;
    this.pressedUntil = 0;
    this.practiced = Object.fromEntries(SEALS.map((seal) => [seal.id, false]));
    this.events = [];
    this.sealQueue = [];
    this.nextId = 1;
    this.pending = null;
    this.pendingCount = 0;
    this.pendingSamples = [];
    this.badRun = 0;
    this.latched = null;
    this.liveMiss = 0;
    this.lastCommitAt = -1;
    this.lastCommitId = null;
  }

  setLoading(message) {
    this.phase = "loading";
    this.loadingMessage = message;
    this.error = null;
  }

  setError(kind, title, body) {
    this.phase = "error";
    this.error = { kind, title, body };
  }

  start() {
    const practiced = this.practiced;
    this.resetRound();
    this.practiced = practiced;
    this.error = null;
    this.loadingMessage = "";
    this.phase = "playing";
  }

  startPractice() {
    this.resetRound();
    this.error = null;
    this.loadingMessage = "";
    this.phase = "practice";
  }

  restart() {
    const mode = this.mode;
    const modelLoaded = this.modelLoaded;
    const modelDelegate = this.modelDelegate;
    this.start();
    this.mode = mode;
    this.modelLoaded = modelLoaded;
    this.modelDelegate = modelDelegate;
  }

  setSpawning(on) {
    this.spawning = !!on;
  }

  clearEnemies() {
    this.enemies = [];
  }

  inputSeal(id) {
    if (!SEALS.some((seal) => seal.id === id)) return;
    if (this.phase !== "playing" && this.phase !== "practice") return;
    this.sealQueue.push(id);
  }

  placeEnemy(x, y, opts = {}) {
    const hp = opts.hp ?? 2;
    const kind = opts.kind || "wisp";
    const roster = monsterById(kind);
    const enemy = {
      id: this.nextId++,
      kind,
      x,
      y,
      drawY: y,
      hp,
      maxHp: opts.maxHp ?? hp,
      speed: opts.speed ?? 0,
      r: opts.r ?? roster?.r ?? 22,
      hover: opts.hover === true,
      phase: Math.random() * Math.PI * 2,
      push: 0,
      flash: 0,
      dead: false,
    };
    this.enemies.push(enemy);
    return enemy.id;
  }

  update(dt, now, vision) {
    this.events = [];
    this.time += dt;
    this.wardX = Math.round(clamp(this.width * 0.09, 96, 140));

    if (this.mode !== "camera") {
      this.sealConfidence = Math.max(0, this.sealConfidence - dt * 0.35);
      if (this.sealConfidence <= 0.02) {
        this.sealId = null;
        this.sealName = null;
        this.sealStable = false;
      }
    }

    if (this.phase === "playing" || this.phase === "practice") {
      while (this.sealQueue.length) this.applySeal(this.sealQueue.shift(), "keys");
      if (vision) this.applyVision(vision);
      else if (this.mode === "camera") this.noteVisionMiss();

      if (this.sequence.length) {
        this.sequenceTimer -= dt;
        if (this.sequenceTimer <= 0) {
          this.sequence = [];
          this.sequenceMatches = [];
        }
      }
    } else {
      this.sealQueue.length = 0;
    }

    if (this.shieldTimer > 0) {
      this.shieldTimer = Math.max(0, this.shieldTimer - dt);
      if (this.shieldTimer <= 0) this.shieldCharges = 0;
    }

    if (this.phase === "playing" || this.phase === "practice" || this.phase === "gameover") {
      this.moveEnemies(dt);
      this.advanceEffects(dt);
      if (this.phase === "playing") this.resolveBreach();
      this.enemies = this.enemies.filter((enemy) => !enemy.dead);
      if (this.phase === "playing" && this.spawning) this.maybeSpawn(dt);
    }

    this.floaters.forEach((floater) => {
      floater.y -= 36 * dt;
      floater.life -= dt;
    });
    this.floaters = this.floaters.filter((floater) => floater.life > 0).slice(-16);
    if (this.banner) {
      this.banner.life -= dt;
      if (this.banner.life <= 0) this.banner = null;
    }
    this.shake = Math.max(0, this.shake - dt * 2.2);
    if (this.time > this.pressedUntil) this.pressedPad = null;
    return this.events;
  }

  applyVision(vision) {
    const hands = vision.hands || [];
    this.hands = hands;
    this.handCount = hands.length;
    this.frameWidth = vision.frameWidth || 0;
    this.frameHeight = vision.frameHeight || 0;
    let result;
    try {
      result = classifySeal(hands, {
        width: this.frameWidth,
        height: this.frameHeight,
      });
    } catch (error) {
      console.warn("[sealcraft] classify failed", error);
      result = { id: null, name: null, confidence: 0, features: null };
    }
    this.sealFeatures = result.features;
    const good = result.id && result.confidence >= 0.58;
    if (good) {
      this.sealId = result.id;
      this.sealName = result.name;
      this.sealConfidence = result.confidence;
      this.liveMiss = 0;
      if (result.id === this.pending) {
        this.pendingCount += 1;
        this.pendingSamples.push(result.confidence);
      } else {
        this.pending = result.id;
        this.pendingCount = 1;
        this.pendingSamples = [result.confidence];
      }
      this.badRun = 0;
      this.sealStable = this.pendingCount >= 4;
      if (this.sealStable && this.pending !== this.latched) {
        const samples = this.pendingSamples.slice(0, 4);
        const match = samples.reduce((sum, value) => sum + value, 0) / samples.length;
        this.latched = this.pending;
        this.applySeal(this.pending, "camera", match);
      }
    } else {
      this.noteVisionMiss(result);
    }
  }

  noteVisionMiss(result) {
    this.liveMiss += 1;
    this.badRun += 1;
    if (result?.features) this.sealFeatures = result.features;
    if (this.liveMiss >= 3) {
      this.sealId = null;
      this.sealName = null;
      this.sealConfidence = 0;
      this.sealStable = false;
    } else {
      this.sealConfidence *= 0.86;
      this.sealStable = false;
    }
    if (this.badRun >= 3) {
      this.pending = null;
      this.pendingCount = 0;
      this.pendingSamples = [];
      this.latched = null;
    }
    if (!result) {
      this.handCount = 0;
      this.hands = [];
    }
  }

  applySeal(id, source, match = 1) {
    if (id === this.lastCommitId && this.time - this.lastCommitAt < 0.16) return;
    this.lastCommitAt = this.time;
    this.lastCommitId = id;
    this.pressedPad = id;
    this.pressedUntil = this.time + 0.18;
    this.commits.push(id);
    if (this.commits.length > 12) this.commits.shift();
    this.events.push("seal");
    if (this.phase === "practice") this.practiced[id] = true;
    const committed = source === "keys" ? 1 : match;
    if (source === "keys") {
      this.sealId = id;
      this.sealName = sealName(id);
      this.sealConfidence = 1;
      this.sealStable = true;
    }

    this.sequence.push(id);
    this.sequenceMatches.push(committed);
    const spell = exactSpell(this.sequence);
    if (spell) {
      const power = this.sequenceMatches.reduce((sum, value) => sum + value, 0) / this.sequenceMatches.length;
      this.cast(spell, power);
      this.sequence = [];
      this.sequenceMatches = [];
      this.sequenceTimer = 0;
      return;
    }
    if (!isPrefix(this.sequence)) {
      if (isPrefix([id])) {
        this.sequence = [id];
        this.sequenceMatches = [committed];
      } else {
        this.sequence = [];
        this.sequenceMatches = [];
      }
    }
    if (this.sequence.length > 3) {
      this.sequence = this.sequence.slice(-3);
      this.sequenceMatches = this.sequenceMatches.slice(-3);
    }
    this.sequenceTimer = this.sequence.length ? 5 : 0;
  }

  cast(spell, power = 1) {
    this.lastSpell = spell.id;
    this.spellsCast += 1;
    const percent = Math.round(power * 100);
    this.banner = { text: `${spell.name} ${percent}%`, life: 1.2, max: 1.2, color: spell.color };
    this.events.push(spell.id);
    if (spell.id === "ember") this.castEmber(power);
    else if (spell.id === "storm") this.castStorm(power);
    else if (spell.id === "aegis") this.castAegis(power);
    else if (spell.id === "gale") this.castGale(power);
  }

  foremost() {
    let best = null;
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      if (!best || enemy.x < best.x) best = enemy;
    }
    return best;
  }

  castEmber(power = 1) {
    const target = this.foremost();
    const y = target ? target.drawY : this.height * 0.46;
    this.effects.push({
      kind: "bolt",
      x: this.wardX + 28,
      y,
      vx: 1180,
      damage: 3 * power,
      life: 1.5,
      max: 1.5,
      trail: [],
      spent: false,
    });
  }

  castStorm(power = 1) {
    this.shake = Math.max(this.shake, 0.35);
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      this.effects.push({
        kind: "lightning",
        x: enemy.x,
        y: enemy.drawY,
        life: 0.42,
        max: 0.42,
        seed: Math.random() * 20,
      });
      this.hurt(enemy, 2 * power);
    }
  }

  castAegis(power = 1) {
    this.shieldCharges = 1;
    this.shieldTimer = 8 * power;
    this.effects.push({
      kind: "ring",
      x: this.wardX,
      y: this.height * 0.46,
      life: 0.7,
      max: 0.7,
      power,
    });
  }

  castGale(power = 1) {
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      this.hurt(enemy, power);
      enemy.x += 120 * power;
      enemy.push = 0.5 * power;
    }
    this.effects.push({ kind: "gust", x: this.wardX, y: this.height * 0.4, life: 0.48, max: 0.48 });
    this.effects.push({ kind: "gust", x: this.wardX + 20, y: this.height * 0.54, life: 0.48, max: 0.48 });
  }

  hurt(enemy, amount) {
    if (enemy.dead || amount <= 0) return;
    const dealt = Math.min(enemy.hp, amount);
    enemy.hp -= dealt;
    this.damageDealt += dealt;
    enemy.flash = 0.16;
    this.events.push("hit");
    if (enemy.hp <= 0) {
      enemy.dead = true;
      this.score += 10;
      this.defeats += 1;
      this.events.push("defeat");
      this.floaters.push({ text: "+10", x: enemy.x, y: enemy.drawY - enemy.r, life: 0.8 });
      this.burst(enemy.x, enemy.drawY, monsterById(enemy.kind)?.color || "#c9c2ff");
    } else {
      this.floaters.push({ text: `-${dealt}`, x: enemy.x, y: enemy.drawY - enemy.r, life: 0.7 });
    }
  }

  burst(x, y, color) {
    for (let i = 0; i < 10; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 50 + Math.random() * 170;
      this.effects.push({
        kind: "spark",
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.32 + Math.random() * 0.28,
        max: 0.6,
        color,
        r: 2 + Math.random() * 2.4,
      });
    }
  }

  moveEnemies(dt) {
    const pace = clamp(1 + this.spawned * 0.035, 1, 1.65);
    for (const enemy of this.enemies) {
      if (enemy.push > 0) {
        enemy.x += 240 * dt;
        enemy.push -= dt;
      } else {
        enemy.x -= this.forwardStep(enemy, dt) * pace;
      }
      enemy.drawY = this.laneY(enemy);
      enemy.flash = Math.max(0, enemy.flash - dt);
    }
  }

  forwardStep(enemy, dt) {
    const speed = enemy.speed;
    if (!enemy.hover) return speed * dt;
    const end = this.time + enemy.phase;
    const start = end - dt;
    if (enemy.kind === "toad") {
      const cycle = 1;
      const leap = 0.25;
      const jumping = Math.min(dt, Math.max(0, timeInBand(start, end, cycle, leap)));
      return speed * (cycle / leap) * jumping;
    }
    if (enemy.kind === "hound") {
      const trot = 1.25;
      const sprint = 0.75;
      const cycle = trot + sprint;
      const easy = 0.62;
      const fast = 1.68;
      const share = speed * cycle / (trot * easy + sprint * fast);
      const trotting = Math.min(dt, Math.max(0, timeInBand(start, end, cycle, trot)));
      return share * (easy * trotting + fast * (dt - trotting));
    }
    return speed * dt;
  }

  laneY(enemy) {
    if (!enemy.hover) return enemy.y;
    const floor = 150;
    const ceiling = this.height - 108;
    const span = Math.max(0, ceiling - floor);
    const center = floor + span / 2;
    const phase = this.time + enemy.phase;
    let y = enemy.y;
    if (enemy.kind === "wisp") y = enemy.y + Math.sin(phase * 2.3) * 7;
    else if (enemy.kind === "bat") y = center + Math.sin(phase * 2.6) * span * 0.46;
    else if (enemy.kind === "serpent") y = enemy.y + Math.sin(phase * 7.5) * 18;
    else if (enemy.kind === "lantern") y = center + Math.sin(phase * 0.55) * span * 0.4;
    return clamp(y, floor, ceiling);
  }

  resolveBreach() {
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      if (enemy.x - enemy.r > this.wardX) continue;
      if (this.shieldCharges > 0) {
        this.shieldCharges -= 1;
        this.events.push("block");
        this.hurt(enemy, enemy.hp);
      } else {
        enemy.dead = true;
        this.loseLife();
      }
    }
  }

  loseLife() {
    if (this.phase !== "playing") return;
    this.lives -= 1;
    this.shake = 0.75;
    this.events.push("life");
    if (this.lives <= 0) {
      this.lives = 0;
      this.phase = "gameover";
      this.events.push("gameover");
    }
  }

  advanceEffects(dt) {
    for (const effect of this.effects) {
      effect.life -= dt;
      if (effect.kind === "bolt" && !effect.spent) {
        const x0 = effect.x;
        const y0 = effect.y;
        effect.x += effect.vx * dt;
        const lead = this.foremost();
        if (lead) effect.y = lead.drawY;
        effect.trail.push({ x: effect.x, y: effect.y });
        if (effect.trail.length > 9) effect.trail.shift();
        if (lead && segmentHitsCircle(x0, y0, effect.x, effect.y, lead.x, lead.drawY, lead.r + 16)) {
          effect.spent = true;
          effect.life = Math.min(effect.life, 0.08);
          this.hurt(lead, effect.damage);
          this.burst(lead.x, lead.drawY, "#ffb089");
        }
      } else if (effect.kind === "spark") {
        effect.x += effect.vx * dt;
        effect.y += effect.vy * dt;
        effect.vy += 30 * dt;
      } else if (effect.kind === "gust") {
        effect.x += 520 * dt;
      }
    }
    this.effects = this.effects.filter((effect) => effect.life > 0);
  }

  maybeSpawn(dt) {
    this.spawnIn -= dt;
    if (this.spawnIn > 0 || this.enemies.length >= 4) return;
    this.spawnEnemy();
    this.spawnIn = Math.max(1.15, 2.45 - this.spawned * 0.07);
  }

  spawnEnemy() {
    const monster = kindForSpawn(this.spawned);
    const top = 210;
    const bottom = Math.max(top + 40, this.height - 168);
    const enemy = {
      id: this.nextId++,
      kind: monster.id,
      x: this.width + 36,
      y: top + Math.random() * (bottom - top),
      drawY: 0,
      hp: monster.hp,
      maxHp: monster.hp,
      speed: monster.speed,
      r: monster.r,
      hover: true,
      phase: Math.random() * Math.PI * 2,
      push: 0,
      flash: 0,
      dead: false,
    };
    enemy.drawY = this.laneY(enemy);
    this.enemies.push(enemy);
    this.spawned += 1;
  }

  snapshot() {
    return {
      phase: this.phase,
      mode: this.mode,
      modelLoaded: this.modelLoaded,
      modelDelegate: this.modelDelegate,
      handDetected: this.handCount > 0,
      handCount: this.handCount,
      landmarkCounts: this.hands.map((hand) => hand.landmarks.length),
      sealId: this.sealId,
      sealName: this.sealName,
      sealConfidence: Math.round(this.sealConfidence * 1000) / 1000,
      sealStable: this.sealStable,
      sealFeatures: this.sealFeatures,
      sequence: this.sequence.slice(),
      commits: this.commits.slice(),
      lastSpell: this.lastSpell,
      spellsCast: this.spellsCast,
      score: this.score,
      lives: this.lives,
      damageDealt: this.damageDealt,
      defeats: this.defeats,
      shield: this.shieldCharges,
      enemies: this.enemies.map((enemy) => ({
        id: enemy.id,
        kind: enemy.kind,
        x: Math.round(enemy.x),
        y: Math.round(enemy.drawY),
        hp: enemy.hp,
        maxHp: enemy.maxHp,
      })),
      practiced: { ...this.practiced },
      error: this.error ? { kind: this.error.kind, title: this.error.title } : null,
      loadingMessage: this.loadingMessage,
      width: this.width,
      height: this.height,
      spells: SPELLS.map((spell) => ({ id: spell.id, name: spell.name, seals: spell.seals.slice() })),
      seals: SEALS.map((seal) => ({ id: seal.id, name: seal.name, key: seal.key })),
    };
  }
}
