// The screenshot scenes behind ?shot=day|night|pack|threat. Each one plays the real rules
// forward from a fresh vale for a fixed number of steps, steered by a simple autopilot (walk
// to the nearest node and gather it, build a fire when the pack allows, cook at the fire,
// keep the wolves at axe's length), so the frame is what a short game really looks like and
// the same seed always gives the same frame. Night scenes fast-forward the clock to dusk,
// then play on into the dark.
import { CRAFT, STEP } from './config.js';
import {
  ACTION_ATTACK, ACTION_BUILD, ACTION_COOK, ACTION_EAT_BERRY, ACTION_EAT_MEAL,
  ACTION_GATHER,
} from './input.js';
import { EVENT_OVER } from './world.js';
import {
  SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE,
} from './render.js';

const DAY_SECONDS = 24;
const NIGHT_SECONDS = 42;
const PACK_SECONDS = 30;
const THREAT_SECONDS = 46;

/** The nearest node the player can still work, or null. */
function nearestWorkable(state) {
  let best = null;
  let bestDist = Infinity;
  for (let index = 0; index < state.nodes.length; index += 1) {
    const node = state.nodes[index];
    if (node.hits <= 0) continue;
    const dx = node.x - state.player.x;
    const dy = node.y - state.player.y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  return best;
}

function nearestWolf(state) {
  let best = null;
  let bestDist = Infinity;
  for (let index = 0; index < state.wolves.length; index += 1) {
    const wolf = state.wolves[index];
    const dx = wolf.x - state.player.x;
    const dy = wolf.y - state.player.y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = wolf;
    }
  }
  return best;
}

/**
 * One autopilot step: move toward the nearest workable node and gather it; build a fire as
 * soon as the pack allows; at night, stand by the fire and swing at any wolf that closes in.
 * Returns the move direction, the aim angle and the one-shot actions for this step.
 */
function autopilot(world, scene) {
  const state = world.state;
  const player = state.player;
  const inv = state.inventory;
  let actions = 0;
  let move = { x: 0, y: 0 };
  let aim = player.facing;

  const wolf = nearestWolf(state);
  const wolfDist = wolf === null ? Infinity : Math.hypot(wolf.x - player.x, wolf.y - player.y);
  const wolfNear = wolf !== null && wolfDist < 130;

  // Hurt and close to death, the survivor falls back to the fire instead of chasing.
  if (player.health < 35 && state.fires.length > 0) {
    const fire = state.fires[0];
    const dx = fire.x - player.x;
    const dy = fire.y - player.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > 60) move = { x: dx / d, y: dy / d };
    if (wolfNear) {
      aim = Math.atan2(wolf.y - player.y, wolf.x - player.x);
      actions |= ACTION_ATTACK;
    }
    return { move, aim, actions };
  }

  if (wolfNear) {
    aim = Math.atan2(wolf.y - player.y, wolf.x - player.x);
    actions |= ACTION_ATTACK;
    // Close in and swing: a wolf at axe's reach is a dead wolf. Standing by the fire
    // while it circles is safe; stepping out to meet it is how meat gets in the pack.
    if (wolfDist > 95) move = { x: (wolf.x - player.x) / wolfDist, y: (wolf.y - player.y) / wolfDist };
    return { move, aim, actions };
  }

  // Build the fire the moment the pack can pay for it.
  if (state.fires.length === 0 && inv.wood >= CRAFT.campfireWood && inv.stone >= CRAFT.campfireStone) {
    actions |= ACTION_BUILD;
  }
  // Cook a meal whenever the fire is close and there is something to cook.
  if (state.fires.length > 0 && (inv.meat >= 1 || inv.berry >= 2)) {
    const fire = state.fires[0];
    const d = Math.hypot(fire.x - player.x, fire.y - player.y);
    if (d < CRAFT.fireRadius) actions |= ACTION_COOK;
  }
  // Eat when the belly runs low — or when hurt and a meal is at hand.
  if (player.hunger < 55 && inv.meal > 0) actions |= ACTION_EAT_MEAL;
  else if (player.hunger < 45 && inv.berry > 0) actions |= ACTION_EAT_BERRY;
  if (player.health < 50 && inv.meal > 0) actions |= ACTION_EAT_MEAL;
  else if (player.health < 35 && inv.berry > 0) actions |= ACTION_EAT_BERRY;

  // At night with a fire lit, stay warm beside it.
  if (state.nightNow && state.fires.length > 0) {
    const fire = state.fires[0];
    const dx = fire.x - player.x;
    const dy = fire.y - player.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > 70) move = { x: dx / d, y: dy / d };
    return { move, aim, actions };
  }

  // By day (or with no fire yet): walk to the nearest node and work it.
  const node = nearestWorkable(state);
  if (node === null) return { move, aim, actions };
  const dx = node.x - player.x;
  const dy = node.y - player.y;
  const d = Math.hypot(dx, dy);
  if (d > 70) {
    move = { x: dx / d, y: dy / d };
  } else {
    actions |= ACTION_GATHER;
    aim = Math.atan2(dy, dx);
  }
  return { move, aim, actions };
}

function playFor(world, seconds, scene) {
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const pilot = autopilot(world, scene);
    if (world.step(STEP, pilot.move, pilot.aim, pilot.actions, false) & EVENT_OVER) break;
  }
}

/** Skip the clock forward to just before nightfall, without playing. */
function fastForwardToDusk(world) {
  const state = world.state;
  state.time = 0.5;
}

/**
 * After a bite the player blinks for a second, hidden on alternate tenths — a screenshot
 * must not catch the hidden phase. Step the world (no input) until the player shows again
 * or the mercy runs out.
 */
function ensurePlayerVisible(world) {
  const player = world.state.player;
  let guard = 0;
  while (player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0 && guard < 60) {
    world.step(STEP, { x: 0, y: 0 }, 0, 0, false);
    guard += 1;
  }
}

export function stageShot(name, world) {
  world.reset();
  if (name === 'day') {
    playFor(world, DAY_SECONDS, 'day');
    ensurePlayerVisible(world);
    return { screen: SCREEN_PLAY, best: world.state.score, showInventory: false };
  }
  if (name === 'pack') {
    playFor(world, PACK_SECONDS, 'pack');
    ensurePlayerVisible(world);
    return { screen: SCREEN_PLAY, best: world.state.score, showInventory: true };
  }
  if (name === 'night') {
    playFor(world, DAY_SECONDS, 'night');
    fastForwardToDusk(world);
    playFor(world, NIGHT_SECONDS, 'night');
    ensurePlayerVisible(world);
    return { screen: SCREEN_PLAY, best: world.state.score, showInventory: false };
  }
  if (name === 'threat') {
    playFor(world, DAY_SECONDS, 'threat');
    fastForwardToDusk(world);
    playFor(world, THREAT_SECONDS, 'threat');
    // A threat scene needs the fight in frame: stage the nearest wolf at axe's reach, then
    // play the real rules until the axe is mid-swing with the wolf right on the player —
    // the frame shows the fight, a wounded wolf and the swing, not a pose.
    const player = world.state.player;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      let nearest = Infinity;
      for (let index = 0; index < world.state.wolves.length; index += 1) {
        const wolf = world.state.wolves[index];
        nearest = Math.min(nearest, Math.hypot(wolf.x - player.x, wolf.y - player.y));
      }
      // Stage the wolf inside the firelight, at axe's reach on the far side from the fire:
      // a wolf that close has already committed to the kill, so the frame catches the
      // fight — a wolf staged at the fire's edge only circles there, never closing in.
      if (nearest > 100) {
        const fire = world.state.fires[0];
        const angle = fire
          ? Math.atan2(player.y - fire.y, player.x - fire.x)
          : undefined;
        world.placeWolfNear(60, angle);
      }
      let caught = false;
      for (let index = 0; index < Math.round(4 / STEP); index += 1) {
        const pilot = autopilot(world, 'threat');
        world.step(STEP, pilot.move, pilot.aim, pilot.actions, false);
        const wolf = nearestWolf(world.state);
        const d = wolf === null ? Infinity : Math.hypot(wolf.x - player.x, wolf.y - player.y);
        if (wolf !== null && d < 80 && player.swing > 0.05) {
          caught = true;
          break;
        }
        if (world.state.player.health <= 0) break;
      }
      if (caught) break;
    }
    ensurePlayerVisible(world);
    return { screen: SCREEN_PLAY, best: world.state.score, showInventory: false };
  }
  // Any other name stages the title over a breathing vale.
  for (let index = 0; index < Math.round(5 / STEP); index += 1) {
    world.step(STEP, { x: 0, y: 0 }, 0, 0, true);
  }
  return { screen: SCREEN_TITLE, best: 0, showInventory: false };
}
