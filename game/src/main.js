// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: title, play, paused, game over and win.
//
// ?seed=N fixes the marsh. ?shot=start|day|night|dawn (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BUILD, EVENT_CRAFT, EVENT_GATHER, EVENT_HIT, EVENT_OVER, EVENT_PICKUP, EVENT_WIN, EVENT_WOLF_DIED } from './world.js';
import { ACTION_BANDAGE, ACTION_CONFIRM, ACTION_EAT_BERRIES, ACTION_EAT_MEAL, ACTION_MUTE, ACTION_PAUSE, ACTION_SLEEP, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { recipeByKey } from './crafting.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed), seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

/** The screen the game is showing right now; runGame() owns it, __game reads it. */
let currentScreen = SCREEN_TITLE;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const ui = {
    best: scene.best,
    nearFire: world.nearFire(),
    pendingBuild: world.state.pendingBuild ?? null,
    nights: world.state.day - 1,
    gathered: world.state.gathered,
    built: world.state.built,
    kills: world.state.wolvesKilled,
  };
  let painted = 0;
  function paint() {
    renderer.draw(scene.screen, world.state, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  currentScreen = screen;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastPhase = 'dawn';
  let muted = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function nightsSurvived() {
    return world.state.won ? 5 : Math.max(0, world.state.day - 1);
  }

  function recordBest() {
    const nights = nightsSurvived();
    if (nights > best) {
      best = nights;
      saveBest(best);
    }
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    lastPhase = 'dawn';
    screen = SCREEN_PLAY;
    currentScreen = screen;
    announce('Playing. Gather by day, keep the fire lit, survive five nights.');
  }

  function endGame(won) {
    recordBest();
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    currentScreen = screen;
    if (won) audio.win();
    else audio.lose();
    announce(won ? 'You survived five nights. Dawn of day six.' : `The marsh keeps you. ${nightsSurvived()} nights survived.`);
  }

  function ui() {
    return {
      best,
      nearFire: world.nearFire(),
      pendingBuild: world.state.pendingBuild ?? null,
      nights: nightsSurvived(),
      gathered: world.state.gathered,
      built: world.state.built,
      kills: world.state.wolvesKilled,
    };
  }

  function handleEvents(events) {
    if (events & EVENT_GATHER) audio.chop();
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_CRAFT) audio.craft();
    if (events & EVENT_BUILD) audio.build();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_WOLF_DIED) audio.wolfDie();
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, {}, true);
      return;
    }
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_PAUSE) {
      if (world.state.pendingBuild) {
        world.step(STEP, { cancelPlace: true }, false);
      } else if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        currentScreen = screen;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        currentScreen = screen;
        announce('Playing.');
      }
      return;
    }
    if (screen !== SCREEN_PLAY) {
      if (actions & ACTION_CONFIRM) startGame();
      return;
    }
    // Craft hotkeys: a build recipe arms placement; the rest craft at once.
    const craftKey = input.takeCraftKey();
    let craftId = null;
    if (craftKey !== null) {
      const recipe = recipeByKey(craftKey);
      if (recipe !== null) craftId = recipe.id;
    }
    // Mouse: a click on a craft-panel button crafts; a click while placing puts the
    // building down; any other click swings at what is under the cursor.
    const click = input.takeAttack();
    let attack = null;
    let placeBuild = false;
    let placeX = 0;
    let placeY = 0;
    if (click !== null) {
      let onPanel = false;
      for (const button of renderer.buttons) {
        if (click.x >= button.x && click.x <= button.x + button.w && click.y >= button.y && click.y <= button.y + button.h) {
          craftId = button.recipeId;
          onPanel = true;
          break;
        }
      }
      if (!onPanel) {
        const target = renderer.toWorld(click.x, click.y);
        if (world.state.pendingBuild) {
          placeBuild = true;
          placeX = target.x;
          placeY = target.y;
        } else {
          attack = target;
        }
      }
    }
    const dir = input.direction();
    const stepInput = {
      dx: dir.dx,
      dy: dir.dy,
      interact: input.interactHeld(),
      craftId,
      placeBuild,
    };
    // Placement coordinates ride along only on a real placement click: an armed
    // build recipe with no click must arm pendingBuild, not build at (0, 0).
    if (placeBuild) {
      stepInput.placeX = placeX;
      stepInput.placeY = placeY;
    }
    if (attack !== null) {
      stepInput.attack = true;
      stepInput.attackX = attack.x;
      stepInput.attackY = attack.y;
      audio.swing();
    }
    if (actions & ACTION_EAT_BERRIES) stepInput.eat = 'berries';
    if (actions & ACTION_EAT_MEAL) stepInput.eat = 'meal';
    if (actions & ACTION_BANDAGE) stepInput.useBandage = true;
    if (actions & ACTION_SLEEP) stepInput.sleep = true;
    const events = world.step(STEP, stepInput, false);
    if (world.state.phase === 'night' && lastPhase !== 'night') {
      audio.night();
      audio.growl();
      announce('Night falls. The wolves are out.');
    }
    lastPhase = world.state.phase;
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      // Paused, over and win screens still take input: Space restarts, P resumes.
      const actions = input.takeActions();
      if (actions & ACTION_CONFIRM) startGame();
      if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        currentScreen = screen;
        announce('Playing.');
      }
      if (actions & ACTION_MUTE) audio.toggleMute();
    }
    renderer.draw(screen, world.state, ui());
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      currentScreen = screen;
      announce('Paused.');
    }
  });
  canvas.addEventListener('pointerdown', () => {
    audio.unlock();
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
  });

  announce('Glowcap Hollow. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

// A read-only handle for automated playtests (and curious players): the live world
// state and the current screen, nothing more.
Object.defineProperty(window, '__game', {
  value: {
    get state() { return world.state; },
    get screen() { return currentScreen; },
  },
});
