// The forager: position, movement and the three survival stats, plus the inventory.
// No drawing and no browser in here: node tests drive this with plain numbers.
import { ITEMS, PLAYER, STATS, WORLD } from './config.js';

export function createPlayer(x, y) {
  const inventory = {};
  for (const item of ITEMS) inventory[item] = 0;
  return {
    x, y,
    vx: 0, vy: 0,
    faceX: 1, faceY: 0,
    health: STATS.maxHealth,
    hunger: STATS.maxHunger,
    warmth: STATS.maxWarmth,
    inventory,
    hasSpear: false,
    hasTorch: false,
    attackTimer: 0,
    attackCooldown: 0,
    invulnerable: 0,
    gatherTimer: 0,
    gathering: null,
    moving: false,
  };
}

/** Move the player one step from held keys (dx, dy each -1, 0 or 1). */
export function movePlayer(player, dx, dy, dt, night) {
  const speed = night ? PLAYER.nightSpeed : PLAYER.speed;
  const len = Math.hypot(dx, dy);
  player.moving = len > 0;
  if (len === 0) return;
  const nx = dx / len;
  const ny = dy / len;
  player.faceX = nx;
  player.faceY = ny;
  player.x = Math.min(WORLD.width - PLAYER.radius, Math.max(PLAYER.radius, player.x + nx * speed * dt));
  player.y = Math.min(WORLD.height - PLAYER.radius, Math.max(PLAYER.radius, player.y + ny * speed * dt));
}

/** Drain hunger and warmth, apply starvation/chill damage and fire-side healing. */
export function tickStats(player, dt, { raining, nearFire, fed, night }) {
  player.hunger = Math.max(0, player.hunger - (raining ? STATS.rainHungerDrain : STATS.hungerDrain) * dt);
  if (player.hunger <= 0) player.health -= STATS.starveDamage * dt;
  // Warmth is a night mechanic: the day sun warms you back up, the night chill
  // and the rain drain you, and a fire always warms you.
  if (nearFire) player.warmth = Math.min(STATS.maxWarmth, player.warmth + 22 * dt);
  else if (night || raining) player.warmth = Math.max(0, player.warmth - 1.6 * dt);
  else player.warmth = Math.min(STATS.maxWarmth, player.warmth + 6 * dt);
  if (player.warmth <= 0) player.health -= STATS.chillDamage * dt;
  if (fed && nearFire && player.health > 0) {
    player.health = Math.min(STATS.maxHealth, player.health + STATS.regenRate * dt);
  }
  if (player.attackCooldown > 0) player.attackCooldown -= dt;
  if (player.invulnerable > 0) player.invulnerable -= dt;
  if (player.attackTimer > 0) player.attackTimer -= dt;
  if (player.gatherTimer > 0) player.gatherTimer -= dt;
}

/** Add items to the inventory; returns the amount actually added. */
export function addItem(player, item, count) {
  if (!(item in player.inventory)) return 0;
  player.inventory[item] += count;
  return count;
}

/** Take items out; false when the player does not hold enough. */
export function takeItem(player, item, count) {
  if (!(item in player.inventory) || player.inventory[item] < count) return false;
  player.inventory[item] -= count;
  return true;
}

export function hasItems(player, cost) {
  for (const [item, count] of Object.entries(cost)) {
    if ((player.inventory[item] ?? 0) < count) return false;
  }
  return true;
}

/** Eat one unit of food; returns false when there is none or the player is full. */
export function eatItem(player, item, food) {
  if ((player.inventory[item] ?? 0) < 1) return false;
  if (player.hunger >= STATS.maxHunger) return false;
  player.inventory[item] -= 1;
  player.hunger = Math.min(STATS.maxHunger, player.hunger + food);
  return true;
}

/** Use a bandage; returns false when there is none or the player is at full health. */
export function useBandage(player) {
  if (player.inventory.bandage < 1) return false;
  if (player.health >= STATS.maxHealth) return false;
  player.inventory.bandage -= 1;
  player.health = Math.min(STATS.maxHealth, player.health + STATS.bandageHeal);
  return true;
}

export function totalCarried(player) {
  let total = 0;
  for (const item of ITEMS) total += player.inventory[item];
  return total;
}
