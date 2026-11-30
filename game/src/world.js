// The game's rules and state, with no drawing and no browser in it: the marsh island,
// its resource nodes, buildings, wolves and wisps, the day/night clock, weather, and
// the win/lose conditions. step() advances one fixed step and returns what happened as
// bit flags, so the caller can react without the world knowing about screens or sound.
// Nothing here allocates after createWorld returns (pools are fixed up front).
import { DAY_LENGTH, FENCE, FIRE, NIGHTS_TO_WIN, NODE, PLAYER, STATS, WOLF, WORLD } from './config.js';
import { createRandom } from './random.js';
import { clockAt } from './time.js';
import { createPlayer, addItem, eatItem, movePlayer, takeItem, tickStats, useBandage } from './player.js';
import { craft, craftBlockReason, recipeById } from './crafting.js';
import { createWisp, createWolf, stepWisp, stepWolf, swingAt } from './enemies.js';

export const EVENT_HIT = 1;
export const EVENT_PICKUP = 2;
export const EVENT_CRAFT = 4;
export const EVENT_WOLF_DIED = 8;
export const EVENT_OVER = 16;
export const EVENT_WIN = 32;
export const EVENT_GATHER = 64;
export const EVENT_BUILD = 128;

const SPAWN = { x: WORLD.width / 2, y: WORLD.height / 2 };
const MAX_WOLVES = 6;
const MAX_WISPS = 3;
const MAX_FLOATERS = 24;
const MAX_BUILDINGS = 40;

function inPond(ponds, x, y, margin) {
  for (const pond of ponds) {
    if (Math.hypot(x - pond.x, y - pond.y) < pond.r + margin) return true;
  }
  return false;
}

export function createWorld(random, seed) {
  const ponds = [
    { x: 520, y: 420, r: 150 },
    { x: 1900, y: 1150, r: 180 },
    { x: 1650, y: 380, r: 120 },
    { x: 620, y: 1280, r: 130 },
  ];
  const nodes = [];
  const kinds = Object.keys(NODE);
  for (const kind of kinds) {
    for (let i = 0; i < NODE[kind].count; i += 1) {
      let x = 0;
      let y = 0;
      let ok = false;
      for (let tries = 0; tries < 40 && !ok; tries += 1) {
        x = 70 + random() * (WORLD.width - 140);
        y = 70 + random() * (WORLD.height - 140);
        ok = !inPond(ponds, x, y, 46) && Math.hypot(x - SPAWN.x, y - SPAWN.y) > 170;
      }
      nodes.push({
        kind, x, y, hits: NODE[kind].hits, maxHits: NODE[kind].hits,
        active: true, regrow: 0, scale: 0.8 + random() * 0.45, sway: random() * 6.28,
      });
    }
  }
  // Decorative reed tufts and pebbles: drawn only, never gathered.
  const decor = [];
  for (let i = 0; i < 260; i += 1) {
    decor.push({
      x: 40 + random() * (WORLD.width - 80),
      y: 40 + random() * (WORLD.height - 80),
      kind: random() < 0.6 ? 'reed' : 'pebble',
      scale: 0.6 + random() * 0.8,
      sway: random() * 6.28,
    });
  }
  const wolves = [];
  for (let i = 0; i < MAX_WOLVES; i += 1) wolves.push(createWolf(-9999, -9999));
  const wisps = [];
  for (let i = 0; i < MAX_WISPS; i += 1) wisps.push(createWisp(-9999, -9999));
  const floaters = [];
  for (let i = 0; i < MAX_FLOATERS; i += 1) floaters.push({ active: false, x: 0, y: 0, text: '', life: 0, color: '#fff' });

  const state = {
    player: createPlayer(SPAWN.x, SPAWN.y),
    nodes, ponds, decor, wolves, wisps, floaters,
    buildings: [],
    elapsed: 0,
    day: 1,
    phase: 'dawn',
    raining: false,
    rainToday: false,
    spawnedNight: 0,
    spawnedWisps: 0,
    wolvesKilled: 0,
    gathered: 0,
    built: 0,
    slept: false,
    won: false,
    over: false,
    toasts: [],
    seed,
  };

  function freeFloater() {
    for (const floater of floaters) if (!floater.active) return floater;
    return floaters[0];
  }

  function floater(x, y, text, color) {
    const item = freeFloater();
    item.active = true;
    item.x = x;
    item.y = y;
    item.text = text;
    item.life = 1.4;
    item.color = color;
  }

  function toast(text) {
    state.toasts.push(text);
    if (state.toasts.length > 5) state.toasts.shift();
  }

  function reset() {
    // Rebuild from the seed, but keep every array's identity: step() and the
    // helpers below close over these same arrays, so rebinding state.nodes (or
    // wolves, wisps, floaters) to a fresh array would silently split the world
    // in two — the simulation mutating one copy while the state showed the other.
    const fresh = createWorld(createRandom(seed), seed).state;
    for (const key of Object.keys(state)) {
      const oldValue = state[key];
      const newValue = fresh[key];
      if (Array.isArray(oldValue) && Array.isArray(newValue)) {
        oldValue.length = 0;
        oldValue.push(...newValue);
      } else {
        state[key] = newValue;
      }
    }
  }

  function nearestNode(range) {
    const player = state.player;
    let best = null;
    let bestDist = range;
    for (const node of nodes) {
      if (!node.active) continue;
      const dist = Math.hypot(node.x - player.x, node.y - player.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = node;
      }
    }
    return best;
  }

  function fireLights() {
    const lights = [];
    for (const building of state.buildings) {
      if (building.kind === 'campfire') lights.push({ x: building.x, y: building.y, radius: FIRE.lightRadius });
    }
    if (state.player.hasTorch) lights.push({ x: state.player.x, y: state.player.y, radius: FIRE.torchRadius });
    return lights;
  }

  function nearFire() {
    const player = state.player;
    for (const light of fireLights()) {
      if (Math.hypot(player.x - light.x, player.y - light.y) < light.radius * 0.85) return true;
    }
    return false;
  }

  function spawnEdge() {
    const side = Math.floor(random() * 4);
    const margin = 60;
    if (side === 0) return { x: margin + random() * (WORLD.width - 2 * margin), y: margin };
    if (side === 1) return { x: margin + random() * (WORLD.width - 2 * margin), y: WORLD.height - margin };
    if (side === 2) return { x: margin, y: margin + random() * (WORLD.height - 2 * margin) };
    return { x: WORLD.width - margin, y: margin + random() * (WORLD.height - 2 * margin) };
  }

  function spawnNight() {
    const nightNumber = state.day;
    const count = Math.min(2 + nightNumber, MAX_WOLVES);
    let spawned = 0;
    for (const wolf of wolves) {
      if (spawned >= count) break;
      if (wolf.dead || wolf.hp <= 0 || (wolf.x < -100 && spawned < count)) {
        const at = spawnEdge();
        wolf.x = at.x;
        wolf.y = at.y;
        wolf.hp = WOLF.hp;
        wolf.dead = false;
        wolf.biteCooldown = 0;
        spawned += 1;
      }
    }
    state.spawnedNight = spawned;
    toast(`Night ${nightNumber} — ${spawned} wolves stir in the dark…`);
  }

  function spawnWisps() {
    if (state.day < 2) return;
    const count = Math.min(1 + Math.floor(state.day / 2), MAX_WISPS);
    let spawned = 0;
    for (const wisp of wisps) {
      if (spawned >= count) break;
      if (wisp.dead || wisp.x < -100) {
        const at = spawnEdge();
        wisp.x = at.x;
        wisp.y = at.y;
        wisp.dead = false;
        wisp.touchCooldown = 0;
        spawned += 1;
      }
    }
    state.spawnedWisps = spawned;
  }

  function doGather(dt) {
    const player = state.player;
    const node = nearestNode(PLAYER.gatherRange);
    if (node === null) {
      player.gathering = null;
      player.gatherTimer = 0;
      return 0;
    }
    if (player.gathering !== node) {
      player.gathering = node;
      player.gatherTimer = PLAYER.gatherTime;
    }
    player.gatherTimer -= dt;
    if (player.gatherTimer > 0) return 0;
    player.gatherTimer = PLAYER.gatherTime;
    node.hits -= 1;
    const yields = NODE[node.kind].yield;
    for (const [item, count] of Object.entries(yields)) addItem(player, item, count);
    state.gathered += 1;
    const names = { wood: 'Wood', stone: 'Stone', berries: 'Berries', glowcap: 'Glowcap', fiber: 'Fiber' };
    for (const [item, count] of Object.entries(yields)) {
      floater(node.x, node.y - 20, `+${count} ${names[item]}`, '#eef1f5');
    }
    if (node.hits <= 0) {
      node.active = false;
      node.regrow = NODE[node.kind].regrow ?? 0;
      player.gathering = null;
    }
    return EVENT_GATHER;
  }

  function doAttack(aimX, aimY) {
    const player = state.player;
    if (player.attackCooldown > 0) return 0;
    player.attackCooldown = PLAYER.attackCooldown;
    player.attackTimer = 0.22;
    const dx = aimX - player.x;
    const dy = aimY - player.y;
    if (Math.hypot(dx, dy) > 4) {
      player.faceX = dx / Math.hypot(dx, dy);
      player.faceY = dy / Math.hypot(dx, dy);
    }
    const damage = player.hasSpear ? PLAYER.spearDamage : PLAYER.attackDamage;
    const hits = swingAt(wolves.filter((w) => !w.dead && w.x > -100), player, damage);
    let events = 0;
    for (const wolf of wolves) {
      if (wolf.dead && wolf.hp <= 0 && wolf.x > -100) {
        wolf.x = -9999;
        wolf.y = -9999;
        state.wolvesKilled += 1;
        addItem(player, 'meat', 2);
        floater(player.x, player.y - 30, '+2 Raw Meat', '#f2a93b');
        toast('Wolf down — its meat will cook well.');
        events |= EVENT_WOLF_DIED;
      }
    }
    return events | (hits > 0 ? EVENT_HIT : 0);
  }

  function doBuild(kind, x, y) {
    const player = state.player;
    const recipe = recipeById(kind === 'campfire' ? 'campfire' : kind === 'fence' ? 'fence' : 'shelter');
    if (recipe === null) return 0;
    if (state.buildings.length >= MAX_BUILDINGS) return 0;
    if (Math.hypot(x - player.x, y - player.y) > 260) return 0;
    if (inPond(ponds, x, y, 30)) return 0;
    for (const building of state.buildings) {
      if (building.kind === 'campfire' && kind === 'campfire' && Math.hypot(building.x - x, building.y - y) < 120) return 0;
    }
    if (craftBlockReason(player, recipe, nearFire()) !== null) return 0;
    craft(player, recipe, nearFire());
    if (kind === 'campfire') state.buildings.push({ kind, x, y, hp: 999, lit: true });
    else if (kind === 'fence') state.buildings.push({ kind, x, y, hp: FENCE.hp });
    else state.buildings.push({ kind, x, y, hp: 999 });
    state.built += 1;
    floater(x, y - 24, recipe.name + ' built', '#ffd76a');
    return EVENT_BUILD;
  }

  function doSleep() {
    const player = state.player;
    if (state.phase !== 'night') return 0;
    let shelter = null;
    for (const building of state.buildings) {
      if (building.kind === 'shelter' && Math.hypot(building.x - player.x, building.y - player.y) < 90) shelter = building;
    }
    if (shelter === null) return 0;
    // Skip to dawn: advance the clock to the start of the next day.
    const nextDawn = (state.day) * DAY_LENGTH;
    state.elapsed = nextDawn;
    player.health = Math.min(STATS.maxHealth, player.health + 25);
    player.hunger = Math.max(0, player.hunger - 20);
    for (const wolf of wolves) { wolf.dead = true; wolf.x = -9999; wolf.y = -9999; }
    for (const wisp of wisps) { wisp.dead = true; wisp.x = -9999; wisp.y = -9999; }
    state.slept = true;
    toast('You sleep through the night. Dawn breaks.');
    return EVENT_PICKUP;
  }

  /**
   * One fixed step. `input` holds the held movement keys, one-shot actions and the
   * mouse position in world coordinates. Returns event bit flags.
   */
  function step(dt, input, harmless) {
    if (state.over || state.won) return 0;
    const player = state.player;
    const before = clockAt(state.elapsed);
    state.elapsed += dt;
    const clock = clockAt(state.elapsed);
    state.day = clock.day;
    state.phase = clock.phase;

    // Dawn of a new day: decide the weather, and a win at dawn of day 6. The title
    // screen's harmless backdrop never wins the game or spawns the night's threats.
    if (clock.phase === 'dawn' && before.phase !== 'dawn') {
      if (!harmless && clock.day > NIGHTS_TO_WIN) {
        state.won = true;
        return EVENT_WIN;
      }
      state.rainToday = clock.day >= 2 && random() < 0.35;
      if (!harmless && state.rainToday) toast(`Day ${clock.day} — rain moves in. Fires burn lower.`);
      else if (!harmless && clock.day > 1) toast(`Day ${clock.day} — clear skies. Gather while you can.`);
    }
    // Dusk: the wolves come out. Night: the wisps drift in.
    if (!harmless && clock.phase === 'dusk' && before.phase !== 'dusk') spawnNight();
    if (!harmless && clock.phase === 'night' && before.phase !== 'night') spawnWisps();
    state.raining = state.rainToday && (clock.phase === 'day' || clock.phase === 'dusk');

    if (!harmless) {
      movePlayer(player, input.dx ?? 0, input.dy ?? 0, dt, clock.phase === 'night');
      if (input.cancelPlace) state.pendingBuild = null;
      if (input.eat) {
        const food = { berries: STATS.berryFood, glowcap: STATS.glowcapFood, meal: STATS.mealFood }[input.eat];
        if (food !== undefined && eatItem(player, input.eat, food)) {
          floater(player.x, player.y - 30, `+${food} hunger`, '#f2a93b');
        }
      }
      if (input.useBandage && useBandage(player)) floater(player.x, player.y - 30, `+${STATS.bandageHeal} health`, '#e5534b');
      if (input.craftId) {
        const recipe = recipeById(input.craftId);
        if (recipe !== null) {
          if (recipe.build) {
            // Placement follows the mouse; the caller passes placeX/placeY.
            if (input.placeX !== undefined) {
              if (doBuild(recipe.build, input.placeX, input.placeY)) return EVENT_BUILD;
            } else {
              state.pendingBuild = recipe.build;
            }
          } else if (craft(player, recipe, nearFire())) {
            floater(player.x, player.y - 30, recipe.name + ' ready', '#ffd76a');
            return EVENT_CRAFT;
          }
        }
      }
      if (input.placeBuild && state.pendingBuild) {
        const done = doBuild(state.pendingBuild, input.placeX, input.placeY);
        if (done) {
          state.pendingBuild = null;
          return done;
        }
      }
      if (input.sleep) doSleep();
      if (input.attack && input.attackX !== undefined) doAttack(input.attackX, input.attackY);
      if (input.interact) {
        const gathered = doGather(dt);
        if (gathered) return gathered;
      } else {
        player.gathering = null;
        player.gatherTimer = 0;
      }
    }

    // Hunger, warmth, healing.
    if (!harmless) tickStats(player, dt, { raining: state.raining, nearFire: nearFire(), fed: player.hunger > 60, night: clock.phase === 'night' });

    // Regrow gathered bushes, caps and grass.
    for (const node of nodes) {
      if (!node.active && node.regrow > 0) {
        node.regrow -= dt;
        if (node.regrow <= 0) {
          node.active = true;
          node.hits = node.maxHits;
        }
      }
    }

    // Wolves and wisps.
    const lights = fireLights();
    for (const wolf of wolves) {
      if (wolf.dead || wolf.x < -100) continue;
      const result = stepWolf(wolf, dt, player, state.buildings, state.day, lights);
      if (result === 'bite' && !harmless && player.invulnerable <= 0) {
        player.health -= STATS.wolfBite;
        player.invulnerable = PLAYER.invulnerable;
        floater(player.x, player.y - 30, `-${STATS.wolfBite} HP`, '#e5534b');
        if (player.health <= 0) {
          player.health = 0;
          state.over = true;
          return EVENT_HIT | EVENT_OVER;
        }
        return EVENT_HIT;
      }
    }
    for (const wisp of wisps) {
      if (wisp.dead || wisp.x < -100) continue;
      const result = stepWisp(wisp, dt, player);
      if (result === 'touch' && !harmless) {
        player.hunger = Math.max(0, player.hunger - STATS.wispHungerDrain);
        floater(player.x, player.y - 30, `-${STATS.wispHungerDrain} hunger`, '#7df9ff');
      }
    }
    // Fences chewed through collapse.
    state.buildings = state.buildings.filter((b) => !(b.kind === 'fence' && b.hp <= 0));

    // Floaters fade.
    for (const floaterItem of floaters) {
      if (floaterItem.active) {
        floaterItem.life -= dt;
        if (floaterItem.life <= 0) floaterItem.active = false;
      }
    }

    if (!harmless && player.health <= 0) {
      player.health = 0;
      state.over = true;
      return EVENT_OVER;
    }
    return 0;
  }

  return {
    state, reset, step, nearestNode, nearFire, fireLights, floater, toast,
    takeItem,
  };
}
