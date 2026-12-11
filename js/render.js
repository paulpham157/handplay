import { SEALS, SPELLS, prefixedSpell } from "./seals.js?v=match1";

const poseImages = Object.fromEntries(
  SEALS.map((seal) => {
    const img = new Image();
    img.src = new URL(`../img/seals/${seal.id}.png?v=zodiac13`, import.meta.url).href;
    return [seal.id, img];
  }),
);

let poseBuffer = null;

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function layout(game) {
  const w = game.width;
  const h = game.height;
  const narrow = w < 900;
  const cols = 6;
  const rows = 2;
  const gap = 8;
  const rowGap = 8;
  const padH = Math.max(72, Math.min(96, h * 0.105));
  const blockH = rows * padH + rowGap;
  const padTop = h - blockH - 12;
  const previewW = Math.round(narrow ? Math.min(150, Math.max(112, w * 0.36)) : Math.max(176, Math.min(248, w * 0.19)));
  const previewH = Math.round(previewW * 0.72);
  const previewX = 16;
  const previewY = Math.max(168, padTop - previewH - 10);
  const padsLeft = !narrow && game.mode === "camera" ? previewX + previewW + 18 : 16;
  const padW = Math.max(36, (w - 16 - padsLeft - gap * (cols - 1)) / cols);
  game.pads = SEALS.map((seal, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    return {
      id: seal.id,
      name: seal.name,
      key: seal.key,
      hint: seal.hint,
      x: padsLeft + col * (padW + gap),
      y: padTop + row * (padH + rowGap),
      w: padW,
      h: padH,
    };
  });
  game.layout = { previewX, previewY, previewW, previewH, padY: padTop, padH: blockH };
}

function drawBackground(ctx, game) {
  const { width: w, height: h, time } = game;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#141822");
  sky.addColorStop(0.55, "#1b1422");
  sky.addColorStop(1, "#241610");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(game.wardX, h * 0.46, 20, game.wardX, h * 0.46, w * 0.42);
  glow.addColorStop(0, "rgba(240, 194, 122, 0.14)");
  glow.addColorStop(1, "rgba(240, 194, 122, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 16; i += 1) {
    const x = ((i * 137 + time * (6 + (i % 4))) % (w + 30)) - 15;
    const y = (i * 67) % Math.max(1, h - 140);
    ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.28)" : "rgba(240, 194, 122, 0.2)";
    ctx.fillRect(x, y + 150, 2, 2);
  }
  ctx.restore();
}

function drawWard(ctx, game) {
  const x = game.wardX;
  const y = game.height * 0.46;
  const r = 46;
  const active = game.shieldCharges > 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = active ? "rgba(142, 240, 208, 0.95)" : "rgba(240, 194, 122, 0.8)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
  ctx.stroke();
  const spin = game.time * (active ? 0.8 : 0.25);
  for (let i = 0; i < 8; i += 1) {
    const angle = spin + (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * r * 0.72, Math.sin(angle) * r * 0.72);
    ctx.lineTo(Math.cos(angle) * r * 0.9, Math.sin(angle) * r * 0.9);
    ctx.stroke();
  }
  ctx.fillStyle = active ? "rgba(142, 240, 208, 0.18)" : "rgba(240, 194, 122, 0.08)";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawEnemy(ctx, enemy) {
  const y = enemy.drawY;
  ctx.save();
  ctx.translate(enemy.x, y);
  if (enemy.flash > 0) ctx.globalAlpha = 0.55 + enemy.flash * 2;
  if (enemy.kind === "brute") {
    const g = ctx.createLinearGradient(-enemy.r, -enemy.r, enemy.r, enemy.r);
    g.addColorStop(0, "#e39a86");
    g.addColorStop(1, "#7a3428");
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const angle = -Math.PI / 2 + (i / 6) * Math.PI * 2;
      const px = Math.cos(angle) * enemy.r;
      const py = Math.sin(angle) * enemy.r * 0.92;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else {
    const g = ctx.createRadialGradient(-6, -8, 4, 0, 0, enemy.r);
    g.addColorStop(0, "#f4f1ff");
    g.addColorStop(0.45, "#8d7cff");
    g.addColorStop(1, "#3a2d78");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, enemy.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(12, 8, 16, 0.75)";
  ctx.beginPath();
  ctx.arc(-enemy.r * 0.28, -enemy.r * 0.08, 2.4, 0, Math.PI * 2);
  ctx.arc(enemy.r * 0.28, -enemy.r * 0.08, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const barW = Math.max(28, enemy.r * 1.7);
  const ratio = Math.max(0, enemy.hp / enemy.maxHp);
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  roundRect(ctx, enemy.x - barW / 2, y - enemy.r - 14, barW, 5, 3);
  ctx.fill();
  ctx.fillStyle = ratio > 0.4 ? "#8ef0d0" : "#ff8a6a";
  roundRect(ctx, enemy.x - barW / 2, y - enemy.r - 14, barW * ratio, 5, 3);
  ctx.fill();
}

function drawEffects(ctx, game) {
  for (const effect of game.effects) {
    const alpha = Math.max(0, effect.life / (effect.max || effect.life || 1));
    if (effect.kind === "bolt") {
      ctx.save();
      ctx.lineCap = "round";
      const trail = effect.trail.length ? effect.trail : [{ x: effect.x, y: effect.y }];
      for (let i = 1; i < trail.length; i += 1) {
        const t = i / trail.length;
        ctx.strokeStyle = `rgba(255, ${140 + t * 80}, 80, ${0.25 + t * 0.7})`;
        ctx.lineWidth = 3 + t * 8;
        ctx.beginPath();
        ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
        ctx.lineTo(trail[i].x, trail[i].y);
        ctx.stroke();
      }
      const head = ctx.createRadialGradient(effect.x, effect.y, 2, effect.x, effect.y, 18);
      head.addColorStop(0, "#fff6ea");
      head.addColorStop(0.4, "#ffb089");
      head.addColorStop(1, "rgba(255, 90, 40, 0)");
      ctx.fillStyle = head;
      ctx.beginPath();
      ctx.arc(effect.x, effect.y, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (effect.kind === "spark") {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = effect.color || "#ffb089";
      ctx.beginPath();
      ctx.arc(effect.x, effect.y, effect.r || 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (effect.kind === "lightning") {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = "#e7ecff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      let x = effect.x;
      let y = 150;
      ctx.moveTo(x, y);
      const steps = 7;
      for (let i = 1; i <= steps; i += 1) {
        const ny = 150 + ((effect.y - 150) * i) / steps;
        const jolt = Math.sin(effect.seed * 3 + i * 2.2) * 16;
        x = effect.x + jolt;
        ctx.lineTo(x, ny);
      }
      ctx.stroke();
      ctx.restore();
    } else if (effect.kind === "ring") {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = "#8ef0d0";
      ctx.lineWidth = 3;
      ctx.beginPath();
      const ring = effect.power ?? 1;
      ctx.arc(effect.x, effect.y, (46 + (1 - alpha) * 28) * ring, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (effect.kind === "gust") {
      ctx.save();
      ctx.globalAlpha = alpha * 0.8;
      ctx.strokeStyle = "#d7efe6";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(effect.x, effect.y);
      ctx.bezierCurveTo(effect.x + 40, effect.y - 10, effect.x + 70, effect.y + 8, effect.x + 120, effect.y);
      ctx.stroke();
      ctx.restore();
    }
  }
}

function nextSealId(game) {
  const spell = prefixedSpell(game.sequence);
  if (!spell) return null;
  return spell.seals[game.sequence.length] || null;
}

function drawRecipes(ctx, game) {
  const narrow = game.width < 900;
  const progress = prefixedSpell(game.sequence);
  const cols = narrow ? 2 : SPELLS.length;
  const colW = game.width / cols;
  const nameY = 118;
  const icon = narrow ? 52 : 68;
  const rowH = narrow ? icon + 36 : 0;
  SPELLS.forEach((spell, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = col * colW;
    const y = nameY + row * rowH;
    const cx = x + colW / 2;
    const active = progress?.id === spell.id;
    if (active) {
      ctx.fillStyle = "rgba(240, 194, 122, 0.12)";
      roundRect(ctx, x + 8, y - 18, colW - 16, icon + 32, 10);
      ctx.fill();
    }
    ctx.textAlign = "center";
    ctx.fillStyle = active ? "#f0c27a" : "#f6f1e7";
    ctx.font = "600 14px 'Avenir Next', 'Segoe UI', sans-serif";
    ctx.fillText(spell.name, cx, y);
    drawRecipePoses(ctx, spell, game, cx, y + 8, icon);
  });
  const rows = Math.ceil(SPELLS.length / cols);
  return nameY + (rows - 1) * rowH + icon + 16;
}

function drawRecipePoses(ctx, spell, game, cx, y, icon) {
  const gap = 14;
  const total = spell.seals.length * icon + (spell.seals.length - 1) * gap;
  let x = cx - total / 2;
  const active = prefixedSpell(game.sequence)?.id === spell.id;
  spell.seals.forEach((id, index) => {
    let color = "rgba(246, 241, 231, 0.92)";
    if (active && index < game.sequence.length) color = "#8ef0d0";
    else if (active && index === game.sequence.length) color = "#f0c27a";
    drawPoseIcon(ctx, id, x, y, icon, icon, color);
    if (index < spell.seals.length - 1) {
      ctx.fillStyle = "rgba(246, 241, 231, 0.45)";
      ctx.beginPath();
      ctx.arc(x + icon + gap / 2, y + icon / 2, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    x += icon + gap;
  });
}

function drawBanner(ctx, game) {
  if (!game.banner) return;
  const alpha = Math.max(0, Math.min(1, game.banner.life / 0.35));
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.fillStyle = game.banner.color || "#f6f1e7";
  ctx.font = "600 42px Palatino, Georgia, serif";
  ctx.fillText(game.banner.text, game.width / 2, game.height * 0.4);
  ctx.restore();
}

function drawHud(ctx, game) {
  const { width } = game;
  ctx.save();
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(246, 241, 231, 0.62)";
  ctx.font = "600 12px 'Avenir Next', 'Segoe UI', sans-serif";
  ctx.fillText("SCORE", 24, 28);
  ctx.fillStyle = "#f6f1e7";
  ctx.font = "500 36px Palatino, Georgia, serif";
  ctx.fillText(String(game.score), 24, 62);

  ctx.textAlign = "right";
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(width - 28 - i * 22, 40, 7, 0, Math.PI * 2);
    ctx.fillStyle = i < game.lives ? "#ff6b6b" : "rgba(255,255,255,0.16)";
    ctx.fill();
  }
  ctx.font = "600 12px 'Avenir Next', 'Segoe UI', sans-serif";
  ctx.fillStyle = "rgba(246, 241, 231, 0.62)";
  ctx.fillText("LIVES", width - 24, 64);
  if (game.shieldCharges > 0) {
    ctx.fillStyle = "#8ef0d0";
    ctx.fillText("SHELL", width - 24, 82);
  }

  ctx.textAlign = "center";
  if (game.sealId) {
    const live = game.sealStable ? "#f0c27a" : "rgba(246, 241, 231, 0.8)";
    drawPoseIcon(ctx, game.sealId, width / 2 - 18, 4, 36, 36, live);
  }
  const meterW = 168;
  const meterX = width / 2 - meterW / 2;
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  roundRect(ctx, meterX, 48, meterW, 8, 4);
  ctx.fill();
  const fill = Math.max(0, Math.min(1, game.sealConfidence || 0));
  ctx.fillStyle = fill >= 0.6 ? "#8ef0d0" : "#f0c27a";
  roundRect(ctx, meterX, 48, Math.max(0, meterW * fill), 8, 4);
  ctx.fill();
  const markX = meterX + meterW * 0.6;
  ctx.fillStyle = "#f6f1e7";
  ctx.fillRect(markX - 1, 45, 2, 14);
  if (width >= 640) {
    ctx.font = "12px 'Avenir Next', 'Segoe UI', sans-serif";
    ctx.fillStyle = "rgba(246, 241, 231, 0.7)";
    ctx.fillText(`${Math.round(fill * 100)}%`, width / 2 + meterW / 2 + 28, 56);
  }

  if (game.sequence.length) {
    const icon = 36;
    const gap = 8;
    const total = game.sequence.length * icon + gap * (game.sequence.length - 1);
    let x = width / 2 - total / 2;
    game.sequence.forEach((id) => {
      ctx.fillStyle = "rgba(240, 194, 122, 0.16)";
      roundRect(ctx, x, 68, icon, icon, 10);
      ctx.fill();
      drawPoseIcon(ctx, id, x + 3, 71, icon - 6, icon - 6, "#f0c27a");
      x += icon + gap;
    });
  }

  drawRecipes(ctx, game);

  for (const floater of game.floaters) {
    ctx.globalAlpha = Math.max(0, floater.life / 0.8);
    ctx.textAlign = "center";
    ctx.fillStyle = "#f6f1e7";
    ctx.font = "700 22px Palatino, Georgia, serif";
    ctx.fillText(floater.text, floater.x, floater.y);
  }
  ctx.restore();
}

function drawSkeleton(ctx, landmarks, pw, ph, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const [a, b] of HAND_CONNECTIONS) {
    ctx.moveTo(landmarks[a].x * pw, landmarks[a].y * ph);
    ctx.lineTo(landmarks[b].x * pw, landmarks[b].y * ph);
  }
  ctx.stroke();
  for (let i = 0; i < landmarks.length; i += 1) {
    const tip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
    ctx.fillStyle = tip ? "#ffe7a8" : "#ffffff";
    ctx.beginPath();
    ctx.arc(landmarks[i].x * pw, landmarks[i].y * ph, tip ? 3.4 : 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPreview(ctx, game, video) {
  const { previewX: x, previewY: y, previewW: pw, previewH: ph } = game.layout;
  ctx.save();
  ctx.fillStyle = "rgba(8, 10, 16, 0.55)";
  roundRect(ctx, x - 8, y - 28, pw + 16, ph + 40, 14);
  ctx.fill();
  const ready = game.handCount >= 2;
  ctx.fillStyle = ready ? "#8ef0d0" : "#f0c27a";
  ctx.font = "600 13px 'Avenir Next', 'Segoe UI', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(ready ? "Both hands" : game.handCount === 1 ? "One hand" : "No hands", x, y - 10);

  roundRect(ctx, x, y, pw, ph, 12);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "#12141c";
  ctx.fillRect(x, y, pw, ph);
  const sourceWidth = video?.videoWidth || video?.width || 0;
  const sourceHeight = video?.videoHeight || video?.height || 0;
  if (sourceWidth > 0 && sourceHeight > 0) {
    ctx.translate(x + pw, y);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, pw, ph);
    const colors = ["#8ef0d0", "#f0c27a"];
    game.hands.forEach((hand, index) => {
      if (hand.landmarks?.length >= 21) drawSkeleton(ctx, hand.landmarks, pw, ph, colors[index % 2]);
    });
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(240, 194, 122, 0.7)";
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, pw, ph, 12);
  ctx.stroke();
  ctx.restore();
}

function drawPoseIcon(ctx, id, x, y, w, h, color) {
  const img = poseImages[id];
  if (!img || !img.complete || !img.naturalWidth || w < 8 || h < 8) return;
  const scale = Math.min(w / img.naturalWidth, h / img.naturalHeight);
  const dw = Math.max(1, Math.round(img.naturalWidth * scale));
  const dh = Math.max(1, Math.round(img.naturalHeight * scale));
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  if (!poseBuffer) poseBuffer = document.createElement("canvas");
  if (poseBuffer.width < dw || poseBuffer.height < dh) {
    poseBuffer.width = Math.max(poseBuffer.width, dw);
    poseBuffer.height = Math.max(poseBuffer.height, dh);
  }
  const off = poseBuffer.getContext("2d");
  off.clearRect(0, 0, dw, dh);
  off.globalCompositeOperation = "source-over";
  off.globalAlpha = 1;
  off.drawImage(img, 0, 0, dw, dh);
  if (color === "#f0c27a" || color === "#8ef0d0") {
    off.globalCompositeOperation = "source-atop";
    off.fillStyle = color;
    off.globalAlpha = 0.4;
    off.fillRect(0, 0, dw, dh);
  }
  ctx.drawImage(poseBuffer, 0, 0, dw, dh, dx, dy, dw, dh);
}

function drawKeyCap(ctx, key, x, y) {
  ctx.save();
  ctx.fillStyle = "rgba(8, 10, 16, 0.78)";
  roundRect(ctx, x, y, 18, 16, 5);
  ctx.fill();
  ctx.fillStyle = "#f0c27a";
  ctx.font = "700 11px 'Avenir Next', 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(key), x + 9, y + 8);
  ctx.restore();
}

function drawPads(ctx, game) {
  const nextId = nextSealId(game);
  for (const pad of game.pads) {
    const held = pad.id === game.sealId || pad.id === game.pressedPad;
    const next = pad.id === nextId;
    ctx.fillStyle = next ? "rgba(240, 194, 122, 0.22)" : held ? "rgba(142, 240, 208, 0.16)" : "rgba(8, 10, 16, 0.55)";
    roundRect(ctx, pad.x, pad.y, pad.w, pad.h, 12);
    ctx.fill();
    ctx.strokeStyle = next ? "#f0c27a" : held ? "#8ef0d0" : "rgba(246, 241, 231, 0.18)";
    ctx.lineWidth = next ? 2.5 : 1.5;
    roundRect(ctx, pad.x, pad.y, pad.w, pad.h, 12);
    ctx.stroke();
    const color = next ? "#f0c27a" : held ? "#8ef0d0" : "#f6f1e7";
    drawPoseIcon(ctx, pad.id, pad.x + 8, pad.y + 8, pad.w - 16, pad.h - 16, color);
    drawKeyCap(ctx, pad.key, pad.x + 6, pad.y + 6);
  }
}

function drawPractice(ctx, game) {
  const { width: w } = game;
  const bar = document.querySelector("#practice-bar");
  const barBottom = bar ? bar.getBoundingClientRect().bottom : 72;
  const top = Math.max(88, Math.round(barBottom) + 14);
  const bottom = game.layout.padY - 16;
  const left = 16;
  const cols = w < 720 ? 3 : 4;
  const rows = Math.ceil(SEALS.length / cols);
  const gap = 14;
  const cardW = (w - left * 2 - gap * (cols - 1)) / cols;
  const cardH = (bottom - top - gap * (rows - 1)) / rows;
  SEALS.forEach((seal, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = left + col * (cardW + gap);
    const y = top + row * (cardH + gap);
    const done = game.practiced[seal.id];
    const live = game.sealId === seal.id;
    ctx.fillStyle = live ? "rgba(240, 194, 122, 0.14)" : "rgba(8, 10, 16, 0.45)";
    roundRect(ctx, x, y, cardW, cardH, 16);
    ctx.fill();
    ctx.strokeStyle = done ? "#8ef0d0" : live ? "#f0c27a" : "rgba(246, 241, 231, 0.12)";
    ctx.lineWidth = live || done ? 2 : 1;
    roundRect(ctx, x, y, cardW, cardH, 16);
    ctx.stroke();
    ctx.save();
    roundRect(ctx, x, y, cardW, cardH, 16);
    ctx.clip();
    const color = done ? "#8ef0d0" : live ? "#f0c27a" : "#f6f1e7";
    drawPoseIcon(ctx, seal.id, x + 16, y + 18, cardW - 32, cardH - 28, color);
    drawKeyCap(ctx, seal.key, x + 12, y + 12);
    ctx.restore();
  });
}

export function render(ctx, game, video, options = {}) {
  layout(game);
  const { width, height } = game;
  const lane3d = options.lane3d && (game.phase === "playing" || game.phase === "gameover");
  ctx.clearRect(0, 0, width, height);
  if (!lane3d) drawBackground(ctx, game);

  ctx.save();
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (game.shake > 0 && !reduced) {
    const mag = game.shake * 6;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }

  if (game.phase === "practice") {
    drawPractice(ctx, game);
  } else if (game.phase === "playing" || game.phase === "gameover") {
    if (!lane3d) {
      drawWard(ctx, game);
      for (const enemy of game.enemies) drawEnemy(ctx, enemy);
      drawEffects(ctx, game);
    }
    drawBanner(ctx, game);
  }
  ctx.restore();

  if (game.phase === "playing" || game.phase === "gameover") drawHud(ctx, game);
  if (game.phase === "playing" || game.phase === "practice" || game.phase === "gameover") {
    if (game.mode === "camera") drawPreview(ctx, game, video);
    if (game.phase !== "gameover") drawPads(ctx, game);
  }

  if (game.phase === "gameover") {
    ctx.fillStyle = "rgba(8, 6, 12, 0.45)";
    ctx.fillRect(0, 0, width, height);
  }
}
