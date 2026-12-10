import { SEALS, SPELLS, prefixedSpell, sealName } from "./seals.js";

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
  const padH = Math.max(64, Math.min(92, h * 0.115));
  const padY = h - padH - 12;
  const previewW = Math.round(narrow ? Math.min(150, Math.max(112, w * 0.36)) : Math.max(176, Math.min(248, w * 0.19)));
  const previewH = Math.round(previewW * 0.72);
  const previewX = 16;
  const previewY = Math.max(168, padY - previewH - 10);
  const gap = 8;
  // On a narrow screen the pads keep the full width. The preview sits above them.
  const padsLeft = !narrow && game.mode === "camera" ? previewX + previewW + 18 : 16;
  const padW = Math.max(36, (w - 16 - padsLeft - gap * (SEALS.length - 1)) / SEALS.length);
  game.pads = SEALS.map((seal, index) => ({
    id: seal.id,
    name: seal.name,
    key: seal.key,
    hint: seal.hint,
    x: padsLeft + index * (padW + gap),
    y: padY,
    w: padW,
    h: padH,
  }));
  game.layout = { previewX, previewY, previewW, previewH, padY, padH };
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
      ctx.arc(effect.x, effect.y, 46 + (1 - alpha) * 28, 0, Math.PI * 2);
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

function drawRecipes(ctx, game) {
  const narrow = game.width < 900;
  const progress = prefixedSpell(game.sequence);
  const cols = narrow ? 2 : SPELLS.length;
  const colW = game.width / cols;
  // Wide screens keep one row under the chain. Narrow screens use two rows
  // so the seal names do not run together.
  const nameY = narrow ? 112 : 118;
  const rowH = narrow ? 44 : 0;
  SPELLS.forEach((spell, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = col * colW;
    const y = nameY + row * rowH;
    const cx = x + colW / 2;
    const active = progress?.id === spell.id;
    if (active) {
      ctx.fillStyle = "rgba(240, 194, 122, 0.12)";
      roundRect(ctx, x + 8, y - 18, colW - 16, narrow ? 40 : 48, 10);
      ctx.fill();
    }
    ctx.textAlign = "center";
    ctx.fillStyle = active ? "#f0c27a" : "#f6f1e7";
    ctx.font = "600 14px 'Avenir Next', 'Segoe UI', sans-serif";
    ctx.fillText(spell.name, cx, y);
    ctx.fillStyle = "rgba(246, 241, 231, 0.62)";
    ctx.font = "13px 'Avenir Next', 'Segoe UI', sans-serif";
    ctx.fillText(spell.seals.map((id) => sealName(id)).join("  ·  "), cx, y + 20);
  });
  const rows = Math.ceil(SPELLS.length / cols);
  return nameY + (rows - 1) * rowH + 28;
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
  const seal = game.sealName || "No seal";
  ctx.fillStyle = game.sealStable ? "#f0c27a" : "rgba(246, 241, 231, 0.8)";
  ctx.font = "600 26px Palatino, Georgia, serif";
  ctx.fillText(seal, width / 2, 36);
  const meterW = 168;
  const meterX = width / 2 - meterW / 2;
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  roundRect(ctx, meterX, 48, meterW, 8, 4);
  ctx.fill();
  const fill = Math.max(0, Math.min(1, game.sealConfidence || 0));
  ctx.fillStyle = fill >= 0.58 ? "#8ef0d0" : "#f0c27a";
  roundRect(ctx, meterX, 48, Math.max(0, meterW * fill), 8, 4);
  ctx.fill();
  if (width >= 640) {
    ctx.font = "12px 'Avenir Next', 'Segoe UI', sans-serif";
    ctx.fillStyle = "rgba(246, 241, 231, 0.7)";
    ctx.fillText(`${Math.round(fill * 100)}%`, width / 2 + meterW / 2 + 28, 56);
  }

  if (game.sequence.length) {
    const chips = game.sequence.map((id) => sealName(id));
    ctx.font = "600 14px 'Avenir Next', 'Segoe UI', sans-serif";
    const gap = 8;
    const widths = chips.map((label) => ctx.measureText(label).width + 22);
    const total = widths.reduce((sum, value) => sum + value, 0) + gap * (chips.length - 1);
    let x = width / 2 - total / 2;
    chips.forEach((label, index) => {
      ctx.fillStyle = "rgba(240, 194, 122, 0.16)";
      roundRect(ctx, x, 70, widths[index], 24, 12);
      ctx.fill();
      ctx.fillStyle = "#f0c27a";
      ctx.textAlign = "center";
      ctx.fillText(label, x + widths[index] / 2, 87);
      x += widths[index] + gap;
    });
  }

  const recipeBottom = drawRecipes(ctx, game);
  if (game.phase === "playing" && game.time < 6 && game.spellsCast === 0 && !game.sequence.length) {
    ctx.fillStyle = "rgba(246, 241, 231, 0.78)";
    ctx.font = "15px 'Avenir Next', 'Segoe UI', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(game.hint, width / 2, recipeBottom + 22);
  }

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

function drawPads(ctx, game) {
  for (const pad of game.pads) {
    const hot = pad.id === game.sealId || pad.id === game.pressedPad;
    ctx.fillStyle = hot ? "rgba(240, 194, 122, 0.22)" : "rgba(8, 10, 16, 0.55)";
    roundRect(ctx, pad.x, pad.y, pad.w, pad.h, 12);
    ctx.fill();
    ctx.strokeStyle = hot ? "#f0c27a" : "rgba(246, 241, 231, 0.18)";
    ctx.lineWidth = 1.5;
    roundRect(ctx, pad.x, pad.y, pad.w, pad.h, 12);
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillStyle = "#f0c27a";
    ctx.font = "600 12px 'Avenir Next', 'Segoe UI', sans-serif";
    ctx.fillText(pad.key, pad.x + pad.w / 2, pad.y + 22);
    ctx.fillStyle = "#f6f1e7";
    ctx.font = `600 ${pad.w < 78 ? 12 : 14}px Palatino, Georgia, serif`;
    ctx.fillText(pad.name, pad.x + pad.w / 2, pad.y + pad.h / 2 + 12);
  }
}

function drawHandIcon(ctx, x, y, scale, pose) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.lineCap = "round";
  ctx.strokeStyle = "#f6f1e7";
  ctx.fillStyle = "rgba(246, 241, 231, 0.08)";
  ctx.lineWidth = 3;
  roundRect(ctx, -16, -6, 32, 36, 12);
  ctx.fill();
  ctx.stroke();
  const fingers = [-12, -4, 4, 11];
  fingers.forEach((fx, index) => {
    let length = pose === "fist" ? 8 : 26;
    if (pose === "point" && index !== 1) length = 8;
    if (pose === "pinch" && index === 1) length = 10;
    ctx.beginPath();
    ctx.moveTo(fx, -6);
    ctx.lineTo(fx, -6 - length);
    ctx.stroke();
  });
  ctx.beginPath();
  if (pose === "pinch") {
    ctx.moveTo(-16, 4);
    ctx.quadraticCurveTo(-24, -8, -4, -14);
  } else if (pose === "fist") {
    ctx.moveTo(-16, 8);
    ctx.quadraticCurveTo(-24, 2, -12, 6);
  } else {
    ctx.moveTo(-16, 6);
    ctx.quadraticCurveTo(-28, -2, -20, -16);
  }
  ctx.stroke();
  ctx.restore();
}

function drawSealGlyph(ctx, id, cx, cy, scale) {
  if (id === "stag") {
    drawHandIcon(ctx, cx - 36 * scale, cy, scale, "open");
    drawHandIcon(ctx, cx + 36 * scale, cy, scale, "open");
  } else if (id === "crane") {
    drawHandIcon(ctx, cx - 16 * scale, cy, scale, "open");
    drawHandIcon(ctx, cx + 16 * scale, cy, scale, "open");
  } else if (id === "hawk") {
    drawHandIcon(ctx, cx, cy - 30 * scale, scale * 0.85, "open");
    drawHandIcon(ctx, cx, cy + 28 * scale, scale * 0.85, "open");
  } else if (id === "ox") {
    drawHandIcon(ctx, cx - 28 * scale, cy, scale, "fist");
    drawHandIcon(ctx, cx + 28 * scale, cy, scale, "fist");
  } else if (id === "serpent") {
    drawHandIcon(ctx, cx - 30 * scale, cy, scale, "point");
    drawHandIcon(ctx, cx + 30 * scale, cy, scale, "point");
  } else {
    drawHandIcon(ctx, cx - 6 * scale, cy, scale, "pinch");
    drawHandIcon(ctx, cx + 34 * scale, cy + 6 * scale, scale * 0.8, "open");
  }
}

function drawPractice(ctx, game) {
  const { width: w } = game;
  const top = 78;
  const bottom = game.layout.padY - 16;
  const left = 16;
  const cols = w < 980 ? 2 : 3;
  const rows = Math.ceil(SEALS.length / cols);
  const gap = 14;
  const cardW = (w - left * 2 - gap * (cols - 1)) / cols;
  const cardH = (bottom - top - gap * (rows - 1)) / rows;
  const stacked = cardW < 300;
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
    ctx.strokeStyle = live ? "#f0c27a" : "rgba(246, 241, 231, 0.12)";
    ctx.lineWidth = live ? 2 : 1;
    roundRect(ctx, x, y, cardW, cardH, 16);
    ctx.stroke();
    ctx.save();
    roundRect(ctx, x, y, cardW, cardH, 16);
    ctx.clip();
    if (stacked) {
      drawSealGlyph(ctx, seal.id, x + cardW / 2, y + Math.min(64, cardH * 0.32), Math.min(0.62, cardH / 320));
      ctx.textAlign = "center";
      ctx.font = "600 12px 'Avenir Next', 'Segoe UI', sans-serif";
      ctx.fillStyle = done ? "#8ef0d0" : "#f0c27a";
      ctx.fillText(done ? "Formed" : `KEY ${seal.key}`, x + cardW / 2, y + cardH * 0.62);
      ctx.fillStyle = "#f6f1e7";
      ctx.font = "500 22px Palatino, Georgia, serif";
      ctx.fillText(seal.name, x + cardW / 2, y + cardH * 0.62 + 26);
      ctx.fillStyle = "rgba(246, 241, 231, 0.75)";
      ctx.font = "13px 'Avenir Next', 'Segoe UI', sans-serif";
      wrapText(ctx, seal.hint, x + cardW / 2, y + cardH * 0.62 + 46, cardW - 20, 16);
    } else {
      drawSealGlyph(ctx, seal.id, x + 78, y + cardH * 0.55, Math.min(1, cardH / 210));
      ctx.textAlign = "left";
      ctx.fillStyle = "#f0c27a";
      ctx.font = "600 13px 'Avenir Next', 'Segoe UI', sans-serif";
      ctx.fillText(`KEY ${seal.key}`, x + 148, y + 36);
      ctx.fillStyle = "#f6f1e7";
      ctx.font = "500 32px Palatino, Georgia, serif";
      ctx.fillText(seal.name, x + 148, y + 72);
      ctx.fillStyle = "rgba(246, 241, 231, 0.75)";
      ctx.font = "15px 'Avenir Next', 'Segoe UI', sans-serif";
      wrapText(ctx, seal.hint, x + 148, y + 100, Math.max(40, cardW - 170), 20);
      if (done) {
        ctx.fillStyle = "#8ef0d0";
        ctx.font = "600 13px 'Avenir Next', 'Segoe UI', sans-serif";
        ctx.fillText("Formed", x + 148, y + cardH - 22);
      }
    }
    ctx.restore();
  });
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let dy = 0;
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      ctx.fillText(line, x, y + dy);
      line = word;
      dy += lineHeight;
    } else {
      line = next;
    }
  }
  if (line) ctx.fillText(line, x, y + dy);
}

function drawKeyBadge(ctx, game) {
  ctx.save();
  ctx.fillStyle = "rgba(8, 10, 16, 0.55)";
  roundRect(ctx, 16, game.layout.padY - 42, 168, 30, 15);
  ctx.fill();
  ctx.fillStyle = "#f0c27a";
  ctx.font = "600 13px 'Avenir Next', 'Segoe UI', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("Keys and mouse", 30, game.layout.padY - 22);
  ctx.restore();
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
    else if (game.phase === "playing") drawKeyBadge(ctx, game);
    if (game.phase !== "gameover") drawPads(ctx, game);
  }

  if (game.phase === "gameover") {
    ctx.fillStyle = "rgba(8, 6, 12, 0.45)";
    ctx.fillRect(0, 0, width, height);
  }
}
