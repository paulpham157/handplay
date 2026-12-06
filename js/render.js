const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

const JUICE = {
  apple: "#ff4b4b",
  orange: "#ff9d2e",
  lemon: "#ffe56a",
  melon: "#ff3d5a",
  bomb: "#2a2a2a",
  spark: "#ffb020",
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function heart(ctx, x, y, scale, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(0, 3);
  ctx.bezierCurveTo(-7, -4, -16, 2, 0, 14);
  ctx.bezierCurveTo(16, 2, 7, -4, 0, 3);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function drawBackground(ctx, w, h, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#1a1030");
  sky.addColorStop(0.55, "#2c1238");
  sky.addColorStop(1, "#5a2430");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.5, h * 0.18, 20, w * 0.5, h * 0.1, w * 0.62);
  glow.addColorStop(0, "rgba(255, 186, 110, 0.18)");
  glow.addColorStop(1, "rgba(255, 186, 110, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 18; i += 1) {
    const x = ((i * 97 + time * (8 + (i % 5))) % (w + 40)) - 20;
    const y = (i * 53) % h;
    ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.35)" : "rgba(255, 210, 150, 0.25)";
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.restore();

  const floor = ctx.createLinearGradient(0, h * 0.78, 0, h);
  floor.addColorStop(0, "rgba(0,0,0,0)");
  floor.addColorStop(1, "rgba(0,0,0,0.28)");
  ctx.fillStyle = floor;
  ctx.fillRect(0, h * 0.78, w, h * 0.22);
}

function drawFruitBody(ctx, fruit, r) {
  if (fruit === "apple") {
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.2, 0, 0, r);
    g.addColorStop(0, "#ff7a72");
    g.addColorStop(0.55, "#ef3b3b");
    g.addColorStop(1, "#9d1528");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#6b3a22";
    ctx.fillRect(-1.5, -r - 2, 3, r * 0.28);
    ctx.fillStyle = "#3e9a45";
    ctx.beginPath();
    ctx.ellipse(r * 0.22, -r * 0.82, r * 0.22, r * 0.12, -0.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (fruit === "orange") {
    const g = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
    g.addColorStop(0, "#ffd27a");
    g.addColorStop(0.5, "#ff9a1f");
    g.addColorStop(1, "#d85a00");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (fruit === "lemon") {
    ctx.save();
    ctx.rotate(-0.4);
    const g = ctx.createLinearGradient(-r, 0, r, 0);
    g.addColorStop(0, "#fff1a8");
    g.addColorStop(0.5, "#ffe14a");
    g.addColorStop(1, "#e0b000");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.15, r * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (fruit === "melon") {
    const g = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.2, 0, 0, r);
    g.addColorStop(0, "#67c56a");
    g.addColorStop(1, "#1f7a38");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(12, 70, 28, 0.55)";
    ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.arc(i * r * 0.22, 0, r * 0.92, 0.4, Math.PI - 0.4);
      ctx.stroke();
    }
  }
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.ellipse(-r * 0.28, -r * 0.32, r * 0.18, r * 0.1, -0.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawWhole(ctx, entity) {
  ctx.save();
  ctx.translate(entity.x, entity.y + 6);
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.beginPath();
  ctx.ellipse(0, entity.r * 0.15, entity.r * 0.7, entity.r * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(entity.x, entity.y);
  ctx.rotate(entity.rot);
  drawFruitBody(ctx, entity.fruit, entity.r);
  ctx.restore();
}

function drawHalf(ctx, entity) {
  const alpha = Math.max(0, entity.life / entity.maxLife);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(entity.x, entity.y);
  ctx.rotate(entity.rot);
  ctx.beginPath();
  const start = entity.sign > 0 ? Math.PI : 0;
  const end = entity.sign > 0 ? Math.PI * 2 : Math.PI;
  ctx.arc(0, 0, entity.r, start, end);
  ctx.closePath();
  ctx.clip();
  if (entity.fruit === "melon") {
    ctx.fillStyle = "#ff4d63";
    ctx.fillRect(-entity.r, -entity.r, entity.r * 2, entity.r * 2);
    ctx.fillStyle = "#1f7a38";
    ctx.fillRect(-entity.r, -entity.r * 0.18, entity.r * 2, entity.r * 0.28);
    ctx.fillStyle = "#123";
    for (let i = 0; i < 5; i += 1) {
      ctx.beginPath();
      ctx.ellipse(-entity.r * 0.4 + i * entity.r * 0.2, entity.r * 0.25, 2.2, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    drawFruitBody(ctx, entity.fruit, entity.r);
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillRect(-entity.r, -2, entity.r * 2, 4);
  }
  ctx.restore();
}

function drawBomb(ctx, entity, time) {
  ctx.save();
  ctx.translate(entity.x, entity.y);
  const g = ctx.createRadialGradient(-6, -8, 4, 0, 0, entity.r);
  g.addColorStop(0, "#5c5c5c");
  g.addColorStop(1, "#141414");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, entity.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#3a2a22";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(entity.r * 0.2, -entity.r * 0.7);
  ctx.quadraticCurveTo(entity.r * 0.9, -entity.r * 1.15, entity.r * 0.55, -entity.r * 1.35);
  ctx.stroke();
  const spark = 0.5 + 0.5 * Math.sin(time * 18);
  ctx.fillStyle = `rgba(255, ${160 + spark * 60}, 40, ${0.7 + spark * 0.3})`;
  ctx.beginPath();
  ctx.arc(entity.r * 0.55, -entity.r * 1.35, 3.5 + spark * 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBlade(ctx, trail) {
  if (trail.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(255, 236, 190, 0.95)";
  ctx.shadowBlur = 16;
  for (let i = 1; i < trail.length; i += 1) {
    const t = i / (trail.length - 1);
    ctx.strokeStyle = `rgba(255, 250, 236, ${0.15 + t * 0.85})`;
    ctx.lineWidth = 2 + t * 11;
    ctx.beginPath();
    ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
    ctx.lineTo(trail[i].x, trail[i].y);
    ctx.stroke();
  }
  const tip = trail[trail.length - 1];
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(tip.x, tip.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHud(ctx, game) {
  const { width } = game;
  ctx.save();
  ctx.fillStyle = "#fff6ea";
  ctx.font = "600 15px 'Avenir Next', 'Segoe UI', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("SCORE", 28, 36);
  ctx.font = "500 48px Palatino, Georgia, serif";
  ctx.fillText(String(game.score), 28, 82);

  const combo = game.swipe && game.time <= game.swipe.until ? game.swipe.count : 0;
  if (combo >= 2) {
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffc56d";
    ctx.font = "600 28px Palatino, Georgia, serif";
    ctx.fillText(`Combo ×${combo}`, width / 2, 52);
  }

  ctx.textAlign = "right";
  for (let i = 0; i < 3; i += 1) {
    const on = i < game.lives;
    heart(ctx, width - 36 - i * 28, 34, 1, on ? "#ff5a6a" : "rgba(255,255,255,0.2)");
  }
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(width - 36 - i * 16, 78, 4, 0, Math.PI * 2);
    ctx.fillStyle = i < game.misses ? "#ffb020" : "rgba(255,255,255,0.22)";
    ctx.fill();
  }
  ctx.font = "12px 'Avenir Next', 'Segoe UI', sans-serif";
  ctx.fillStyle = "rgba(255,246,234,0.7)";
  ctx.fillText("dropped", width - 28, 98);

  for (const floater of game.floaters) {
    ctx.globalAlpha = Math.max(0, floater.life / 0.75);
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff6ea";
    ctx.font = "700 26px Palatino, Georgia, serif";
    ctx.fillText(floater.text, floater.x, floater.y);
  }
  ctx.restore();
}

function drawPreview(ctx, game, video) {
  const pw = Math.max(168, Math.min(230, game.width * 0.2));
  const ph = Math.round(pw * 0.75);
  const x = 20;
  const y = game.height - ph - 56;

  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  roundRect(ctx, x - 6, y - 28, pw + 12, ph + 40, 16);
  ctx.fill();
  ctx.fillStyle = game.handDetected ? "#8dffb0" : "#ffb020";
  ctx.font = "600 13px 'Avenir Next', 'Segoe UI', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(game.handDetected ? "Hand detected" : "No hand", x + 4, y - 10);

  roundRect(ctx, x, y, pw, ph, 12);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "#1a1020";
  ctx.fillRect(x, y, pw, ph);
  const sourceWidth = video?.videoWidth || video?.width || 0;
  const sourceHeight = video?.videoHeight || video?.height || 0;
  if (sourceWidth > 0 && sourceHeight > 0) {
    ctx.translate(x + pw, y);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, pw, ph);
    const landmarks = game.rawLandmarks;
    if (landmarks) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(125, 255, 210, 0.95)";
      ctx.beginPath();
      for (const [a, b] of HAND_CONNECTIONS) {
        ctx.moveTo(landmarks[a].x * pw, landmarks[a].y * ph);
        ctx.lineTo(landmarks[b].x * pw, landmarks[b].y * ph);
      }
      ctx.stroke();
      for (let i = 0; i < landmarks.length; i += 1) {
        ctx.fillStyle = i === 8 ? "#ffe56a" : "#ffffff";
        ctx.beginPath();
        ctx.arc(landmarks[i].x * pw, landmarks[i].y * ph, i === 8 ? 4 : 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(255, 197, 109, 0.7)";
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, pw, ph, 12);
  ctx.stroke();
  ctx.restore();
}

function drawMouseBadge(ctx, game) {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  roundRect(ctx, 16, game.height - 52, 132, 32, 16);
  ctx.fill();
  ctx.fillStyle = "#ffc56d";
  ctx.font = "600 14px 'Avenir Next', 'Segoe UI', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("Mouse blade", 30, game.height - 31);
  ctx.restore();
}

export function render(ctx, game, video) {
  const { width, height } = game;
  ctx.clearRect(0, 0, width, height);
  drawBackground(ctx, width, height, game.time);

  ctx.save();
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (game.shake > 0 && !reduced) {
    const mag = game.shake * 7;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }

  for (const entity of game.entities) {
    if (entity.kind === "particle") {
      const alpha = Math.max(0, entity.life / entity.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = JUICE[entity.fruit] || "#fff";
      ctx.beginPath();
      ctx.arc(entity.x, entity.y, entity.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  for (const entity of game.entities) {
    if (entity.kind === "fruit") drawWhole(ctx, entity);
    else if (entity.kind === "bomb") drawBomb(ctx, entity, game.time);
    else if (entity.kind === "half") drawHalf(ctx, entity);
  }
  if (game.phase === "playing" || game.phase === "gameover") drawBlade(ctx, game.trail);
  ctx.restore();

  if (game.phase === "playing" || game.phase === "gameover") drawHud(ctx, game);
  if (game.mode === "camera" && (game.phase === "playing" || game.phase === "gameover")) {
    drawPreview(ctx, game, video);
  } else if (game.mode === "mouse" && game.phase === "playing") {
    drawMouseBadge(ctx, game);
  }

  if (game.phase === "gameover") {
    ctx.fillStyle = "rgba(8, 4, 10, 0.45)";
    ctx.fillRect(0, 0, width, height);
  }
}
