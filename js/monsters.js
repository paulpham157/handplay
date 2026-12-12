export const MONSTERS = [
  { id: "wisp", name: "Wisp", hp: 2, speed: 78, r: 22, color: "#8d7cff", joins: 1 },
  { id: "brute", name: "Brute", hp: 4, speed: 50, r: 32, color: "#e39a86", joins: 3 },
  { id: "bat", name: "Bat", hp: 1, speed: 120, r: 16, color: "#ff7ab8", joins: 5 },
  { id: "serpent", name: "Serpent", hp: 3, speed: 66, r: 20, color: "#7fd67a", joins: 8 },
  { id: "toad", name: "Toad", hp: 3, speed: 60, r: 26, color: "#c9d24f", joins: 11 },
  { id: "hound", name: "Hound", hp: 2, speed: 96, r: 20, color: "#9fb4c7", joins: 14 },
  { id: "lantern", name: "Lantern", hp: 2, speed: 58, r: 22, color: "#ff8f3d", joins: 17 },
  { id: "oni", name: "Oni", hp: 6, speed: 40, r: 36, color: "#d6453d", joins: 20 },
];

export function kindForSpawn(spawned) {
  const foe = spawned + 1;
  const joining = MONSTERS.find((monster) => monster.joins === foe);
  if (joining) return joining;
  const open = MONSTERS.filter((monster) => monster.joins <= foe).length;
  return MONSTERS[(foe - 1) % open];
}

export function monsterById(id) {
  return MONSTERS.find((monster) => monster.id === id) || null;
}
