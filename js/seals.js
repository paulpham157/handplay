// Rule-based two-hand seals. Features are palm-normalized and rotation-invariant:
// finger extension, thumb–index contact, and the gap between the wrists.
// Thresholds are soft so a partly hidden finger still reads.

const FINGER = {
  index: [8, 6, 5],
  middle: [12, 10, 9],
  ring: [16, 14, 13],
  pinky: [20, 18, 17],
};

export const SEALS = [
  { id: "stag", name: "Stag", key: "1", hint: "Both hands open, held apart" },
  { id: "serpent", name: "Serpent", key: "2", hint: "Point with the index finger" },
  { id: "crane", name: "Crane", key: "3", hint: "Both open hands brought together" },
  { id: "ox", name: "Ox", key: "4", hint: "Both hands closed into fists" },
  { id: "hare", name: "Hare", key: "5", hint: "Pinch the thumb to the index" },
  { id: "hawk", name: "Hawk", key: "6", hint: "Open hands, one above the other" },
];

export const SPELLS = [
  {
    id: "ember",
    name: "Ember Lance",
    seals: ["stag", "serpent"],
    blurb: "A fire bolt into the lead foe",
    color: "#ff8a4a",
  },
  {
    id: "storm",
    name: "Storm Arc",
    seals: ["hare", "hawk", "stag"],
    blurb: "Lightning through every foe",
    color: "#c9d4ff",
  },
  {
    id: "aegis",
    name: "Aegis Shell",
    seals: ["crane", "ox"],
    blurb: "Catches the next foe to reach the ward",
    color: "#8ef0d0",
  },
  {
    id: "gale",
    name: "Gale Rush",
    seals: ["ox", "hare"],
    blurb: "Shoves the wave back",
    color: "#d7efe6",
  },
];

const NAMES = Object.fromEntries(SEALS.map((seal) => [seal.id, seal.name]));

export function sealName(id) {
  return NAMES[id] || "";
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function empty(features) {
  return { id: null, name: null, confidence: 0, features };
}

function extension(lm, tip, pip, mcp) {
  const wrist = lm[0];
  const tipD = dist(lm[tip], wrist);
  const pipD = dist(lm[pip], wrist);
  const mcpD = Math.max(dist(lm[mcp], wrist), 1e-4);
  let score = clamp((tipD / mcpD - 1.12) / 0.7, 0, 1);
  if (tipD < pipD * 0.98) score *= 0.35;
  return score;
}

function analyzeHand(lm) {
  const palm = Math.max(dist(lm[0], lm[9]), 1e-4);
  const ext = {};
  for (const [name, ids] of Object.entries(FINGER)) {
    ext[name] = extension(lm, ids[0], ids[1], ids[2]);
  }
  const open = (ext.index + ext.middle + ext.ring + ext.pinky) / 4;
  const pinchRatio = dist(lm[4], lm[8]) / palm;
  const pinch = clamp((0.85 - pinchRatio) / 0.55, 0, 1);
  const point = ext.index * (1 - (ext.middle + ext.ring + ext.pinky) / 3);
  return { palm, ext, open, pinch, pinchRatio, point, wrist: lm[0] };
}

function toPixels(lm, width, height) {
  return lm.map((point) => ({
    x: point.x * width,
    y: point.y * height,
    z: point.z || 0,
  }));
}

export function classifySeal(hands, frame = {}) {
  const width = frame.width > 0 ? frame.width : 1;
  const height = frame.height > 0 ? frame.height : 1;
  const usable = (hands || []).filter((hand) => hand?.landmarks?.length >= 21);
  if (!usable.length) return empty({ hands: [], dx: null, dy: null });

  const stats = usable.map((hand) =>
    analyzeHand(toPixels(hand.landmarks, width, height)),
  );
  const features = {
    hands: stats.map((hand) => ({
      open: round(hand.open),
      pinch: round(hand.pinch),
      point: round(hand.point),
      ext: {
        index: round(hand.ext.index),
        middle: round(hand.ext.middle),
        ring: round(hand.ext.ring),
        pinky: round(hand.ext.pinky),
      },
    })),
    dx: null,
    dy: null,
  };

  let dx = null;
  let dy = null;
  if (stats.length >= 2) {
    const palm = Math.max((stats[0].palm + stats[1].palm) / 2, 1e-4);
    dx = Math.abs(stats[0].wrist.x - stats[1].wrist.x) / palm;
    dy = Math.abs(stats[0].wrist.y - stats[1].wrist.y) / palm;
    features.dx = round(dx);
    features.dy = round(dy);
  }

  const candidates = [];
  const pinchBest = Math.max(...stats.map((hand) => hand.pinch));
  const pinching = stats.find((hand) => hand.pinch === pinchBest) || stats[0];
  if (pinchBest > 0.58 && pinching.open > 0.2) {
    candidates.push({ id: "hare", confidence: clamp(0.52 + pinchBest * 0.48, 0, 1) });
  }

  const pointer = stats.slice().sort((a, b) => b.point - a.point)[0];
  const other = stats.length < 2 ? null : stats.find((hand) => hand !== pointer);
  const otherOpen = other ? other.open > 0.62 && other.point < 0.45 : false;
  if (pointer.point > 0.62 && pointer.pinch < 0.55 && !otherOpen) {
    candidates.push({ id: "serpent", confidence: clamp(0.5 + pointer.point * 0.5, 0, 1) });
  }

  const fists = stats.filter((hand) => Object.values(hand.ext).every((value) => value < 0.38));
  if ((stats.length >= 2 && fists.length >= 2) || (stats.length === 1 && fists.length === 1)) {
    const quality = fists.reduce((sum, hand) => sum + (1 - hand.open), 0) / fists.length;
    const solo = stats.length === 1 ? 0.78 : 1;
    candidates.push({ id: "ox", confidence: clamp(0.48 + quality * 0.52, 0, 1) * solo });
  }

  if (stats.length >= 2 && dx != null) {
    const openMean = (stats[0].open + stats[1].open) / 2;
    const pinchingHand = stats.some((hand) => hand.pinch >= 0.45);
    if (openMean > 0.55 && !pinchingHand && pointer.point < 0.55) {
      const level = clamp(1 - dy / 1.35, 0, 1);
      const apart = clamp((dx - 1.35) / 1.35, 0, 1);
      const close = clamp((1.9 - dx) / 1.15, 0, 1);
      const stacked = clamp((dy - 0.9) / 1.15, 0, 1);
      const narrow = clamp((1.7 - dx) / 1.7, 0, 1);
      if (dy >= 1.15 && dy > dx * 0.8) {
        candidates.push({
          id: "hawk",
          confidence: clamp(openMean * 0.55 + stacked * 0.3 + narrow * 0.15, 0, 1),
        });
      } else if (dx <= 1.6 && dy <= 1.1) {
        candidates.push({
          id: "crane",
          confidence: clamp(openMean * 0.55 + close * 0.3 + level * 0.15, 0, 1),
        });
      } else if (dx >= 1.85 && dy <= 1.35) {
        candidates.push({
          id: "stag",
          confidence: clamp(openMean * 0.5 + apart * 0.35 + level * 0.15, 0, 1),
        });
      }
    }
  }

  if (!candidates.length) return empty(features);
  candidates.sort((a, b) => b.confidence - a.confidence);
  const best = candidates[0];
  if (best.confidence < 0.5) return empty(features);
  return {
    id: best.id,
    name: sealName(best.id),
    confidence: best.confidence,
    features,
  };
}

function round(value) {
  return Math.round(value * 1000) / 1000;
}

export function exactSpell(sequence) {
  if (!sequence?.length) return null;
  return (
    SPELLS.find(
      (spell) =>
        spell.seals.length === sequence.length &&
        spell.seals.every((id, index) => sequence[index] === id),
    ) || null
  );
}

export function isPrefix(sequence) {
  if (!sequence?.length) return false;
  return SPELLS.some(
    (spell) =>
      sequence.length <= spell.seals.length &&
      sequence.every((id, index) => spell.seals[index] === id),
  );
}

export function prefixedSpell(sequence) {
  if (!sequence?.length) return null;
  const hits = SPELLS.filter(
    (spell) =>
      sequence.length < spell.seals.length &&
      sequence.every((id, index) => spell.seals[index] === id),
  );
  if (!hits.length) return null;
  hits.sort((a, b) => b.seals.length - a.seals.length);
  return hits[0];
}

function add(origin, angle, distance) {
  return {
    x: origin.x + Math.cos(angle) * distance,
    y: origin.y + Math.sin(angle) * distance,
    z: 0,
  };
}

function layFinger(lm, mcp, pip, dip, tip, wrist, angle, palm, curled) {
  const mcpDist = mcp === 9 ? palm : palm * 0.96;
  lm[mcp] = add(wrist, angle, mcpDist);
  if (curled) {
    lm[pip] = add(wrist, angle, palm * 0.7);
    lm[dip] = add(wrist, angle, palm * 0.5);
    lm[tip] = add(wrist, angle, palm * 0.4);
  } else {
    lm[pip] = add(wrist, angle, palm * 1.55);
    lm[dip] = add(wrist, angle, palm * 1.9);
    lm[tip] = add(wrist, angle, palm * 2.2);
  }
}

function makeHand(cx, cy, pose, palm = 0.1) {
  const angle = -Math.PI / 2;
  const wrist = { x: cx, y: cy, z: 0 };
  const lm = new Array(21).fill(null);
  lm[0] = wrist;
  const fan = [-0.34, -0.12, 0.1, 0.3];
  const fingers = [
    [5, 6, 7, 8],
    [9, 10, 11, 12],
    [13, 14, 15, 16],
    [17, 18, 19, 20],
  ];
  const curlAll = pose === "fist";
  const point = pose === "point";
  const pinch = pose === "pinch";
  fingers.forEach((ids, index) => {
    const curled = curlAll || (point && index !== 0) || (pinch && index === 0);
    layFinger(lm, ids[0], ids[1], ids[2], ids[3], wrist, angle + fan[index], palm, curled);
  });
  const thumb = angle - 1.2;
  lm[1] = add(wrist, thumb, palm * 0.38);
  lm[2] = add(wrist, thumb, palm * 0.72);
  if (pinch) {
    const meet = add(wrist, angle + fan[0], palm * 0.78);
    lm[8] = { ...meet };
    lm[6] = add(wrist, angle + fan[0], palm * 0.7);
    lm[7] = add(wrist, angle + fan[0], palm * 0.74);
    lm[3] = add(wrist, thumb, palm * 0.62);
    lm[4] = { x: meet.x + palm * 0.03, y: meet.y + palm * 0.01, z: 0 };
  } else if (curlAll) {
    lm[3] = add(wrist, thumb * 0.2 + angle * 0.8, palm * 0.55);
    lm[4] = add(wrist, angle + 0.15, palm * 0.42);
  } else {
    lm[3] = add(wrist, thumb, palm * 1.05);
    lm[4] = add(wrist, thumb, palm * 1.45);
  }
  return { landmarks: lm };
}

const POSES = {
  stag: () => [makeHand(0.28, 0.62, "open"), makeHand(0.72, 0.62, "open")],
  crane: () => [makeHand(0.45, 0.6, "open", 0.11), makeHand(0.55, 0.6, "open", 0.11)],
  hawk: () => [makeHand(0.5, 0.3, "open", 0.09), makeHand(0.5, 0.72, "open", 0.09)],
  ox: () => [makeHand(0.38, 0.58, "fist"), makeHand(0.62, 0.58, "fist")],
  serpent: () => [makeHand(0.36, 0.6, "point"), makeHand(0.64, 0.6, "point")],
  hare: () => [makeHand(0.42, 0.58, "pinch"), makeHand(0.68, 0.6, "open", 0.09)],
};

export function syntheticHands(id, opts = {}) {
  const hands = POSES[id] ? POSES[id]() : [];
  if (opts.hands === 1) return hands.slice(0, 1);
  return hands;
}
