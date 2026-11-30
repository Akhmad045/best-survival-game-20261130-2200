// The night's threats: wolves that hunt the player and chew through fences, and
// wisps that drift in and steal hunger. Pure movement and combat math, no drawing.
import { FENCE, PLAYER, WISP, WOLF } from './config.js';

export function createWolf(x, y) {
  return {
    kind: 'wolf', x, y, hp: WOLF.hp, speed: WOLF.speed,
    biteCooldown: 0, fenceTimer: 0, targetFence: null, flash: 0, dead: false,
  };
}

export function createWisp(x, y) {
  return {
    kind: 'wisp', x, y, touchCooldown: 0, bob: Math.random() * 6.28, dead: false,
  };
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** A fence segment blocks a wolf when the wolf's circle touches its rectangle. */
export function fenceBlocks(fence, x, y, radius) {
  const halfW = FENCE.width / 2;
  const halfH = FENCE.height / 2;
  const cx = Math.min(fence.x + halfW, Math.max(fence.x - halfW, x));
  const cy = Math.min(fence.y + halfH, Math.max(fence.y - halfH, y));
  return distance(x, y, cx, cy) < radius;
}

/**
 * One wolf step. The wolf runs at the player, but keeps out of campfire light unless
 * it is late in the run; a fence in its way gets chewed instead of walked around.
 * Returns 'bite' when it lands a bite this step.
 */
export function stepWolf(wolf, dt, player, buildings, nightNumber, fireLights) {
  if (wolf.dead) return null;
  if (wolf.biteCooldown > 0) wolf.biteCooldown -= dt;
  if (wolf.flash > 0) wolf.flash -= dt;
  const speed = WOLF.nightSpeed;
  const dx = player.x - wolf.x;
  const dy = player.y - wolf.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;

  // A fence directly ahead: stop and chew it.
  let blocking = null;
  for (const building of buildings) {
    if (building.kind !== 'fence' || building.hp <= 0) continue;
    if (fenceBlocks(building, wolf.x + ux * (WOLF.radius + 6), wolf.y + uy * (WOLF.radius + 6), WOLF.radius)) {
      blocking = building;
      break;
    }
  }
  if (blocking !== null) {
    wolf.targetFence = blocking;
    wolf.fenceTimer += dt;
    if (wolf.fenceTimer >= WOLF.fenceAttackTime) {
      wolf.fenceTimer = 0;
      blocking.hp -= WOLF.fenceDamage;
    }
    return null;
  }
  wolf.targetFence = null;
  wolf.fenceTimer = 0;

  // Campfire light holds wolves back until the later nights, when hunger wins.
  for (const light of fireLights) {
    const lightDist = distance(wolf.x, wolf.y, light.x, light.y);
    if (lightDist < light.radius && nightNumber < 4) {
      const awayX = (wolf.x - light.x) / (lightDist || 1);
      const awayY = (wolf.y - light.y) / (lightDist || 1);
      wolf.x += awayX * speed * 0.6 * dt;
      wolf.y += awayY * speed * 0.6 * dt;
      return null;
    }
  }

  wolf.x += ux * speed * dt;
  wolf.y += uy * speed * dt;
  if (dist < WOLF.biteRange + PLAYER.radius && wolf.biteCooldown <= 0) {
    wolf.biteCooldown = WOLF.biteCooldown;
    return 'bite';
  }
  return null;
}

/** One wisp step: drift toward the player, bobbing. Returns 'touch' on contact. */
export function stepWisp(wisp, dt, player) {
  if (wisp.dead) return null;
  if (wisp.touchCooldown > 0) wisp.touchCooldown -= dt;
  wisp.bob += dt * 2;
  const dx = player.x - wisp.x;
  const dy = player.y - wisp.y;
  const dist = Math.hypot(dx, dy) || 1;
  wisp.x += (dx / dist) * WISP.speed * dt + Math.cos(wisp.bob) * 12 * dt;
  wisp.y += (dy / dist) * WISP.speed * dt + Math.sin(wisp.bob) * 12 * dt;
  if (dist < WISP.touchRange + PLAYER.radius && wisp.touchCooldown <= 0) {
    wisp.touchCooldown = WISP.touchCooldown;
    return 'touch';
  }
  return null;
}

/**
 * The player's attack swing: every wolf whose centre falls inside the arc in front
 * of the player takes damage. Returns how many wolves were hit.
 */
export function swingAt(wolves, player, damage) {
  let hits = 0;
  const reach = PLAYER.attackRange + WOLF.radius;
  const aim = Math.atan2(player.faceY, player.faceX);
  for (const wolf of wolves) {
    if (wolf.dead) continue;
    const dx = wolf.x - player.x;
    const dy = wolf.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > reach) continue;
    let angle = Math.atan2(dy, dx) - aim;
    while (angle > Math.PI) angle -= 2 * Math.PI;
    while (angle < -Math.PI) angle += 2 * Math.PI;
    if (Math.abs(angle) > PLAYER.attackArc / 2 && dist > PLAYER.radius + 6) continue;
    wolf.hp -= damage;
    wolf.flash = 0.25;
    hits += 1;
    if (wolf.hp <= 0) wolf.dead = true;
  }
  return hits;
}
