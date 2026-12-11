// Twelve zodiac seals. Each rule matches one silhouette: which fingers
// point up, down, or sideways, and how the two wrists sit. Distances are
// in frame pixels so a wide camera does not stretch the pose.

const DIR = {
  up: -Math.PI / 2,
  down: Math.PI / 2,
  left: Math.PI,
  right: 0,
};

const FINGERS = [
  ["index", 5, 6, 7, 8],
  ["middle", 9, 10, 11, 12],
  ["ring", 13, 14, 15, 16],
  ["pinky", 17, 18, 19, 20],
];

export const SEALS = [
  { id: "rat", name: "Chuột", key: "1", hint: "Index and middle up, the other hand grips them from above" },
  { id: "ox", name: "Trâu", key: "2", hint: "Hands crossed sideways, one index pointing up" },
  { id: "tiger", name: "Hổ", key: "3", hint: "Both index and middle fingers up together" },
  { id: "hare", name: "Thỏ", key: "4", hint: "Index fingers point opposite ways, one above the other" },
  { id: "dragon", name: "Rồng", key: "5", hint: "Fingers layered, pinkies down together" },
  { id: "snake", name: "Rắn", key: "6", hint: "Hands clasped, fingers interlaced" },
  { id: "horse", name: "Ngựa", key: "7", hint: "Index fingertips meet in a peak" },
  { id: "ram", name: "Dê", key: "8", hint: "One hand's index and middle up, the other wraps them" },
  { id: "monkey", name: "Khỉ", key: "9", hint: "Both hands flat, one laid on the other" },
  { id: "bird", name: "Gà", key: "0", hint: "Fingertips meet in a peak, palms apart" },
  { id: "dog", name: "Chó", key: "-", hint: "A loose fist with the other hand flat on top" },
  { id: "boar", name: "Heo", key: "=", hint: "Hands point down, curled fingertips touching" },
];

export const SPELLS = [
  {
    id: "ember",
    name: "Ember Lance",
    seals: ["tiger", "snake"],
    blurb: "A fire bolt into the lead foe",
    color: "#ff8a4a",
  },
  {
    id: "storm",
    name: "Storm Arc",
    seals: ["bird", "dragon", "horse"],
    blurb: "Lightning through every foe",
    color: "#c9d4ff",
  },
  {
    id: "aegis",
    name: "Aegis Shell",
    seals: ["dog", "ox"],
    blurb: "Catches the next foe to reach the ward",
    color: "#8ef0d0",
  },
  {
    id: "gale",
    name: "Gale Rush",
    seals: ["monkey", "hare"],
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
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function round(value) {
  return Math.round(value * 1000) / 1000;
}

function empty(features) {
  return { id: null, name: null, confidence: 0, features };
}

function aimOf(from, target) {
  return Math.atan2(target.y - from.y, target.x - from.x);
}

function add(origin, angle, distance) {
  return {
    x: origin.x + Math.cos(angle) * distance,
    y: origin.y + Math.sin(angle) * distance,
    z: 0,
  };
}

function placeFinger(lm, mcp, pip, dip, tip, wrist, angle, palm, curled) {
  lm[mcp] = add(wrist, curled ? DIR.up : angle, palm * 0.9);
  if (curled) {
    const back = DIR.up + Math.PI;
    lm[pip] = add(lm[mcp], back, palm * 0.22);
    lm[dip] = add(lm[mcp], back, palm * 0.34);
    lm[tip] = add(lm[mcp], back, palm * 0.2);
    return;
  }
  lm[pip] = add(lm[mcp], angle, palm * 0.45);
  lm[dip] = add(lm[pip], angle, palm * 0.36);
  lm[tip] = add(lm[dip], angle, palm * 0.32);
}

function placeThumb(lm, wrist, angle, palm, curled) {
  lm[1] = add(wrist, curled ? DIR.left : angle, palm * 0.34);
  if (curled) {
    lm[2] = add(lm[1], DIR.up, palm * 0.16);
    lm[3] = add(lm[1], DIR.up, palm * 0.22);
    lm[4] = add(lm[1], DIR.up + 0.4, palm * 0.18);
    return;
  }
  lm[2] = add(wrist, angle, palm * 0.62);
  lm[3] = add(wrist, angle, palm * 0.96);
  lm[4] = add(wrist, angle, palm * 1.25);
}

function makeHand(cx, cy, spec, palm = 0.1) {
  const wrist = { x: cx, y: cy, z: 0 };
  const lm = new Array(21);
  lm[0] = wrist;
  for (const [name, mcp, pip, dip, tip] of FINGERS) {
    const pose = spec[name] || "curl";
    const curled = pose === "curl";
    const angle = spec.aim?.[name] ? aimOf(wrist, spec.aim[name]) : DIR[pose] ?? DIR.up;
    placeFinger(lm, mcp, pip, dip, tip, wrist, angle, palm, curled);
  }
  const thumbPose = spec.thumb || "curl";
  const thumbAngle = spec.aim?.thumb ? aimOf(wrist, spec.aim.thumb) : DIR[thumbPose] ?? DIR.up;
  placeThumb(lm, wrist, thumbAngle, palm, thumbPose === "curl");
  return { landmarks: lm };
}

const OPEN = { index: "up", middle: "up", ring: "up", pinky: "up", thumb: "left" };
const CURL = { index: "curl", middle: "curl", ring: "curl", pinky: "curl", thumb: "curl" };
const FLAT = { index: "right", middle: "right", ring: "right", pinky: "right", thumb: "left" };

function peakAim(x, y) {
  return {
    index: { x, y },
    middle: { x, y: y + 0.02 },
    ring: { x: x + 0.01, y: y + 0.04 },
    pinky: { x: x - 0.01, y: y + 0.06 },
  };
}

const POSES = {
  rat: () => [
    makeHand(0.56, 0.78, { index: "up", middle: "up", ring: "curl", pinky: "curl", thumb: "curl" }),
    makeHand(0.5, 0.42, CURL),
  ],
  ox: () => [
    makeHand(0.28, 0.46, { index: "up", middle: "right", ring: "right", pinky: "right", thumb: "right" }),
    makeHand(0.62, 0.7, { index: "left", middle: "left", ring: "left", pinky: "left", thumb: "curl" }),
  ],
  tiger: () => [
    makeHand(0.46, 0.7, {
      index: "up",
      middle: "up",
      ring: "curl",
      pinky: "curl",
      thumb: "right",
      aim: { index: { x: 0.5, y: 0.4 }, middle: { x: 0.5, y: 0.42 } },
    }),
    makeHand(0.54, 0.7, {
      index: "up",
      middle: "up",
      ring: "curl",
      pinky: "curl",
      thumb: "left",
      aim: { index: { x: 0.5, y: 0.4 }, middle: { x: 0.5, y: 0.42 } },
    }),
  ],
  hare: () => [
    makeHand(0.34, 0.62, { index: "right", middle: "curl", ring: "curl", pinky: "curl", thumb: "up" }),
    makeHand(0.66, 0.46, { index: "left", middle: "curl", ring: "curl", pinky: "curl", thumb: "up" }),
  ],
  dragon: () => [
    makeHand(0.38, 0.46, {
      index: "right",
      middle: "right",
      ring: "right",
      pinky: "down",
      thumb: "up",
      aim: { pinky: { x: 0.5, y: 0.78 } },
    }),
    makeHand(0.62, 0.46, {
      index: "left",
      middle: "left",
      ring: "left",
      pinky: "down",
      thumb: "up",
      aim: { pinky: { x: 0.5, y: 0.78 } },
    }),
  ],
  snake: () => [makeHand(0.46, 0.64, CURL), makeHand(0.54, 0.64, CURL)],
  horse: () => [
    makeHand(0.4, 0.7, {
      index: "up",
      middle: "curl",
      ring: "curl",
      pinky: "curl",
      thumb: "left",
      aim: { index: { x: 0.5, y: 0.46 } },
    }),
    makeHand(0.6, 0.7, {
      index: "up",
      middle: "curl",
      ring: "curl",
      pinky: "curl",
      thumb: "right",
      aim: { index: { x: 0.5, y: 0.46 } },
    }),
  ],
  ram: () => [
    makeHand(0.44, 0.7, { index: "up", middle: "up", ring: "curl", pinky: "curl", thumb: "curl" }),
    makeHand(0.56, 0.72, CURL),
  ],
  monkey: () => [makeHand(0.34, 0.4, FLAT), makeHand(0.34, 0.6, FLAT)],
  bird: () => [
    makeHand(0.32, 0.7, { index: "up", middle: "up", ring: "up", pinky: "up", thumb: "right", aim: peakAim(0.5, 0.4) }),
    makeHand(0.68, 0.7, { index: "up", middle: "up", ring: "up", pinky: "up", thumb: "left", aim: peakAim(0.5, 0.4) }),
  ],
  dog: () => [makeHand(0.32, 0.4, FLAT), makeHand(0.48, 0.64, CURL)],
  boar: () => [
    makeHand(0.38, 0.36, {
      index: "down",
      middle: "down",
      ring: "curl",
      pinky: "curl",
      thumb: "curl",
      aim: { index: { x: 0.5, y: 0.66 }, middle: { x: 0.5, y: 0.66 } },
    }),
    makeHand(0.62, 0.36, {
      index: "down",
      middle: "down",
      ring: "curl",
      pinky: "curl",
      thumb: "curl",
      aim: { index: { x: 0.5, y: 0.66 }, middle: { x: 0.5, y: 0.66 } },
    }),
  ],
  apart: () => [makeHand(0.28, 0.62, OPEN), makeHand(0.72, 0.62, OPEN)],
  close: () => [makeHand(0.46, 0.6, OPEN), makeHand(0.54, 0.6, OPEN)],
  fists: () => [makeHand(0.32, 0.6, CURL), makeHand(0.68, 0.6, CURL)],
  stack: () => [makeHand(0.5, 0.34, OPEN), makeHand(0.5, 0.72, OPEN)],
};

export function syntheticHands(id, opts = {}) {
  const hands = POSES[id] ? POSES[id]() : [];
  if (opts.hands === 1) return hands.slice(0, 1);
  return hands;
}

function toPixels(lm, width, height) {
  return lm.map((point) => ({
    x: point.x * width,
    y: point.y * height,
    z: point.z || 0,
  }));
}

function pointing(tip, mcp, palm) {
  const vx = tip.x - mcp.x;
  const vy = tip.y - mcp.y;
  const len = Math.hypot(vx, vy);
  const reach = clamp((len / palm - 0.35) / 0.7, 0, 1);
  const ang = Math.atan2(vy, vx);
  const align = (target) => {
    let delta = Math.abs(ang - target);
    if (delta > Math.PI) delta = Math.PI * 2 - delta;
    const cone = delta < 0.65 ? 1 : clamp(1 - (delta - 0.65) / 0.55, 0, 1);
    return cone * reach;
  };
  return {
    reach,
    up: align(DIR.up),
    down: align(DIR.down),
    left: align(DIR.left),
    right: align(DIR.right),
    side: Math.max(align(DIR.left), align(DIR.right)),
  };
}

function analyzeHand(lm) {
  const palm = Math.max(dist(lm[0], lm[9]), 1e-4);
  const fingers = {};
  for (const [name, mcp, , , tip] of FINGERS) {
    fingers[name] = pointing(lm[tip], lm[mcp], palm);
  }
  const ups = [fingers.index.up, fingers.middle.up, fingers.ring.up, fingers.pinky.up];
  const two = clamp(Math.min(fingers.index.up, fingers.middle.up) * (1 - Math.max(fingers.ring.up, fingers.pinky.up)), 0, 1);
  const one = clamp(fingers.index.up * (1 - fingers.middle.up) * (1 - Math.max(fingers.ring.up, fingers.pinky.up)), 0, 1);
  const curl = clamp(1 - Math.max(...Object.values(fingers).map((finger) => finger.reach)), 0, 1);
  const flat = clamp(
    Math.min(fingers.index.side, fingers.middle.side, fingers.ring.side, fingers.pinky.side) *
      (1 - Math.max(...ups)),
    0,
    1,
  );
  const downPair = clamp(Math.min(fingers.index.down, fingers.middle.down), 0, 1);
  return {
    lm,
    palm,
    wrist: lm[0],
    fingers,
    two,
    one,
    curl,
    flat,
    downPair,
    pinkyDown: fingers.pinky.down,
    indexSide: fingers.index.right - fingers.index.left,
  };
}

// A clause that used to be a hard line. At the old line the ramp is 1.
function above(value, line) {
  if (!(line > 0)) return 0;
  return clamp(value / line, 0, 1);
}

// Full at or under the line, and 0 at 1.67 times the line.
function below(value, line) {
  if (!(line > 0)) return 0;
  if (value <= line) return 1;
  return clamp((line * 1.67 - value) / (line * 0.67), 0, 1);
}

function failRamp(shape) {
  return clamp(1 - shape, 0, 1);
}

function oppositeIndex(a, b) {
  const left = Math.sign(a);
  const right = Math.sign(b);
  return left !== 0 && right !== 0 && left !== right ? 1 : 0;
}

// Full when the tip is on the required side of the wrist, 0 at 0.67 palm widths past it.
function tipSide(tipY, wristY, palm, tipAbove) {
  const delta = (tipY - wristY) / palm;
  const past = tipAbove ? delta : -delta;
  if (past <= 0) return 1;
  return clamp((0.67 - past) / 0.67, 0, 1);
}

function scoreSeals(pair) {
  const { upper, lower, dx, dy, palm, hands } = pair;
  const [first, second] = hands;
  const indexGap = dist(first.lm[8], second.lm[8]) / palm;
  const middleGap = dist(first.lm[12], second.lm[12]) / palm;
  const pinkyGap = dist(first.lm[20], second.lm[20]) / palm;
  const fingerGap = [8, 12, 16].reduce((sum, index) => sum + dist(first.lm[index], second.lm[index]), 0) / (3 * palm);
  const sideCount = hands.reduce(
    (count, hand) =>
      count +
      ["index", "middle", "ring", "pinky"].reduce((sum, name) => sum + above(hand.fingers[name].side, 0.55), 0),
    0,
  );
  const sides = clamp(sideCount / 4, 0, 1);
  const twoOf = (hand) => above(hand.two, 0.7);
  const curlOf = (hand) => above(hand.curl, 0.7);
  const flatOf = (hand) => above(hand.flat, 0.65);
  const upIndex = (hand) => Math.min(above(hand.fingers.index.up, 0.6), below(hand.fingers.middle.up, 0.45));
  const assign = (left, right) => Math.max(left, right);

  return {
    rat: Math.min(above(lower.two, 0.7), above(upper.curl, 0.7), above(dy, 1.1), below(dx, 2.4)),
    ram: assign(
      Math.min(twoOf(first), failRamp(curlOf(first)), curlOf(second), failRamp(twoOf(second)), below(dy, 0.75), below(dx, 2.4)),
      Math.min(twoOf(second), failRamp(curlOf(second)), curlOf(first), failRamp(twoOf(first)), below(dy, 0.75), below(dx, 2.4)),
    ),
    tiger: Math.min(...hands.map((hand) => above(hand.two, 0.7)), below(indexGap, 1.35), below(middleGap, 1.35), below(dy, 0.8)),
    horse: Math.min(
      ...hands.map((hand) => above(hand.one, 0.65)),
      below(indexGap, 1.05),
      ...hands.map((hand) => tipSide(hand.lm[8].y, hand.wrist.y, hand.palm, true)),
    ),
    bird: Math.min(
      ...hands.map((hand) => above(Math.min(hand.fingers.index.up, hand.fingers.middle.up, hand.fingers.ring.up), 0.65)),
      above(dx, 1.6),
      below(fingerGap, 1.7),
      below(fingerGap, dx * 0.6),
    ),
    snake: Math.min(...hands.map((hand) => above(hand.curl, 0.75)), below(dx, 1.2), below(dy, 0.7)),
    boar: Math.min(
      ...hands.map((hand) => above(hand.downPair, 0.6)),
      below(indexGap, 1.15),
      above(dx, 1.3),
      ...hands.map((hand) => tipSide(hand.lm[8].y, hand.wrist.y, hand.palm, false)),
    ),
    dragon: Math.min(
      ...hands.map((hand) => Math.min(above(hand.pinkyDown, 0.6), below(hand.fingers.index.up, 0.45))),
      below(pinkyGap, 1.15),
      above(dx, 1.4),
    ),
    monkey: Math.min(...hands.map((hand) => above(hand.flat, 0.65)), above(dy, 0.9), below(dx, 1.3)),
    dog: Math.min(
      above(upper.flat, 0.65),
      above(lower.curl, 0.7),
      assign(
        Math.min(flatOf(first), failRamp(flatOf(second))),
        Math.min(flatOf(second), failRamp(flatOf(first))),
      ),
      above(dy, 0.7),
    ),
    hare: Math.min(
      ...hands.map((hand) => Math.min(above(Math.abs(hand.indexSide), 0.6), below(hand.fingers.index.up, 0.45))),
      oppositeIndex(first.indexSide, second.indexSide),
      ...hands.map((hand) => below(hand.fingers.middle.reach, 0.45)),
    ),
    ox: Math.min(
      assign(
        Math.min(upIndex(first), failRamp(upIndex(second))),
        Math.min(upIndex(second), failRamp(upIndex(first))),
      ),
      sides,
      above(dy, 0.4),
    ),
  };
}

export function classifySeal(hands, frame = {}) {
  const width = frame.width > 0 ? frame.width : 1;
  const height = frame.height > 0 ? frame.height : 1;
  const usable = (hands || []).filter((hand) => hand?.landmarks?.length >= 21);
  if (usable.length < 2) return empty({ hands: [], dx: null, dy: null });

  const stats = usable.slice(0, 2).map((hand) => analyzeHand(toPixels(hand.landmarks, width, height)));
  const palm = Math.max((stats[0].palm + stats[1].palm) / 2, 1e-4);
  const dx = Math.abs(stats[0].wrist.x - stats[1].wrist.x) / palm;
  const dy = Math.abs(stats[0].wrist.y - stats[1].wrist.y) / palm;
  const upper = stats[0].wrist.y <= stats[1].wrist.y ? stats[0] : stats[1];
  const lower = upper === stats[0] ? stats[1] : stats[0];
  const scores = scoreSeals({ upper, lower, dx, dy, palm, hands: stats });
  const features = {
    hands: stats.map((hand) => ({
      two: round(hand.two),
      one: round(hand.one),
      curl: round(hand.curl),
      flat: round(hand.flat),
      down: round(hand.downPair),
    })),
    dx: round(dx),
    dy: round(dy),
    scores: Object.fromEntries(Object.entries(scores).map(([id, score]) => [id, round(score)])),
  };
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  if (ranked[0][1] < 0.6 || ranked[0][1] - ranked[1][1] < 0.12) return empty(features);
  const [id, confidence] = ranked[0];
  return { id, name: sealName(id), confidence, features };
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
