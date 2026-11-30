// Drawing only: the world's state and the current screen in, pixels out. A 1280x720 window
// of the vale is shown through a camera that follows the survivor; the sky's colour, the
// light and the dark follow the time of day, and at night the dark is cut by the glow of the
// player and every campfire. Flat shapes and canvas text, in the same wood-and-ember art as
// the HUD. Text that holds a number is rebuilt only when the number changes, so a frame
// allocates nothing.

import {
  CRAFT, FONT, FONT_UI, NIGHT_END, NIGHT_START, PALETTE, PLAYER, VIEW, WOLF,
  WORLD,
} from './config.js';
import { NODE_BUSH, NODE_ROCK, NODE_TREE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const PANEL = { width: 640, top: 150, line: 32, bottom: 76 };

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, camX: 0, camY: 0 };
  const scoreLabel = cachedLabel('Score ');
  const dayLabel = cachedLabel('Day ');
  const finalLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');
  const rainDrops = [];
  for (let index = 0; index < 90; index += 1) {
    rainDrops.push({ x: Math.random(), y: Math.random(), speed: 0.9 + Math.random() * 0.7 });
  }
  // The night's dark is painted here first, so its light holes never touch the world.
  const darkCanvas = document.createElement('canvas');
  darkCanvas.width = VIEW.width;
  darkCanvas.height = VIEW.height;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, font) {
    const key = `${size}|${font || FONT_UI}`;
    if (!fonts.has(key)) fonts.set(key, `${size}px ${font || FONT_UI}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function bar(x, y, width, height, fraction, fill, empty, border) {
    context.fillStyle = empty;
    context.fillRect(x, y, width, height);
    context.fillStyle = fill;
    context.fillRect(x, y, Math.max(0, width * fraction), height);
    context.strokeStyle = border;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
  }

  /** 0 at noon, 1 in the deep night; dawn and dusk pass through the middle. */
  function darkness(time) {
    if (time < NIGHT_START) return 0;
    if (time < NIGHT_START + 0.06) return (time - NIGHT_START) / 0.06 * 0.85;
    if (time < NIGHT_END - 0.06) return 1;
    if (time < NIGHT_END) return 1 - (time - (NIGHT_END - 0.06)) / 0.06 * 0.85;
    return 0;
  }

  function skyColour(time) {
    const d = darkness(time);
    const mix = (day, night) => Math.round(day + (night - day) * d);
    return `rgb(${mix(93, 29)}, ${mix(138, 43)}, ${mix(74, 51)})`;
  }

  function drawGround(state) {
    context.fillStyle = skyColour(state.time);
    context.fillRect(0, 0, WORLD.width, WORLD.height);
    // Grass tufts and stones, fixed by the world's decor.
    for (let index = 0; index < state.decor.length; index += 1) {
      const d = state.decor[index];
      if (d.kind === 0) {
        context.fillStyle = PALETTE.groundPatch;
        context.beginPath();
        context.arc(d.x, d.y, 7 * d.size, 0, Math.PI * 2);
        context.fill();
      } else {
        context.fillStyle = PALETTE.dirt;
        context.beginPath();
        context.ellipse(d.x, d.y, 10 * d.size, 6 * d.size, 0, 0, Math.PI * 2);
        context.fill();
      }
    }
    // The pond, west of the vale's heart.
    context.fillStyle = PALETTE.water;
    context.beginPath();
    context.ellipse(420, 560, 190, 120, 0.4, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.12)';
    context.beginPath();
    context.ellipse(400, 540, 120, 60, 0.4, 0, Math.PI * 2);
    context.fill();
  }

  function drawNode(node, elapsed) {
    const sway = Math.sin(elapsed * 0.9 + node.sway) * 2;
    if (node.kind === NODE_TREE) {
      context.fillStyle = PALETTE.treeTrunk;
      context.fillRect(node.x - 5 * node.size, node.y - 6, 10 * node.size, 26 * node.size);
      context.fillStyle = node.hits > 0 ? PALETTE.treeLeaf : '#5a6b4a';
      context.beginPath();
      context.moveTo(node.x + sway - 30 * node.size, node.y - 2);
      context.lineTo(node.x + sway, node.y - 62 * node.size);
      context.lineTo(node.x + sway + 30 * node.size, node.y - 2);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.treeLeafLight;
      context.beginPath();
      context.moveTo(node.x + sway - 20 * node.size, node.y - 14);
      context.lineTo(node.x + sway, node.y - 52 * node.size);
      context.lineTo(node.x + sway + 20 * node.size, node.y - 14);
      context.closePath();
      context.fill();
      if (node.hits === 0) {
        context.fillStyle = PALETTE.treeTrunk;
        context.fillRect(node.x - 9 * node.size, node.y - 8, 18 * node.size, 10 * node.size);
      }
    } else if (node.kind === NODE_ROCK) {
      context.fillStyle = node.hits > 0 ? PALETTE.rock : PALETTE.rockDark;
      context.beginPath();
      context.moveTo(node.x - 26 * node.size, node.y + 8);
      context.lineTo(node.x - 14 * node.size, node.y - 20 * node.size);
      context.lineTo(node.x + 12 * node.size, node.y - 24 * node.size);
      context.lineTo(node.x + 26 * node.size, node.y + 8);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.rockDark;
      context.beginPath();
      context.moveTo(node.x - 26 * node.size, node.y + 8);
      context.lineTo(node.x + 26 * node.size, node.y + 8);
      context.lineTo(node.x + 18 * node.size, node.y + 14);
      context.lineTo(node.x - 18 * node.size, node.y + 14);
      context.closePath();
      context.fill();
    } else {
      context.fillStyle = PALETTE.berryBush;
      context.beginPath();
      context.arc(node.x - 12 * node.size, node.y, 14 * node.size, 0, Math.PI * 2);
      context.arc(node.x + 12 * node.size, node.y, 14 * node.size, 0, Math.PI * 2);
      context.arc(node.x, node.y - 10 * node.size, 15 * node.size, 0, Math.PI * 2);
      context.fill();
      if (node.hits > 0) {
        context.fillStyle = PALETTE.berry;
        for (let b = 0; b < 5; b += 1) {
          const bx = node.x - 16 + b * 8;
          const by = node.y - 14 + (b % 2) * 12;
          context.beginPath();
          context.arc(bx, by, 3.4, 0, Math.PI * 2);
          context.fill();
        }
      }
    }
    // Hits left, as small notches above a worked node.
    if (node.hits > 0 && node.hits < node.maxHits) {
      context.fillStyle = PALETTE.text;
      context.font = `bold 13px ${FONT_UI}`;
      context.textAlign = 'center';
      context.fillText('×'.repeat(node.hits), node.x, node.y - 66 * node.size);
    }
  }

  function drawFire(fire, elapsed) {
    const flicker = Math.sin(elapsed * 11 + fire.flicker) * 3;
    const glow = context.createRadialGradient(fire.x, fire.y, 10, fire.x, fire.y, CRAFT.fireRadius);
    glow.addColorStop(0, PALETTE.fireGlow);
    glow.addColorStop(1, 'rgba(255, 150, 50, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(fire.x, fire.y, CRAFT.fireRadius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.rockDark;
    context.beginPath();
    context.arc(fire.x, fire.y + 6, 26, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.rock;
    context.beginPath();
    context.arc(fire.x, fire.y + 6, 19, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.fireOuter;
    context.beginPath();
    context.moveTo(fire.x - 13, fire.y + 4);
    context.quadraticCurveTo(fire.x - 16, fire.y - 22 + flicker, fire.x, fire.y - 30 + flicker);
    context.quadraticCurveTo(fire.x + 16, fire.y - 22 + flicker, fire.x + 13, fire.y + 4);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireMid;
    context.beginPath();
    context.moveTo(fire.x - 8, fire.y + 4);
    context.quadraticCurveTo(fire.x - 9, fire.y - 14 + flicker, fire.x, fire.y - 20 + flicker);
    context.quadraticCurveTo(fire.x + 9, fire.y - 14 + flicker, fire.x + 8, fire.y + 4);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.fireCore;
    context.beginPath();
    context.arc(fire.x, fire.y - 2 + flicker * 0.5, 5, 0, Math.PI * 2);
    context.fill();
  }

  function drawWolf(wolf, player, elapsed) {
    const bob = Math.sin(elapsed * 8 + wolf.x * 0.05) * 2;
    const flash = wolf.biteFlash > 0;
    context.fillStyle = flash ? '#8a8f9c' : PALETTE.wolf;
    context.beginPath();
    context.ellipse(wolf.x, wolf.y + bob, 26, 14, 0, 0, Math.PI * 2);
    context.fill();
    const dir = Math.atan2(player.y - wolf.y, player.x - wolf.x);
    const hx = wolf.x + Math.cos(dir) * 24;
    const hy = wolf.y + bob + Math.sin(dir) * 10;
    context.beginPath();
    context.arc(hx, hy, 11, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(hx - 8, hy - 8);
    context.lineTo(hx - 4, hy - 17);
    context.lineTo(hx, hy - 8);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(hx + 8, hy - 8);
    context.lineTo(hx + 4, hy - 17);
    context.lineTo(hx, hy - 8);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.wolfEye;
    context.beginPath();
    context.arc(hx + Math.cos(dir) * 5 - 2, hy - 3, 2.2, 0, Math.PI * 2);
    context.arc(hx + Math.cos(dir) * 5 + 3, hy - 3, 2.2, 0, Math.PI * 2);
    context.fill();
    // A health bar over a wounded wolf.
    if (wolf.health < WOLF.health) {
      bar(wolf.x - 20, wolf.y - 34, 40, 5, wolf.health / WOLF.health, PALETTE.heart, PALETTE.heartEmpty, 'rgba(0,0,0,0)');
    }
  }

  function drawPlayer(player, elapsed) {
    const blink = player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0;
    if (blink) return;
    const bob = player.moving ? Math.sin(elapsed * 10) * 2 : Math.sin(elapsed * 2) * 1;
    const fx = Math.cos(player.facing);
    const fy = Math.sin(player.facing);
    // Cloak.
    context.fillStyle = PALETTE.playerCloak;
    context.beginPath();
    context.moveTo(player.x + fx * 16, player.y + fy * 16 + bob);
    context.lineTo(player.x - fy * 15, player.y + fx * 15 + bob);
    context.lineTo(player.x - fx * 14, player.y - fy * 14 + bob);
    context.lineTo(player.x + fy * 15, player.y - fx * 15 + bob);
    context.closePath();
    context.fill();
    // Hood and face.
    context.fillStyle = PALETTE.playerHood;
    context.beginPath();
    context.arc(player.x, player.y + bob, 11, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.playerSkin;
    context.beginPath();
    context.arc(player.x + fx * 5, player.y + fy * 5 + bob, 6.5, 0, Math.PI * 2);
    context.fill();
    // The axe, swung when the player strikes.
    const swing = player.swing > 0 ? Math.sin((0.22 - player.swing) / 0.22 * Math.PI) * 1.4 : 0;
    const axeAngle = player.swingAngle + (player.swing > 0 ? -0.9 + swing : -0.5);
    const ax = player.x + Math.cos(axeAngle) * 26;
    const ay = player.y + Math.sin(axeAngle) * 26 + bob;
    context.strokeStyle = '#6b4a26';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(player.x + fx * 8, player.y + fy * 8 + bob);
    context.lineTo(ax, ay);
    context.stroke();
    context.fillStyle = '#c8ccd4';
    context.beginPath();
    context.arc(ax, ay, 7, 0, Math.PI * 2);
    context.fill();
    // Gathering progress, as a ring over the work.
    if (player.gatherTarget && player.gatherProgress > 0) {
      const t = player.gatherTarget;
      context.strokeStyle = PALETTE.text;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(t.x, t.y - 40, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (player.gatherProgress / PLAYER.gatherTime));
      context.stroke();
    }
  }

  function drawWorld(state) {
    drawGround(state);
    const player = state.player;
    // Painter's order: nodes and fires sorted by depth, then wolves, then the player.
    const drawables = [];
    for (let index = 0; index < state.nodes.length; index += 1) {
      drawables.push({ y: state.nodes[index].y, draw: () => drawNode(state.nodes[index], state.elapsed) });
    }
    for (let index = 0; index < state.fires.length; index += 1) {
      drawables.push({ y: state.fires[index].y, draw: () => drawFire(state.fires[index], state.elapsed) });
    }
    drawables.sort((a, b) => a.y - b.y);
    for (let index = 0; index < drawables.length; index += 1) drawables[index].draw();
    for (let index = 0; index < state.wolves.length; index += 1) drawWolf(state.wolves[index], player, state.elapsed);
    drawPlayer(player, state.elapsed);
    // A hint arrow toward the nearest gatherable node when the pack is empty.
    if (state.inventory.wood === 0 && state.inventory.stone === 0 && state.inventory.berry === 0) {
      let node = null;
      let bestDist = Infinity;
      for (let index = 0; index < state.nodes.length; index += 1) {
        const candidate = state.nodes[index];
        if (candidate.hits <= 0) continue;
        const dx = candidate.x - player.x;
        const dy = candidate.y - player.y;
        const d = dx * dx + dy * dy;
        if (d < bestDist) {
          bestDist = d;
          node = candidate;
        }
      }
      if (node) {
        const angle = Math.atan2(node.y - player.y, node.x - player.x);
        const ax = player.x + Math.cos(angle) * 52;
        const ay = player.y + Math.sin(angle) * 52;
        context.fillStyle = PALETTE.good;
        context.beginPath();
        context.moveTo(ax + Math.cos(angle) * 14, ay + Math.sin(angle) * 14);
        context.lineTo(ax + Math.cos(angle + 2.5) * 10, ay + Math.sin(angle + 2.5) * 10);
        context.lineTo(ax + Math.cos(angle - 2.5) * 10, ay + Math.sin(angle - 2.5) * 10);
        context.closePath();
        context.fill();
      }
    }
  }

  function drawNight(state) {
    const d = darkness(state.time);
    if (d <= 0) return;
    // The dark lives on its own canvas: the light holes are punched out of the dark alone,
    // never out of the world beneath it (destination-out on the main canvas would erase
    // the vale itself and leave a black hole where the light should be).
    const dctx = darkCanvas.getContext('2d');
    dctx.setTransform(1, 0, 0, 1, 0, 0);
    dctx.clearRect(0, 0, VIEW.width, VIEW.height);
    dctx.globalCompositeOperation = 'source-over';
    dctx.fillStyle = `rgba(8, 14, 42, ${0.62 * d})`;
    dctx.fillRect(0, 0, VIEW.width, VIEW.height);
    dctx.globalCompositeOperation = 'destination-out';
    const lights = [{ x: state.player.x - view.camX, y: state.player.y - view.camY, r: 190 }];
    for (let index = 0; index < state.fires.length; index += 1) {
      lights.push({ x: state.fires[index].x - view.camX, y: state.fires[index].y - view.camY, r: CRAFT.fireRadius });
    }
    for (let index = 0; index < lights.length; index += 1) {
      const light = lights[index];
      const glow = dctx.createRadialGradient(light.x, light.y, 10, light.x, light.y, light.r);
      glow.addColorStop(0, 'rgba(0,0,0,0.95)');
      glow.addColorStop(0.7, 'rgba(0,0,0,0.55)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = glow;
      dctx.beginPath();
      dctx.arc(light.x, light.y, light.r, 0, Math.PI * 2);
      dctx.fill();
    }
    context.drawImage(darkCanvas, view.camX, view.camY, VIEW.width, VIEW.height);
    // Stars prick through at night.
    if (d > 0.5) {
      context.fillStyle = `rgba(255,255,255,${0.5 * d})`;
      for (let index = 0; index < 40; index += 1) {
        const sx = view.camX + ((index * 173) % VIEW.width);
        const sy = view.camY + ((index * 97) % 260);
        context.fillRect(sx, sy, 2, 2);
      }
    }
  }

  function drawRain(state) {
    if (!state.raining) return;
    context.strokeStyle = 'rgba(180, 200, 220, 0.45)';
    context.lineWidth = 1.5;
    context.beginPath();
    for (let index = 0; index < rainDrops.length; index += 1) {
      const drop = rainDrops[index];
      drop.y += drop.speed * 0.012;
      if (drop.y > 1) {
        drop.y = 0;
        drop.x = Math.random();
      }
      const x = view.camX + drop.x * VIEW.width;
      const y = view.camY + drop.y * VIEW.height;
      context.moveTo(x, y);
      context.lineTo(x - 4, y + 14);
    }
    context.stroke();
  }

  function drawClock(state) {
    const cx = VIEW.width - 66;
    const cy = 52;
    context.fillStyle = PALETTE.hudPanel;
    context.beginPath();
    context.arc(cx, cy, 34, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.hudBorder;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(cx, cy, 34, 0, Math.PI * 2);
    context.stroke();
    const angle = state.time * Math.PI * 2 - Math.PI / 2;
    context.fillStyle = '#f2c94c';
    context.beginPath();
    context.arc(cx + Math.cos(angle) * 22, cy + Math.sin(angle) * 22, 6, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = state.nightNow ? '#9db4d8' : '#3f6d8e';
    context.beginPath();
    context.arc(cx, cy, 26, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#f2c94c';
    context.beginPath();
    context.arc(cx + Math.cos(angle) * 22, cy + Math.sin(angle) * 22, 6, 0, Math.PI * 2);
    context.fill();
    text(state.nightNow ? 'Night' : 'Day', cx, cy + 52, 14, PALETTE.text, 'center');
  }

  function drawHud(state, showInventory) {
    const player = state.player;
    const inv = state.inventory;
    // Top-left vitals.
    context.fillStyle = PALETTE.hudPanel;
    context.fillRect(14, 14, 300, 86);
    context.strokeStyle = PALETTE.hudBorder;
    context.lineWidth = 2;
    context.strokeRect(14, 14, 300, 86);
    text('♥ Health', 26, 30, 15, PALETTE.heart, 'left');
    bar(104, 22, 196, 16, player.health / PLAYER.maxHealth, PALETTE.heart, PALETTE.heartEmpty, '#2a1a1c');
    text(`${Math.ceil(player.health)}`, 306, 30, 15, PALETTE.text, 'right');
    text('🍖 Hunger', 26, 60, 15, PALETTE.hunger, 'left');
    bar(104, 52, 196, 16, player.hunger / PLAYER.maxHunger, PALETTE.hunger, PALETTE.hungerEmpty, '#2a2016');
    text(`${Math.ceil(player.hunger)}`, 306, 60, 15, PALETTE.text, 'right');
    text(dayLabel(state.day), 26, 88, 15, PALETTE.text, 'left');
    text(state.raining ? '🌧 Rain' : state.nearFire ? '🔥 Warm' : state.nightNow ? '🌙 Night' : '☀ Day', 150, 88, 15, PALETTE.muted, 'left');
    // Score, top centre.
    text(scoreLabel(state.score), VIEW.width / 2, 26, 24, PALETTE.text, 'center', FONT);
    text(`Wolves driven off: ${state.wolvesDown}   Gathered: ${state.gathered}`, VIEW.width / 2, 56, 14, PALETTE.muted, 'center');
    drawClock(state);
    // Hotbar: the pack, always visible at the bottom.
    const slots = [
      { key: '', label: '🪵 Wood', count: inv.wood },
      { key: '', label: '🪨 Stone', count: inv.stone },
      { key: '1', label: '🫐 Berry', count: inv.berry },
      { key: '2', label: '🍖 Meat', count: inv.meat },
      { key: '3', label: '🍲 Meal', count: inv.meal },
      { key: 'B', label: '🔥 Fire', count: inv.fires },
    ];
    const slotW = 92;
    const slotH = 56;
    const totalW = slots.length * slotW + (slots.length - 1) * 8;
    let sx = (VIEW.width - totalW) / 2;
    const sy = VIEW.height - slotH - 14;
    for (let index = 0; index < slots.length; index += 1) {
      const slot = slots[index];
      context.fillStyle = PALETTE.hudPanel;
      context.fillRect(sx, sy, slotW, slotH);
      context.strokeStyle = slot.count > 0 ? PALETTE.hudBorder : 'rgba(216,192,138,0.35)';
      context.lineWidth = slot.count > 0 ? 2 : 1;
      context.strokeRect(sx, sy, slotW, slotH);
      text(slot.label, sx + slotW / 2, sy + 20, 14, slot.count > 0 ? PALETTE.text : PALETTE.muted, 'center');
      text(String(slot.count), sx + slotW / 2, sy + 44, 20, slot.count > 0 ? PALETTE.text : PALETTE.muted, 'center');
      if (slot.key) text(`[${slot.key}]`, sx + slotW - 6, sy + slotH - 6, 10, PALETTE.muted, 'right');
      sx += slotW + 8;
    }
    // The message line, above the hotbar.
    if (state.message) {
      text(state.message, VIEW.width / 2, sy - 16, 17, PALETTE.text, 'center', FONT);
    }
    // Controls hint, top centre under the score — the bottom edge is no place for text.
    text('WASD move · E gather · B campfire · C cook · 1/2/3 eat · I pack · P pause', VIEW.width / 2, 82, 13, PALETTE.muted, 'center');
    if (showInventory) drawInventoryPanel(state);
  }

  function drawInventoryPanel(state) {
    const inv = state.inventory;
    const x = (VIEW.width - 520) / 2;
    const y = 120;
    const height = 380;
    context.fillStyle = 'rgba(10, 12, 10, 0.88)';
    context.fillRect(x, y, 520, height);
    context.strokeStyle = PALETTE.hudBorder;
    context.lineWidth = 2;
    context.strokeRect(x, y, 520, height);
    text("Survivor's Pack", VIEW.width / 2, y + 42, 28, PALETTE.text, 'center', FONT);
    const rows = [
      [`🪵  Wood — ${inv.wood}`, 'Chop pines with E'],
      [`🪨  Stone — ${inv.stone}`, 'Work boulders with E'],
      [`🫐  Berries — ${inv.berry}`, 'Pick bushes · eat with [1] · +16 hunger'],
      [`🍖  Meat — ${inv.meat}`, 'Wolves drop it · raw +12 hunger, −6 health'],
      [`🍲  Meals — ${inv.meal}`, 'Cook at a fire [C] · eat with [3] · +42 hunger'],
      [`🔥  Campfires — ${inv.fires}`, 'Build with [B]: 5 wood + 3 stone'],
    ];
    for (let index = 0; index < rows.length; index += 1) {
      const ry = y + 84 + index * 34;
      text(rows[index][0], x + 24, ry, 17, PALETTE.text, 'left');
      text(rows[index][1], x + 496, ry, 14, PALETTE.muted, 'right');
    }
    text('Recipes: Campfire = 5 wood + 3 stone · Meal = 1 meat or 2 berries', VIEW.width / 2, y + height - 44, 14, PALETTE.good, 'center');
    text('Wolves fear firelight — build one before dark.  Press I to close.', VIEW.width / 2, y + height - 18, 14, PALETTE.muted, 'center');
  }

  function drawPanel(title, lines, prompt, best) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (VIEW.width - PANEL.width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = 'rgba(14, 16, 12, 0.88)';
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.hudBorder;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, VIEW.width / 2, y + 78, 46, PALETTE.text, 'center', FONT);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], VIEW.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    if (best !== undefined) text(bestLabel(best), VIEW.width / 2, y + height - 66, 18, PALETTE.muted, 'center');
    text(prompt, VIEW.width / 2, y + height - 36, 22, '#f2c94c', 'center', FONT);
  }

  const TITLE_LINES = [
    'Chop wood, work stone, pick berries — and eat.',
    'Build a campfire before nightfall: its light keeps the wolves back.',
    'Cook wolf meat into meals. Survive 3 dawns to win the Vale.',
    'WASD / arrows to move · E gather · B campfire · C cook',
    '1 / 2 / 3 eat · I pack · P pause · Click to swing the axe',
    '',
  ];
  const PAUSED_LINES = ['The vale waits for you.'];
  const WIN_LINES = ['Three dawns survived — the Vale is yours.', ''];

  /** Paint one frame: the vale through the camera, then the HUD or a panel for the screen. */
  function draw(state, screen, best, showInventory) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#0c0f0c';
    context.fillRect(0, 0, canvas.width, canvas.height);
    const player = state.player;
    view.camX = Math.max(0, Math.min(WORLD.width - VIEW.width, player.x - VIEW.width / 2));
    view.camY = Math.max(0, Math.min(WORLD.height - VIEW.height, player.y - VIEW.height / 2));
    context.setTransform(view.scale, 0, 0, view.scale, view.x - view.camX * view.scale, view.y - view.camY * view.scale);
    drawWorld(state);
    drawNight(state);
    drawRain(state);
    // Back to view space for the HUD.
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = best > 0 ? `Best score ${best}` : 'A new vale, a new survivor.';
      drawPanel('Emberfall', TITLE_LINES, 'Press Space or click to begin', best);
      return;
    }
    drawHud(state, showInventory);
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to return to the Vale');
    else if (screen === SCREEN_OVER) {
      const lines = [`${finalLabel(state.score)}`, `You survived ${state.day - 1} night${state.day - 1 === 1 ? '' : 's'} · ${state.wolvesDown} wolves driven off`];
      drawPanel('The Vale Claims You', lines, 'Press Space or click to try again', best);
    } else if (screen === SCREEN_WIN) {
      WIN_LINES[1] = finalLabel(state.score);
      drawPanel('Dawn of the Third Day', WIN_LINES, 'Press Space to keep surviving', best);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
