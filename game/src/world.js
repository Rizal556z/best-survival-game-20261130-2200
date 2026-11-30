// The game's rules and state, with no drawing and no browser in it: the survivor, the vale's
// trees, rocks and berry bushes, the wolves that prowl after dark, the campfires the player
// builds, hunger and health, the day/night cycle and the weather. step() advances one fixed
// step and returns what happened as bit flags, so the caller can react without the world
// knowing about screens or sound. Nothing here allocates after createWorld returns.

import {
  CRAFT, DAY_LENGTH, FOOD, GATHER, NIGHT_END, NIGHT_START, PLAYER, SCORE, STEP, WEATHER,
  WIN_DAYS, WOLF, WORLD,
} from './config.js';
import {
  ACTION_ATTACK, ACTION_BUILD, ACTION_COOK, ACTION_EAT_BERRY, ACTION_EAT_MEAL,
  ACTION_EAT_MEAT, ACTION_GATHER,
} from './input.js';

export const NODE_TREE = 0;
export const NODE_ROCK = 1;
export const NODE_BUSH = 2;

export const EVENT_GATHER = 1;
export const EVENT_HIT = 2;
export const EVENT_WOLF_DOWN = 4;
export const EVENT_OVER = 8;
export const EVENT_DAWN = 16;
export const EVENT_NIGHT = 32;
export const EVENT_CRAFT = 64;
export const EVENT_EAT = 128;
export const EVENT_WIN = 256;

function distance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function createWorld(random) {
  const player = {
    x: WORLD.width / 2, y: WORLD.height / 2, radius: PLAYER.radius,
    health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
    invulnerable: 0, attackCooldown: 0, gatherProgress: 0, gatherTarget: null,
    swing: 0, swingAngle: 0, facing: -Math.PI / 2, moving: false,
  };
  const inventory = { wood: 0, stone: 0, berry: 0, meat: 0, meal: 0, fires: 0 };
  const nodes = [];
  const wolves = [];
  const fires = [];
  const decor = [];
  const state = {
    player, inventory, nodes, wolves, fires, decor,
    time: 0.12, day: 1, elapsed: 0,
    raining: false, rainTimer: WEATHER.changeEvery, rainLeft: 0,
    score: 0, gathered: 0, wolvesDown: 0, won: false,
    message: '', messageTimer: 0, nearFire: false, nightNow: false,
  };

  function scatter(count, margin, place) {
    for (let index = 0; index < count; index += 1) {
      const x = margin + random() * (WORLD.width - margin * 2);
      const y = margin + random() * (WORLD.height - margin * 2);
      place(x, y);
    }
  }

  function reset() {
    player.x = WORLD.width / 2;
    player.y = WORLD.height / 2;
    player.health = PLAYER.maxHealth;
    player.hunger = PLAYER.maxHunger;
    player.invulnerable = 0;
    player.attackCooldown = 0;
    player.gatherProgress = 0;
    player.gatherTarget = null;
    player.swing = 0;
    player.facing = -Math.PI / 2;
    inventory.wood = 0;
    inventory.stone = 0;
    inventory.berry = 0;
    inventory.meat = 0;
    inventory.meal = 0;
    inventory.fires = 0;
    nodes.length = 0;
    wolves.length = 0;
    fires.length = 0;
    decor.length = 0;
    state.time = 0.12;
    state.day = 1;
    state.elapsed = 0;
    state.raining = false;
    state.rainTimer = WEATHER.changeEvery;
    state.rainLeft = 0;
    state.score = 0;
    state.gathered = 0;
    state.wolvesDown = 0;
    state.won = false;
    state.message = '';
    state.messageTimer = 0;
    state.nearFire = false;
    state.nightNow = false;
    // The vale: a ring of pines and boulders, berry bushes in the clearings, a pond to the west.
    scatter(46, 90, (x, y) => nodes.push({
      kind: NODE_TREE, x, y, radius: 26, hits: GATHER.treeHits, maxHits: GATHER.treeHits,
      sway: random() * Math.PI * 2, size: 0.85 + random() * 0.4,
    }));
    scatter(26, 90, (x, y) => nodes.push({
      kind: NODE_ROCK, x, y, radius: 24, hits: GATHER.rockHits, maxHits: GATHER.rockHits,
      sway: random() * Math.PI * 2, size: 0.8 + random() * 0.45,
    }));
    scatter(20, 110, (x, y) => nodes.push({
      kind: NODE_BUSH, x, y, radius: 22, hits: GATHER.bushHits, maxHits: GATHER.bushHits,
      sway: random() * Math.PI * 2, size: 0.9 + random() * 0.3,
    }));
    scatter(140, 40, (x, y) => decor.push({ x, y, kind: random() < 0.6 ? 0 : 1, size: 0.5 + random() * 0.9 }));
    for (let index = 0; index < WOLF.baseCount; index += 1) spawnWolf(true);
  }

  function spawnWolf(far) {
    let x;
    let y;
    let tries = 0;
    do {
      const angle = random() * Math.PI * 2;
      const dist = far ? 700 + random() * 500 : 420 + random() * 260;
      x = clamp(player.x + Math.cos(angle) * dist, 60, WORLD.width - 60);
      y = clamp(player.y + Math.sin(angle) * dist, 60, WORLD.height - 60);
      tries += 1;
    } while (tries < 8 && distance(x, y, player.x, player.y) < 380);
    wolves.push({
      x, y, radius: WOLF.radius, health: WOLF.health, attackCooldown: 0,
      wanderAngle: random() * Math.PI * 2, wanderTimer: 0, biteFlash: 0, state: 'prowl',
    });
  }

  function nearestNode(maxDist) {
    let best = null;
    let bestDist = maxDist;
    for (let index = 0; index < nodes.length; index += 1) {
      const node = nodes[index];
      if (node.hits <= 0) continue;
      const d = distance(player.x, player.y, node.x, node.y) - node.radius;
      if (d < bestDist) {
        bestDist = d;
        best = node;
      }
    }
    return best;
  }

  function nearestFire(maxDist) {
    for (let index = 0; index < fires.length; index += 1) {
      if (distance(player.x, player.y, fires[index].x, fires[index].y) < maxDist) return fires[index];
    }
    return null;
  }

  function say(text) {
    state.message = text;
    state.messageTimer = 3.2;
  }

  function isNight() {
    return state.time >= NIGHT_START && state.time < NIGHT_END;
  }

  /** Spend a resource; true when the player could afford it. */
  function spend(kind, amount) {
    if (inventory[kind] < amount) return false;
    inventory[kind] -= amount;
    return true;
  }

  /** Start gathering the nearest node, or keep at the one already in hand. */
  function gather() {
    const node = player.gatherTarget && player.gatherTarget.hits > 0
      ? player.gatherTarget : nearestNode(PLAYER.gatherReach);
    if (node === null) {
      say('Nothing to gather here — find a pine, a boulder or a berry bush.');
      return 0;
    }
    player.gatherTarget = node;
    player.gatherProgress += STEP;
    if (player.gatherProgress < PLAYER.gatherTime) return 0;
    player.gatherProgress = 0;
    node.hits -= 1;
    state.gathered += 1;
    state.score += SCORE.perGather;
    if (node.kind === NODE_TREE) {
      inventory.wood += GATHER.treeWood;
      if (node.hits === 0) say('The pine is spent — a stump remains.');
    } else if (node.kind === NODE_ROCK) {
      inventory.stone += GATHER.rockStone;
      if (node.hits === 0) say('The boulder is worked out.');
    } else {
      inventory.berry += GATHER.bushBerries;
      if (node.hits === 0) say('The bush is picked bare.');
    }
    return EVENT_GATHER;
  }

  /** Build a campfire at the player's feet, when the pack holds the wood and stone. */
  function buildFire() {
    if (inventory.wood < CRAFT.campfireWood || inventory.stone < CRAFT.campfireStone) {
      say(`A campfire needs ${CRAFT.campfireWood} wood and ${CRAFT.campfireStone} stone.`);
      return 0;
    }
    inventory.wood -= CRAFT.campfireWood;
    inventory.stone -= CRAFT.campfireStone;
    inventory.fires += 1;
    const angle = player.facing + Math.PI;
    fires.push({
      x: clamp(player.x + Math.cos(angle) * 64, 50, WORLD.width - 50),
      y: clamp(player.y + Math.sin(angle) * 64, 50, WORLD.height - 50),
      flicker: random() * Math.PI * 2,
    });
    say('Campfire lit — its light keeps the wolves back.');
    return EVENT_CRAFT;
  }

  /** Cook beside a fire: meat becomes a hot meal, or two berries become one. */
  function cook() {
    const fire = nearestFire(CRAFT.fireRadius + 40);
    if (fire === null) {
      say('Cooking needs a campfire — stand close to one.');
      return 0;
    }
    if (inventory.meat >= CRAFT.cookMeat) {
      inventory.meat -= CRAFT.cookMeat;
      inventory.meal += 1;
      say('Wolf meat roasts into a hearty meal.');
      return EVENT_CRAFT;
    }
    if (inventory.berry >= CRAFT.cookBerries) {
      inventory.berry -= CRAFT.cookBerries;
      inventory.meal += 1;
      say('Berries simmer into a warm meal.');
      return EVENT_CRAFT;
    }
    say('Nothing to cook — bring meat or berries to the fire.');
    return 0;
  }

  /** Eat one unit of the named food, when the pack holds it. */
  function eat(kind) {
    if (inventory[kind] <= 0) {
      say(kind === 'berry' ? 'No berries left.' : kind === 'meat' ? 'No meat left.' : 'No meals left.');
      return 0;
    }
    inventory[kind] -= 1;
    if (kind === 'berry') {
      player.hunger = clamp(player.hunger + FOOD.berryHunger, 0, PLAYER.maxHunger);
      say('Berries — sweet, and a little filling.');
    } else if (kind === 'meat') {
      player.hunger = clamp(player.hunger + FOOD.meatHunger, 0, PLAYER.maxHunger);
      player.health = clamp(player.health + FOOD.meatHealth, 0, PLAYER.maxHealth);
      say('Raw meat — filling, but it turns the stomach.');
    } else {
      player.hunger = clamp(player.hunger + FOOD.mealHunger, 0, PLAYER.maxHunger);
      player.health = clamp(player.health + FOOD.mealHealth, 0, PLAYER.maxHealth);
      say('A hot meal — strength returns.');
    }
    return EVENT_EAT;
  }

  /** Swing the axe toward an angle; wolves in the arc take the hit. */
  function attack(angle) {
    if (player.attackCooldown > 0) return 0;
    player.attackCooldown = PLAYER.attackCooldown;
    player.swing = 0.22;
    player.swingAngle = angle;
    player.facing = angle;
    let events = 0;
    for (let index = wolves.length - 1; index >= 0; index -= 1) {
      const wolf = wolves[index];
      const d = distance(player.x, player.y, wolf.x, wolf.y);
      if (d > PLAYER.attackRange + wolf.radius) continue;
      let diff = Math.atan2(wolf.y - player.y, wolf.x - player.x) - angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > PLAYER.attackArc / 2 + 0.35) continue;
      wolf.health -= PLAYER.attackDamage;
      wolf.biteFlash = 0.25;
      if (wolf.health <= 0) {
        wolves.splice(index, 1);
        inventory.meat += 1;
        state.wolvesDown += 1;
        state.score += SCORE.perWolf;
        say('The wolf falls — its meat goes in the pack.');
        events |= EVENT_WOLF_DOWN;
      }
    }
    return events;
  }

  function stepWolves(dt) {
    const night = isNight();
    const target = WOLF.baseCount + Math.min(WOLF.maxCount - WOLF.baseCount, (state.day - 1) * WOLF.perDay);
    if (night && wolves.length < target) spawnWolf(false);
    // At night the vale must feel hunted: if no wolf is near the survivor, one closes in.
    // Capped at the night's pack, so a far-off spawn can never cascade into a swarm.
    if (night && wolves.length < WOLF.maxCount) {
      let near = false;
      for (let index = 0; index < wolves.length; index += 1) {
        if (distance(wolves[index].x, wolves[index].y, player.x, player.y) < 500) {
          near = true;
          break;
        }
      }
      if (!near) spawnWolf(false);
    }
    for (let index = wolves.length - 1; index >= 0; index -= 1) {
      const wolf = wolves[index];
      if (wolf.attackCooldown > 0) wolf.attackCooldown -= dt;
      if (wolf.biteFlash > 0) wolf.biteFlash -= dt;
      const d = distance(wolf.x, wolf.y, player.x, player.y);
      // A wolf will not cross a campfire's light.
      let fearX = 0;
      let fearY = 0;
      for (let f = 0; f < fires.length; f += 1) {
        const fd = distance(wolf.x, wolf.y, fires[f].x, fires[f].y);
        if (fd < WOLF.fireFear) {
          fearX += (wolf.x - fires[f].x) / (fd || 1);
          fearY += (wolf.y - fires[f].y) / (fd || 1);
        }
      }
      let mx = 0;
      let my = 0;
      const speed = night ? WOLF.nightSpeed : WOLF.speed;
      // A wolf keeps clear of a campfire's light — unless the survivor runs it down: a
      // cornered wolf turns and fights, so hunting wolves costs blood, not just time.
      const cornered = d < 70;
      if (!cornered && (fearX !== 0 || fearY !== 0)) {
        // Fleeing must never charge through the survivor: when the way out of the
        // firelight runs at the player, the wolf sidesteps around instead.
        const fearLen = Math.sqrt(fearX * fearX + fearY * fearY) || 1;
        const fx = fearX / fearLen;
        const fy = fearY / fearLen;
        const toPlayerX = (player.x - wolf.x) / d;
        const toPlayerY = (player.y - wolf.y) / d;
        if (fx * toPlayerX + fy * toPlayerY > 0.3) {
          mx = -fy * speed;
          my = fx * speed;
        } else {
          mx = fx * speed;
          my = fy * speed;
        }
        wolf.state = 'flee';
      } else if (night && d < 750) {
        mx = ((player.x - wolf.x) / d) * speed;
        my = ((player.y - wolf.y) / d) * speed;
        wolf.state = 'hunt';
      } else {
        wolf.wanderTimer -= dt;
        if (wolf.wanderTimer <= 0) {
          wolf.wanderTimer = 2 + random() * 3;
          wolf.wanderAngle = random() * Math.PI * 2;
        }
        mx = Math.cos(wolf.wanderAngle) * speed * 0.35;
        my = Math.sin(wolf.wanderAngle) * speed * 0.35;
        wolf.state = 'prowl';
      }
      wolf.x = clamp(wolf.x + mx * dt, 40, WORLD.width - 40);
      wolf.y = clamp(wolf.y + my * dt, 40, WORLD.height - 40);
      if (d < WOLF.attackRange && wolf.attackCooldown <= 0 && player.invulnerable <= 0) {
        wolf.attackCooldown = WOLF.attackCooldown;
        player.health -= WOLF.damage;
        player.invulnerable = PLAYER.invulnerable;
        say('A wolf bites — drive it off or reach the fire!');
        return EVENT_HIT;
      }
    }
    return 0;
  }

  /**
   * One fixed step. `move` is the held direction (-1..1 each axis), `aim` the axe's angle,
   * `actions` the one-shot presses this step. With `harmless` set (the title screen's
   * backdrop) the vale breathes but nothing touches the player and nothing scores.
   */
  function step(dt, move, aim, actions, harmless) {
    let events = 0;
    state.elapsed += dt;
    const wasNight = state.nightNow;
    state.time += dt / DAY_LENGTH;
    if (state.time >= 1) {
      state.time -= 1;
      state.day += 1;
      state.score += SCORE.perDay;
      events |= EVENT_DAWN;
      say(`Dawn of day ${state.day} — you survived the night.`);
      if (state.day > WIN_DAYS && !state.won) {
        state.won = true;
        events |= EVENT_WIN;
      }
    }
    state.nightNow = isNight();
    if (state.nightNow && !wasNight) {
      events |= EVENT_NIGHT;
      say('Night falls — the wolves are out. Keep a fire close.');
    }

    // Weather: showers come and go, and hunger bites faster in the rain.
    state.rainTimer -= dt;
    if (state.rainTimer <= 0) {
      state.rainTimer = WEATHER.changeEvery + random() * 10;
      if (!state.raining && random() < WEATHER.rainChance) {
        state.raining = true;
        state.rainLeft = WEATHER.rainLength;
        say('Rain moves in over the vale.');
      }
    }
    if (state.raining) {
      state.rainLeft -= dt;
      if (state.rainLeft <= 0) state.raining = false;
    }
    if (state.messageTimer > 0) {
      state.messageTimer -= dt;
      if (state.messageTimer <= 0) state.message = '';
    }

    const speed = PLAYER.speed;
    const len = Math.sqrt(move.x * move.x + move.y * move.y) || 1;
    const nx = move.x / len;
    const ny = move.y / len;
    player.moving = move.x !== 0 || move.y !== 0;
    if (player.moving) {
      player.x = clamp(player.x + nx * speed * dt, 40, WORLD.width - 40);
      player.y = clamp(player.y + ny * speed * dt, 40, WORLD.height - 40);
      player.facing = Math.atan2(ny, nx);
    }
    if (player.invulnerable > 0) player.invulnerable -= dt;
    if (player.attackCooldown > 0) player.attackCooldown -= dt;
    if (player.swing > 0) player.swing -= dt;

    if (!harmless) {
      // Hunger drains; an empty belly eats health. A fire's warmth mends it.
      const drain = state.raining ? PLAYER.rainHungerDrain : PLAYER.hungerDrain;
      player.hunger = clamp(player.hunger - drain * dt, 0, PLAYER.maxHunger);
      state.nearFire = nearestFire(CRAFT.fireRadius) !== null;
      if (player.hunger <= 0) player.health -= PLAYER.starveDrain * dt;
      else if (state.nearFire && player.health < PLAYER.maxHealth) {
        player.health = clamp(player.health + PLAYER.firesideHeal * dt, 0, PLAYER.maxHealth);
      }
      if (actions & ACTION_GATHER) events |= gather();
      else {
        player.gatherProgress = 0;
        player.gatherTarget = null;
      }
      if (actions & ACTION_BUILD) events |= buildFire();
      if (actions & ACTION_COOK) events |= cook();
      if (actions & ACTION_EAT_BERRY) events |= eat('berry');
      if (actions & ACTION_EAT_MEAT) events |= eat('meat');
      if (actions & ACTION_EAT_MEAL) events |= eat('meal');
      if (actions & ACTION_ATTACK) events |= attack(aim);
      events |= stepWolves(dt);
      if (player.health <= 0) {
        player.health = 0;
        events |= EVENT_OVER;
      }
    }
    return events;
  }

  /**
   * Staging for the threat screenshot: put the nearest wolf at `dist` from the player, at
   * `angle` when given (otherwise any direction), spawning one if the vale holds none. The
   * wolf is a live entity after this — it hunts, bites and can be driven off by the same
   * rules as any other.
   */
  function placeWolfNear(dist, angle) {
    let wolf = null;
    let bestDist = Infinity;
    for (let index = 0; index < wolves.length; index += 1) {
      const d = distance(wolves[index].x, wolves[index].y, player.x, player.y);
      if (d < bestDist) {
        bestDist = d;
        wolf = wolves[index];
      }
    }
    if (wolf === null) {
      spawnWolf(false);
      wolf = wolves[wolves.length - 1];
    }
    const a = angle === undefined ? random() * Math.PI * 2 : angle;
    wolf.x = clamp(player.x + Math.cos(a) * dist, 60, WORLD.width - 60);
    wolf.y = clamp(player.y + Math.sin(a) * dist, 60, WORLD.height - 60);
    wolf.state = 'hunt';
  }

  reset();
  return {
    state, reset, step, gather, buildFire, cook, eat, attack, placeWolfNear,
    nearestNode, nearestFire, isNight, say,
  };
}
