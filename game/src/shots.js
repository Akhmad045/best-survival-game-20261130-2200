// The screenshot scenes behind ?shot=start|day|night|dawn. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a simple
// autopilot (walk to the nearest needed node, gather it, build a campfire and a fence,
// eat when hungry, swing at wolves when they close in), so every frame is what a real
// game looks like and the same seed always gives the same frame.
import { DAY_LENGTH, NIGHTS_TO_WIN, STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 6;
const DAY_SECONDS = 70;
const NIGHT_SECONDS = 128;
const DAWN_SECONDS = 4;

/** The input the autopilot feeds the world for one step. */
function autopilot(state, world) {
  const player = state.player;
  const input = { dx: 0, dy: 0, interact: false };
  const clock = state.phase;
  // Eat early and often: a fed player heals by the fire.
  if (player.hunger < 80 && player.inventory.berries > 0) input.eat = 'berries';
  else if (player.hunger < 60 && player.inventory.meal > 0) input.eat = 'meal';
  if (player.health < 55 && player.inventory.bandage > 0) input.useBandage = true;
  // Build a campfire once the wood and stone are in hand.
  const hasFire = state.buildings.some((b) => b.kind === 'campfire');
  if (!hasFire && player.inventory.wood >= 5 && player.inventory.stone >= 3) {
    input.craftId = 'campfire';
    input.placeX = player.x + 40;
    input.placeY = player.y + 30;
    return input;
  }
  // A spear before the fence: two swings kill a wolf instead of three.
  if (hasFire && !player.hasSpear && player.inventory.wood >= 3 && player.inventory.stone >= 2) {
    input.craftId = 'spear';
    return input;
  }
  const hasFence = state.buildings.some((b) => b.kind === 'fence');
  if (hasFire && !hasFence && player.inventory.wood >= 4 && clock !== 'night') {
    input.craftId = 'fence';
    input.placeX = player.x - 60;
    input.placeY = player.y - 50;
    return input;
  }
  // Swing at the nearest wolf in reach.
  let wolf = null;
  let wolfDist = 110;
  for (const w of state.wolves) {
    if (w.dead || w.x < -100) continue;
    const dist = Math.hypot(w.x - player.x, w.y - player.y);
    if (dist < wolfDist) {
      wolfDist = dist;
      wolf = w;
    }
  }
  if (wolf !== null) {
    input.attack = true;
    input.attackX = wolf.x;
    input.attackY = wolf.y;
    return input;
  }
  // From dusk on, hold by the fire: its light keeps the wolves at bay.
  if ((clock === 'dusk' || clock === 'night') && hasFire) {
    const fire = state.buildings.find((b) => b.kind === 'campfire');
    const dist = Math.hypot(fire.x - player.x, fire.y - player.y);
    if (dist > 45) {
      input.dx = Math.sign(fire.x - player.x);
      input.dy = Math.sign(fire.y - player.y);
    }
    return input;
  }
  // By day, walk to the nearest node and gather it. The quotas are generous on
  // purpose: an autopilot that stops gathering stands still and gets mauled.
  const want = (node) => {
    if (node.kind === 'tree') return player.inventory.wood < 40;
    if (node.kind === 'rock') return player.inventory.stone < 25;
    if (node.kind === 'bush') return player.inventory.berries < 12;
    if (node.kind === 'glowcap') return player.inventory.glowcap < 10;
    return player.inventory.fiber < 12;
  };
  let target = null;
  let targetDist = Infinity;
  for (const node of state.nodes) {
    if (!node.active || !want(node)) continue;
    const dist = Math.hypot(node.x - player.x, node.y - player.y);
    if (dist < targetDist) {
      targetDist = dist;
      target = node;
    }
  }
  if (target === null) {
    // Everything is stocked: patrol a small loop around the camp instead of
    // standing still in the open.
    const fire = state.buildings.find((b) => b.kind === 'campfire');
    const anchor = fire ?? { x: 1200, y: 800 };
    const angle = state.elapsed * 0.35;
    const tx = anchor.x + Math.cos(angle) * 120;
    const ty = anchor.y + Math.sin(angle) * 120;
    input.dx = Math.sign(tx - player.x);
    input.dy = Math.sign(ty - player.y);
    return input;
  }
  if (targetDist < 60) {
    input.interact = true;
    return input;
  }
  input.dx = Math.sign(target.x - player.x);
  input.dy = Math.sign(target.y - player.y);
  return input;
}

function simulate(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.state.over || world.state.won) break;
    world.step(STEP, autopilot(world.state, world), false);
  }
}

/**
 * Set `world` to the named scene (start, day, night or dawn; any other name is start)
 * and return the screen to draw over it and the best run to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'day' && name !== 'night' && name !== 'dawn') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, {}, true);
    return { screen: SCREEN_TITLE, best: 3 };
  }
  if (name === 'day') {
    simulate(world, DAY_SECONDS);
    return { screen: SCREEN_PLAY, best: 3 };
  }
  if (name === 'night') {
    simulate(world, NIGHT_SECONDS);
    return { screen: SCREEN_PLAY, best: 3 };
  }
  // Dawn: play a solid day, then jump to the last moments of night five — stepping
  // across the dawn line wins the game, so the frame shows the victory panel over
  // a lived-in camp at first light.
  simulate(world, 60);
  world.state.elapsed = NIGHTS_TO_WIN * DAY_LENGTH - DAWN_SECONDS;
  for (let i = 0; i < (DAWN_SECONDS + 2) / STEP; i += 1) {
    if (world.state.won) break;
    world.step(STEP, autopilot(world.state, world), false);
  }
  return { screen: world.state.won ? SCREEN_WIN : SCREEN_PLAY, best: 5 };
}
