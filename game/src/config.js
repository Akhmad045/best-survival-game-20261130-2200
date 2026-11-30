// Every tuning number and colour in one place. The world is a 2400x1600 marsh island;
// the camera shows a 1280x720 window of it that follows the player, so no rule below
// depends on the screen size.
export const FIELD = { width: 1280, height: 720 };
export const WORLD = { width: 2400, height: 1600 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day, in seconds: dawn 15, day 75, dusk 15, night 45. */
export const DAY_LENGTH = 150;
export const NIGHTS_TO_WIN = 5;

export const PLAYER = {
  radius: 16,
  speed: 235,
  nightSpeed: 215,
  gatherRange: 78,
  gatherTime: 0.55,
  attackRange: 66,
  attackArc: 1.9,
  attackCooldown: 0.45,
  attackDamage: 10,
  spearDamage: 18,
  invulnerable: 0.8,
};

export const STATS = {
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  hungerDrain: 0.3,
  rainHungerDrain: 0.42,
  starveDamage: 2,
  chillDamage: 1.1,
  regenRate: 1.6,
  bandageHeal: 30,
  berryFood: 18,
  glowcapFood: 10,
  mealFood: 45,
  meatFood: 35,
  wispHungerDrain: 10,
  wolfBite: 12,
};

export const WOLF = {
  radius: 15,
  hp: 30,
  speed: 205,
  nightSpeed: 225,
  biteRange: 30,
  biteCooldown: 1.1,
  senseRange: 620,
  fenceAttackTime: 1.4,
  fenceDamage: 14,
};

export const WISP = {
  radius: 11,
  speed: 150,
  touchRange: 30,
  touchCooldown: 2,
};

export const FIRE = { lightRadius: 190, torchRadius: 130, playerRadius: 70, fuelSeconds: 9999 };
export const FENCE = { hp: 40, width: 44, height: 14 };

/** Resource nodes: how many hits to clear one, and what each hit yields. */
export const NODE = {
  tree: { hits: 3, yield: { wood: 2 }, count: 46 },
  rock: { hits: 3, yield: { stone: 2 }, count: 26 },
  bush: { hits: 1, yield: { berries: 3 }, count: 30, regrow: 90 },
  glowcap: { hits: 1, yield: { glowcap: 2 }, count: 34, regrow: 120 },
  grass: { hits: 1, yield: { fiber: 2 }, count: 40, regrow: 60 },
};

/** Item ids in inventory order, with their display names. */
export const ITEMS = ['wood', 'stone', 'fiber', 'berries', 'glowcap', 'meat', 'meal', 'bandage'];
export const ITEM_NAMES = {
  wood: 'Wood', stone: 'Stone', fiber: 'Fiber', berries: 'Berries',
  glowcap: 'Glowcap', meat: 'Raw Meat', meal: 'Cooked Meal', bandage: 'Bandage',
};

export const PALETTE = {
  backdrop: '#0b1020',
  moss: '#274636',
  mossLight: '#32593f',
  mossDark: '#1d3527',
  pond: '#14333d',
  pondEdge: '#1d4a55',
  reed: '#3d6b4f',
  treeTrunk: '#4a3220',
  treeLeaf: '#2c5a34',
  treeLeafLight: '#3f7d46',
  rock: '#5a6270',
  rockLight: '#7d8694',
  berry: '#c94f6d',
  glowcap: '#59f2e2',
  glowcapStem: '#cfe8d8',
  player: '#e8b34b',
  playerCloak: '#7a5a2e',
  wolf: '#8a8f9a',
  wolfDark: '#5d6270',
  wolfEye: '#ff5346',
  wisp: '#7df9ff',
  fire: '#ff9a2e',
  fireCore: '#ffd76a',
  panel: '#141a26',
  panelEdge: '#2c3a52',
  text: '#eef1f5',
  muted: '#93a0b5',
  health: '#e5534b',
  hunger: '#f2a93b',
  warmth: '#4fc3f7',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best run (nights survived) is kept between visits (this browser only). */
export const BEST_KEY = 'glowcap-hollow.best-nights';
