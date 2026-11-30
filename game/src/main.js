// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between five screens: title, play, paused, game over and the win screen after
// three dawns survived. The axe swings toward the mouse; a click is a swing.
//
// ?seed=N fixes the vale's layout. ?shot=day|night|pack|threat (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot; ?shot=start stages the title.
import { BEST_KEY, STEP, VIEW, WORLD } from './config.js';
import { createRandom } from './random.js';
import {
  EVENT_DAWN, EVENT_EAT, EVENT_GATHER, EVENT_HIT, EVENT_NIGHT, EVENT_OVER, EVENT_WIN,
  EVENT_WOLF_DOWN, createWorld,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_GATHER, ACTION_INVENTORY, ACTION_PAUSE, createInput,
} from './input.js';
import {
  SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN, createRenderer,
} from './render.js';
import { stageShot } from './shots.js';
import { createSound } from './sound.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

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
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

/** The axe's aim: toward the pointer when it is over the game, else where the player faces. */
function aimAngle(input) {
  const pointer = input.pointer;
  if (!pointer.inside) return world.state.player.facing;
  const rect = canvas.getBoundingClientRect();
  const scaleX = VIEW.width / rect.width;
  const scaleY = VIEW.height / rect.height;
  const px = world.state.player.x;
  const py = world.state.player.y;
  const camX = Math.max(0, Math.min(WORLD.width - VIEW.width, px - VIEW.width / 2));
  const camY = Math.max(0, Math.min(WORLD.height - VIEW.height, py - VIEW.height / 2));
  const wx = camX + pointer.x * scaleX;
  const wy = camY + pointer.y * scaleY;
  return Math.atan2(wy - py, wx - px);
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, scene.showInventory);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let showInventory = false;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each event.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    showInventory = false;
    screen = SCREEN_PLAY;
    announce('Playing. Gather wood, stone and berries before nightfall.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(won
      ? `You survived the Vale. Score ${world.state.score}. Best ${best}.`
      : `Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_GATHER) sound.gather();
    if (events & EVENT_HIT) sound.hit();
    if (events & EVENT_WOLF_DOWN) sound.wolfDown();
    if (events & EVENT_EAT) sound.eat();
    if (events & EVENT_DAWN) sound.dawn();
    if (events & EVENT_NIGHT) sound.night();
    if (events & EVENT_WIN) {
      sound.win();
      endGame(true);
    }
    if (events & EVENT_OVER) endGame(false);
  }

  function handleActions() {
    let actions = input.takeActions();
    sound.unlock();
    // Gathering is held work: E held down keeps the gather bit set every frame.
    if (screen === SCREEN_PLAY && input.gatherHeld()) actions |= ACTION_GATHER;
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      startGame();
      return actions;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (actions & ACTION_INVENTORY && screen === SCREEN_PLAY) {
      showInventory = !showInventory;
      announce(showInventory ? 'Pack open.' : 'Pack closed.');
    }
    return actions;
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { x: 0, y: 0 }, 0, 0, true);
      return;
    }
    const events = world.step(STEP, input.direction(), aimAngle(input), actions, false);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      // One-shot presses reach the world on the first sub-step only: a single B press
      // must build one campfire, not one per catch-up step.
      let firstStep = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(firstStep ? actions : 0);
        firstStep = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, showInventory);
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberfall. Press Space or click to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
