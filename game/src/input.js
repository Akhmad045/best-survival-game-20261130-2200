// Keyboard and pointer input. Held keys give a movement direction; one-shot presses
// (gather, attack, craft, pause, eat, bandage, sleep) are queued as bit flags and
// taken once by the loop, so a press between two frames is never lost or counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_EAT_BERRIES = 4;
export const ACTION_EAT_MEAL = 8;
export const ACTION_BANDAGE = 16;
export const ACTION_SLEEP = 32;
export const ACTION_MUTE = 64;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const INTERACT = new Set(['KeyE']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const CRAFT_KEYS = new Set(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8']);

export function createInput(canvas) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let interact = false;
  let actions = 0;
  let craftKey = null;
  let attack = null;
  let mouse = { x: 0, y: 0 };

  function trackMouse(event) {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (INTERACT.has(event.code)) interact = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (CRAFT_KEYS.has(event.code)) {
      if (!event.repeat) craftKey = event.code.replace('Digit', '');
    } else if (event.code === 'KeyQ') {
      if (!event.repeat) actions |= ACTION_EAT_BERRIES;
    } else if (event.code === 'KeyF') {
      if (!event.repeat) actions |= ACTION_EAT_MEAL;
    } else if (event.code === 'KeyB') {
      if (!event.repeat) actions |= ACTION_BANDAGE;
    } else if (event.code === 'KeyZ') {
      if (!event.repeat) actions |= ACTION_SLEEP;
    } else if (event.code === 'KeyM') {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (INTERACT.has(event.code)) interact = false;
  });
  window.addEventListener('blur', () => {
    up = false; down = false; left = false; right = false; interact = false;
  });
  canvas.addEventListener('pointermove', trackMouse);
  canvas.addEventListener('pointerdown', (event) => {
    trackMouse(event);
    attack = { x: mouse.x, y: mouse.y };
  });

  return {
    /** -1, 0 or 1 on each axis from the held keys. */
    direction() {
      return { dx: (right ? 1 : 0) - (left ? 1 : 0), dy: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    interactHeld() { return interact; },
    /** The mouse position in canvas pixels. */
    mouse() { return mouse; },
    /** The queued one-shot actions since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The queued craft hotkey ('1'..'8') since the last call, or null. */
    takeCraftKey() {
      const taken = craftKey;
      craftKey = null;
      return taken;
    },
    /** The queued attack click in canvas pixels, or null. */
    takeAttack() {
      const taken = attack;
      attack = null;
      return taken;
    },
  };
}
