// Every tuning number and colour in one place. The world is a fixed 2400x1500 vale; the
// renderer shows a 1280x720 window of it through a camera that follows the survivor, so no
// rule below depends on the screen size. A day lasts DAY_LENGTH seconds of play.

export const WORLD = { width: 2400, height: 1500 };
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day/night cycle, in seconds of play. Night falls at NIGHT_START of the cycle. */
export const DAY_LENGTH = 150;
export const NIGHT_START = 0.58;
export const NIGHT_END = 0.96;

export const PLAYER = {
  radius: 20,
  speed: 230,
  maxHealth: 100,
  maxHunger: 100,
  /** Hunger lost per second; faster while it rains. */
  hungerDrain: 0.42,
  rainHungerDrain: 0.6,
  /** Health lost per second while starving (hunger at 0). */
  starveDrain: 3,
  /** Health regained per second while warm beside a campfire. */
  firesideHeal: 1.2,
  /** Seconds of mercy after being bitten. */
  invulnerable: 1.0,
  /** Reach of an axe swing, in pixels from the player's centre. */
  attackRange: 78,
  attackArc: 1.9,
  attackDamage: 25,
  attackCooldown: 0.55,
  /** Seconds of work to gather one node. */
  gatherTime: 0.8,
  gatherReach: 92,
};

export const GATHER = {
  treeWood: 3,
  treeHits: 3,
  rockStone: 3,
  rockHits: 3,
  bushBerries: 3,
  bushHits: 2,
};

export const FOOD = {
  berryHunger: 16,
  meatHunger: 12,
  meatHealth: -6,
  mealHunger: 42,
  mealHealth: 12,
};

export const CRAFT = {
  /** A campfire costs this much wood and stone, and is the game's one building. */
  campfireWood: 5,
  campfireStone: 3,
  /** A meal cooks from 1 meat beside a fire, or from 2 berries. */
  cookMeat: 1,
  cookBerries: 2,
  /** How far a campfire's light and safety reach, in pixels. */
  fireRadius: 210,
};

export const WOLF = {
  radius: 17,
  health: 100,
  speed: 165,
  nightSpeed: 240,
  damage: 18,
  attackRange: 46,
  attackCooldown: 0.8,
  /** Wolves keep this far from a lit campfire. */
  fireFear: 190,
  /** How many prowl at once on day 1; one more joins each dawn, up to this many. */
  baseCount: 2,
  perDay: 1,
  maxCount: 5,
};

/** How often the weather turns, and how long a shower lasts, in seconds. */
export const WEATHER = { changeEvery: 34, rainChance: 0.35, rainLength: 16 };

export const SCORE = { perDay: 100, perWolf: 25, perGather: 2 };

/** Survive this many dawns to win the Vale; play continues endlessly after. */
export const WIN_DAYS = 3;

export const PALETTE = {
  grassDay: '#5d8a4a',
  grassDusk: '#6b6a42',
  grassNight: '#1d2b33',
  groundPatch: '#4c7a3e',
  dirt: '#7a5c38',
  water: '#3f6d8e',
  treeTrunk: '#5e4630',
  treeLeaf: '#2f6b2a',
  treeLeafLight: '#4d8f3c',
  rock: '#8d8d94',
  rockDark: '#6b6b72',
  berryBush: '#2e5d2a',
  berry: '#d84a5a',
  playerCloak: '#c97b2e',
  playerHood: '#8a4f1d',
  playerSkin: '#e8b98a',
  wolf: '#5a5f6b',
  wolfDark: '#3c4048',
  wolfEye: '#ff5a3c',
  fireCore: '#ffcf4d',
  fireMid: '#ff8a2a',
  fireOuter: '#e5532a',
  fireGlow: 'rgba(255, 150, 50, 0.28)',
  nightTint: 'rgba(8, 14, 42, 0.62)',
  duskTint: 'rgba(70, 40, 60, 0.30)',
  hudPanel: 'rgba(16, 20, 16, 0.72)',
  hudBorder: '#d8c08a',
  text: '#f4ead2',
  muted: '#b8ac8e',
  heart: '#e5534b',
  heartEmpty: '#4a3436',
  hunger: '#e8a33d',
  hungerEmpty: '#4a3d2a',
  danger: '#ff5a3c',
  good: '#7ed07e',
};

export const FONT = 'Georgia, "Times New Roman", serif';
export const FONT_UI = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'emberfall.best';
