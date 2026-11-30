// Keyboard and pointer input. Held keys give a move direction; one-shot presses (start,
// gather, build, cook, eat, inventory, pause) are queued as bit flags and taken once by the
// loop, so a press between two frames is never lost and never counted twice. The pointer's
// position is kept in view space for the axe swing's aim.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_GATHER = 4;
export const ACTION_BUILD = 8;
export const ACTION_COOK = 16;
export const ACTION_EAT_BERRY = 32;
export const ACTION_EAT_MEAT = 64;
export const ACTION_EAT_MEAL = 128;
export const ACTION_INVENTORY = 256;
export const ACTION_ATTACK = 512;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let gatherHeld = false;
  let actions = 0;
  const pointer = { x: 0, y: 0, inside: false };

  function press(action, event) {
    if (!event.repeat) actions |= action;
  }

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (CONFIRM.has(event.code)) press(ACTION_CONFIRM, event);
    else if (PAUSE.has(event.code)) press(ACTION_PAUSE, event);
    else if (event.code === 'KeyE') {
      gatherHeld = true;
      press(ACTION_GATHER, event);
    }
    else if (event.code === 'KeyB') press(ACTION_BUILD, event);
    else if (event.code === 'KeyC') press(ACTION_COOK, event);
    else if (event.code === 'Digit1') press(ACTION_EAT_BERRY, event);
    else if (event.code === 'Digit2') press(ACTION_EAT_MEAT, event);
    else if (event.code === 'Digit3') press(ACTION_EAT_MEAL, event);
    else if (event.code === 'KeyI' || event.code === 'Tab') press(ACTION_INVENTORY, event);
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (event.code === 'KeyE') gatherHeld = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    up = false;
    down = false;
    gatherHeld = false;
  });
  target.addEventListener('pointermove', (event) => {
    const rect = target.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    pointer.inside = true;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    pointer.x = event.clientX - rect.left;
    pointer.y = event.clientY - rect.top;
    pointer.inside = true;
    actions |= ACTION_ATTACK;
  });

  return {
    /** The held move direction, each axis -1, 0 or 1. */
    direction() {
      return {
        x: (right ? 1 : 0) - (left ? 1 : 0),
        y: (down ? 1 : 0) - (up ? 1 : 0),
      };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** True while E is held down: gathering is work, not a tap. */
    gatherHeld() {
      return gatherHeld;
    },
    pointer,
  };
}
