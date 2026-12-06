const MISSES_PER_LIFE = 3;
const STARTING_LIVES = 3;
const SWIPE_HOLD = 0.18;

const FRUIT_TYPES = ["apple", "orange", "lemon", "melon"];

function segmentHitsCircle(x1, y1, x2, y2, cx, cy, r) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSq = dx * dx + dy * dy;
  let t = 0;
  if (lengthSq > 1e-6) {
    t = ((cx - x1) * dx + (cy - y1) * dy) / lengthSq;
    t = Math.max(0, Math.min(1, t));
  }
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  return Math.hypot(px - cx, py - cy) <= r;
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
    this.pointerQueue = [];
    this.lastEventT = 0;
    this.resetRound();
  }

  resetRound() {
    this.score = 0;
    this.lives = STARTING_LIVES;
    this.misses = 0;
    this.slicedCount = 0;
    this.entities = [];
    this.floaters = [];
    this.trail = [];
    this.swipe = null;
    this.blade = null;
    this.lastBlade = null;
    this.bladeSpeed = 0;
    this.peakSpeed = 0;
    this.trace = [];
    this.shake = 0;
    this.palmHoldMs = 0;
    this.palmGap = 0;
    this.spawnIn = 0.35;
    this.time = 0;
    this.handDetected = false;
    this.landmarkCount = 0;
    this.palmOpen = false;
    this.rawLandmarks = null;
    this.fingertip = null;
    this.events = [];
    this.nextId = 1;
    this.pointerQueue.length = 0;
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
    this.resetRound();
    this.error = null;
    this.loadingMessage = "";
    this.phase = "playing";
    this.spawnToss();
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

  pointerMove(x, y, t) {
    if (this.mode !== "mouse") return;
    let time = t;
    if (time <= this.lastEventT) time = this.lastEventT + 8;
    this.lastEventT = time;
    this.pointerQueue.push({ x, y, t: time });
  }

  clearPointer() {
    this.pointerQueue.length = 0;
    this.lastBlade = null;
    this.blade = null;
    this.bladeSpeed = 0;
  }

  placeFruit(x, y, opts = {}) {
    const bomb = !!opts.bomb;
    const id = this.nextId++;
    this.entities.push({
      id,
      kind: bomb ? "bomb" : "fruit",
      fruit: bomb ? "bomb" : opts.fruit || "apple",
      x,
      y,
      vx: opts.vx ?? 0,
      vy: opts.vy ?? 0,
      r: opts.r ?? (bomb ? 34 : 42),
      rot: opts.rot ?? 0,
      vr: opts.vr ?? 0,
      sliced: false,
      frozen: opts.frozen !== false,
      life: 1,
      maxLife: 1,
    });
    return id;
  }

  spawnToss() {
    const alive = this.entities.filter((e) => e.kind === "fruit" || e.kind === "bomb").length;
    if (alive >= 7) return;
    const bomb = Math.random() < 0.13;
    const fruit = bomb ? "bomb" : FRUIT_TYPES[(Math.random() * FRUIT_TYPES.length) | 0];
    const r = fruit === "melon" ? 50 : bomb ? 34 : 30 + Math.random() * 10;
    const x = r + 24 + Math.random() * Math.max(40, this.width - r * 2 - 48);
    const y = this.height + r + 2;
    const upward = this.height * (0.95 + Math.random() * 0.28);
    const vx = ((this.width * 0.5 - x) / this.width) * 180 + (Math.random() * 2 - 1) * 70;
    this.entities.push({
      id: this.nextId++,
      kind: bomb ? "bomb" : "fruit",
      fruit,
      x,
      y,
      vx,
      vy: -upward,
      r,
      rot: Math.random() * Math.PI,
      vr: (Math.random() * 2 - 1) * 1.6,
      sliced: false,
      frozen: false,
      life: 1,
      maxLife: 1,
    });
  }

  update(dt, now, hand) {
    this.events = [];
    this.time += dt;
    this.handDetected = !!hand?.detected;
    this.landmarkCount = hand?.landmarkCount || 0;
    this.palmOpen = !!hand?.palmOpen;
    this.rawLandmarks = hand?.landmarks || null;
    this.fingertip = hand?.fingertip || null;

    if (this.phase === "playing" || this.phase === "gameover") {
      this.simulate(dt);
      this.shake = Math.max(0, this.shake - dt * 2.4);
      this.floaters.forEach((f) => {
        f.y -= 46 * dt;
        f.life -= dt;
      });
      this.floaters = this.floaters.filter((f) => f.life > 0);
      this.trail = this.trail.filter((p) => now - p.t < 520);
    }

    if (this.phase === "playing") {
      if (this.mode === "camera" && hand?.fingertip) {
        this.pushBlade(
          hand.fingertip.x * this.width,
          hand.fingertip.y * this.height,
          now,
        );
      } else if (this.mode === "mouse") {
        const points = this.pointerQueue.splice(0);
        if (!points.length) this.bladeSpeed = 0;
        for (const point of points) this.pushBlade(point.x, point.y, point.t);
      } else {
        this.blade = null;
        this.bladeSpeed = 0;
        this.lastBlade = null;
      }

      if (this.spawning) {
        this.spawnIn -= dt;
        if (this.spawnIn <= 0) {
          this.spawnToss();
          this.spawnIn = 0.75 + Math.random() * 0.65;
        }
      }
    } else if (this.phase !== "gameover") {
      this.blade = null;
    }

    if (this.phase === "gameover" && this.mode === "camera") {
      if (this.palmOpen) {
        this.palmGap = 0;
        this.palmHoldMs += dt * 1000;
        if (this.palmHoldMs >= 1000) this.restart();
      } else {
        this.palmGap += dt;
        if (this.palmGap > 0.18) this.palmHoldMs = 0;
      }
    }

    return this.events;
  }

  pushBlade(x, y, t) {
    const prev = this.lastBlade;
    if (prev) {
      const dt = (t - prev.t) / 1000;
      const dist = Math.hypot(x - prev.x, y - prev.y);
      // Detection can take longer than a display frame. Only a real gap
      // (hand left and came back) should break the swipe; a long segment
      // is how a fast swipe still hits fruit when frames are sparse.
      if (dt > 0.5) {
        this.trail = [];
        this.bladeSpeed = 0;
      } else if (dt > 0.0004) {
        const speed = dist / dt;
        this.bladeSpeed = speed;
        if (speed > this.peakSpeed) this.peakSpeed = speed;
        const threshold = Math.max(480, this.width * 0.4);
        if (speed >= threshold && dist >= 8) {
          this.sliceAlong(prev.x, prev.y, x, y);
        }
      }
    }
    this.blade = { x, y };
    this.lastBlade = { x, y, t };
    this.trace.push({ x, y, speed: this.bladeSpeed, t });
    if (this.trace.length > 90) this.trace.shift();
    this.trail.push({ x, y, t });
    if (this.trail.length > 32) this.trail.shift();
  }

  sliceAlong(x1, y1, x2, y2) {
    const hits = [];
    for (const entity of this.entities) {
      if (entity.kind !== "fruit" && entity.kind !== "bomb") continue;
      if (entity.sliced) continue;
      if (segmentHitsCircle(x1, y1, x2, y2, entity.x, entity.y, entity.r)) hits.push(entity);
    }
    for (const entity of hits) {
      entity.sliced = true;
      if (entity.kind === "bomb") this.cutBomb(entity);
      else this.cutFruit(entity, x2 - x1, y2 - y1);
    }
    if (hits.length) this.entities = this.entities.filter((entity) => !entity.sliced);
  }

  cutFruit(fruit, dx, dy) {
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length;
    const ny = dx / length;
    if (!this.swipe || this.time > this.swipe.until) this.swipe = { until: this.time + SWIPE_HOLD, count: 0 };
    this.swipe.count += 1;
    this.swipe.until = this.time + SWIPE_HOLD;
    const combo = this.swipe.count;
    const points = combo;
    this.score += points;
    this.slicedCount += 1;
    this.floaters.push({
      text: combo > 1 ? `+${points}  ×${combo}` : "+1",
      x: fruit.x,
      y: fruit.y - fruit.r,
      life: 0.75,
    });
    this.events.push("slice");

    for (const sign of [-1, 1]) {
      this.entities.push({
        id: this.nextId++,
        kind: "half",
        fruit: fruit.fruit,
        x: fruit.x + nx * sign * 6,
        y: fruit.y + ny * sign * 6,
        vx: nx * sign * 170 + (dx / length) * 90,
        vy: ny * sign * 150 - 120,
        r: fruit.r,
        rot: Math.atan2(dy, dx),
        vr: sign * 3.2,
        sign,
        sliced: false,
        frozen: false,
        life: 1.15,
        maxLife: 1.15,
      });
    }

    const count = fruit.fruit === "melon" ? 18 : 12;
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 90 + Math.random() * 280;
      this.entities.push({
        id: this.nextId++,
        kind: "particle",
        fruit: fruit.fruit,
        x: fruit.x,
        y: fruit.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        r: 2 + Math.random() * 3.2,
        rot: 0,
        vr: 0,
        sliced: false,
        frozen: false,
        life: 0.5 + Math.random() * 0.45,
        maxLife: 0.95,
      });
    }
  }

  cutBomb(bomb) {
    this.swipe = null;
    for (let i = 0; i < 22; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 80 + Math.random() * 340;
      this.entities.push({
        id: this.nextId++,
        kind: "particle",
        fruit: i % 3 === 0 ? "spark" : "bomb",
        x: bomb.x,
        y: bomb.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: 2 + Math.random() * 4,
        rot: 0,
        vr: 0,
        sliced: false,
        frozen: false,
        life: 0.4 + Math.random() * 0.35,
        maxLife: 0.75,
      });
    }
    this.loseLife("bomb");
  }

  loseLife(reason) {
    if (this.phase !== "playing") return;
    this.lives -= 1;
    this.swipe = null;
    this.shake = reason === "bomb" ? 1 : 0.45;
    this.events.push(reason === "bomb" ? "bomb" : "life");
    if (this.lives <= 0) {
      this.lives = 0;
      this.phase = "gameover";
      this.palmHoldMs = 0;
      this.palmGap = 0;
      this.events.push("gameover");
    }
  }

  simulate(dt) {
    const gravity = this.height * 2.05;
    for (const entity of this.entities) {
      if (entity.frozen) continue;
      entity.vy += gravity * dt;
      entity.x += entity.vx * dt;
      entity.y += entity.vy * dt;
      entity.rot += entity.vr * dt;
      if (entity.kind === "half" || entity.kind === "particle") entity.life -= dt;
    }

    if (this.phase === "playing") {
      for (const entity of this.entities) {
        if (entity.kind !== "fruit" || entity.frozen || entity.missed) continue;
        if (entity.y - entity.r > this.height + 8) {
          entity.missed = true;
          this.misses += 1;
          this.events.push("drop");
          if (this.misses >= MISSES_PER_LIFE) {
            this.misses = 0;
            this.loseLife("miss");
          }
        }
      }
    }

    this.entities = this.entities.filter((entity) => {
      if (entity.kind === "half" || entity.kind === "particle") {
        return entity.life > 0 && entity.y < this.height + 80;
      }
      if (entity.missed) return false;
      return entity.y < this.height + entity.r + 80;
    });
  }

  snapshot() {
    const combo = this.swipe && this.time <= this.swipe.until ? this.swipe.count : 0;
    return {
      phase: this.phase,
      mode: this.mode,
      modelLoaded: this.modelLoaded,
      modelDelegate: this.modelDelegate,
      handDetected: this.handDetected,
      landmarkCount: this.landmarkCount,
      palmOpen: this.palmOpen,
      fingertip: this.fingertip ? { x: this.fingertip.x, y: this.fingertip.y } : null,
      blade: this.blade ? { x: Math.round(this.blade.x), y: Math.round(this.blade.y) } : null,
      bladeSpeed: Math.round(this.bladeSpeed),
      peakSpeed: Math.round(this.peakSpeed),
      score: this.score,
      lives: this.lives,
      misses: this.misses,
      slicedCount: this.slicedCount,
      combo,
      fruitCount: this.entities.filter((e) => e.kind === "fruit").length,
      error: this.error ? { kind: this.error.kind, title: this.error.title } : null,
      loadingMessage: this.loadingMessage,
      palmHold: Math.min(1, this.palmHoldMs / 1000),
      width: this.width,
      height: this.height,
    };
  }
}
