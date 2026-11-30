// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the
// backdrop colour. A camera follows the player across the 2400x1600 marsh, and night
// falls as a darkness layer with warm holes cut out where the firelight reaches.
import { FIELD, FIRE, FONT, ITEM_NAMES, NIGHTS_TO_WIN, PALETTE, WORLD } from './config.js';
import { clockAt } from './time.js';
import { RECIPES, craftBlockReason } from './crafting.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const PANEL = { width: 640, top: 110, line: 32, bottom: 64 };
const SLOT = 52;
const CRAFT_W = 216;

/** A tiny hash of grid coordinates, for stable ground shading without stored state. */
function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  const lightContext = lightCanvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const camera = { x: WORLD.width / 2, y: WORLD.height / 2 };
  const buttons = [];
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    lightCanvas.width = width;
    lightCanvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function toScreen(wx, wy) {
    return {
      x: view.x + (wx - camera.x + FIELD.width / 2) * view.scale,
      y: view.y + (wy - camera.y + FIELD.height / 2) * view.scale,
    };
  }

  /** Convert a canvas pixel (mouse) to world coordinates. */
  function toWorld(mx, my) {
    return {
      x: camera.x + (mx - view.x) / view.scale - FIELD.width / 2,
      y: camera.y + (my - view.y) / view.scale - FIELD.height / 2,
    };
  }

  function circle(wx, wy, r, color) {
    const p = toScreen(wx, wy);
    context.fillStyle = color;
    context.beginPath();
    context.arc(p.x, p.y, Math.max(0.5, r * view.scale), 0, 6.2832);
    context.fill();
  }

  function bar(x, y, w, h, frac, color, label, valueText) {
    context.fillStyle = 'rgba(0,0,0,0.55)';
    context.fillRect(x, y, w, h);
    context.fillStyle = color;
    context.fillRect(x + 2, y + 2, Math.max(0, (w - 4) * Math.min(1, Math.max(0, frac))), h - 4);
    context.strokeStyle = 'rgba(255,255,255,0.25)';
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y + 0.5, w, h);
    text(label, x, y - 6, 13, PALETTE.text, 'left');
    text(valueText, x + w, y - 6, 13, PALETTE.text, 'right');
  }

  function drawItemIcon(item, cx, cy, s) {
    context.save();
    context.translate(cx, cy);
    if (item === 'wood') {
      context.fillStyle = '#6b4423';
      context.fillRect(-s * 0.4, -s * 0.16, s * 0.8, s * 0.32);
      context.fillStyle = '#c89a5e';
      context.beginPath();
      context.arc(s * 0.4, 0, s * 0.16, 0, 6.2832);
      context.fill();
    } else if (item === 'stone') {
      context.fillStyle = PALETTE.rockLight;
      context.beginPath();
      context.moveTo(-s * 0.35, s * 0.25);
      context.lineTo(-s * 0.3, -s * 0.25);
      context.lineTo(s * 0.15, -s * 0.35);
      context.lineTo(s * 0.4, s * 0.1);
      context.lineTo(s * 0.2, s * 0.3);
      context.closePath();
      context.fill();
    } else if (item === 'fiber') {
      context.strokeStyle = '#7dc383';
      context.lineWidth = s * 0.09;
      for (let i = -1; i <= 1; i += 1) {
        context.beginPath();
        context.moveTo(i * s * 0.22, s * 0.35);
        context.quadraticCurveTo(i * s * 0.3, 0, i * s * 0.14, -s * 0.35);
        context.stroke();
      }
    } else if (item === 'berries') {
      context.fillStyle = PALETTE.berry;
      for (const [ox, oy] of [[-0.18, -0.1], [0.16, -0.14], [0, 0.18]]) {
        context.beginPath();
        context.arc(ox * s, oy * s, s * 0.16, 0, 6.2832);
        context.fill();
      }
    } else if (item === 'glowcap') {
      context.fillStyle = PALETTE.glowcapStem;
      context.fillRect(-s * 0.07, -s * 0.1, s * 0.14, s * 0.45);
      context.fillStyle = PALETTE.glowcap;
      context.beginPath();
      context.arc(0, -s * 0.12, s * 0.32, Math.PI, 0);
      context.closePath();
      context.fill();
    } else if (item === 'meat') {
      context.fillStyle = '#d98a7a';
      context.beginPath();
      context.ellipse(0, 0, s * 0.36, s * 0.24, -0.4, 0, 6.2832);
      context.fill();
      context.fillStyle = '#f3e6dc';
      context.beginPath();
      context.arc(s * 0.3, -s * 0.22, s * 0.1, 0, 6.2832);
      context.fill();
    } else if (item === 'meal') {
      context.fillStyle = '#8a5a2e';
      context.beginPath();
      context.arc(0, s * 0.05, s * 0.32, 0, Math.PI);
      context.closePath();
      context.fill();
      context.fillStyle = '#ffb347';
      context.beginPath();
      context.arc(0, s * 0.02, s * 0.24, Math.PI, 0);
      context.closePath();
      context.fill();
    } else if (item === 'bandage') {
      context.fillStyle = '#f3ead8';
      context.fillRect(-s * 0.32, -s * 0.18, s * 0.64, s * 0.36);
      context.strokeStyle = '#c94f6d';
      context.lineWidth = s * 0.07;
      context.beginPath();
      context.moveTo(-s * 0.32, 0);
      context.lineTo(s * 0.32, 0);
      context.stroke();
    }
    context.restore();
  }

  function drawGround(state, clock) {
    // Base moss, shaded in a stable grid so the marsh reads as terrain, not flat colour.
    const topLeft = toScreen(camera.x - FIELD.width / 2, camera.y - FIELD.height / 2);
    context.fillStyle = PALETTE.moss;
    context.fillRect(topLeft.x, topLeft.y, FIELD.width * view.scale, FIELD.height * view.scale);
    const cell = 170;
    const gx0 = Math.floor((camera.x - FIELD.width / 2) / cell);
    const gy0 = Math.floor((camera.y - FIELD.height / 2) / cell);
    for (let gy = gy0; gy < gy0 + FIELD.height / cell + 2; gy += 1) {
      for (let gx = gx0; gx < gx0 + FIELD.width / cell + 2; gx += 1) {
        const r = hash(gx, gy);
        if (r < 0.45) continue;
        const p = toScreen(gx * cell, gy * cell);
        context.fillStyle = r > 0.75 ? PALETTE.mossLight : PALETTE.mossDark;
        context.globalAlpha = 0.5;
        context.beginPath();
        context.ellipse(p.x + cell * view.scale * 0.5, p.y + cell * view.scale * 0.5,
          cell * view.scale * (0.35 + r * 0.3), cell * view.scale * 0.3, 0, 0, 6.2832);
        context.fill();
        context.globalAlpha = 1;
      }
    }
    // Ponds.
    for (const pond of state.ponds) {
      const p = toScreen(pond.x, pond.y);
      context.fillStyle = PALETTE.pondEdge;
      context.beginPath();
      context.ellipse(p.x, p.y, pond.r * view.scale, pond.r * 0.72 * view.scale, 0, 0, 6.2832);
      context.fill();
      context.fillStyle = PALETTE.pond;
      context.beginPath();
      context.ellipse(p.x, p.y, (pond.r - 8) * view.scale, (pond.r - 8) * 0.72 * view.scale, 0, 0, 6.2832);
      context.fill();
      context.strokeStyle = 'rgba(125,249,255,0.25)';
      context.lineWidth = 2;
      context.beginPath();
      context.ellipse(p.x, p.y, pond.r * 0.45 * view.scale, pond.r * 0.3 * view.scale, 0, 0.4, 2.2);
      context.stroke();
    }
    // Reeds and pebbles.
    for (const item of state.decor) {
      const p = toScreen(item.x, item.y);
      if (p.x < view.x - 40 || p.x > view.x + FIELD.width * view.scale + 40) continue;
      if (item.kind === 'reed') {
        context.strokeStyle = PALETTE.reed;
        context.lineWidth = 2 * view.scale;
        const sway = Math.sin(state.elapsed * 1.2 + item.sway) * 4 * view.scale;
        context.beginPath();
        context.moveTo(p.x, p.y);
        context.lineTo(p.x + sway, p.y - 22 * item.scale * view.scale);
        context.stroke();
      } else {
        context.fillStyle = 'rgba(125,134,148,0.5)';
        context.beginPath();
        context.arc(p.x, p.y, 3 * item.scale * view.scale, 0, 6.2832);
        context.fill();
      }
    }
  }

  function drawNode(node, time) {
    const p = toScreen(node.x, node.y);
    const s = node.scale * view.scale;
    if (!node.active) {
      context.fillStyle = 'rgba(238,241,245,0.25)';
      context.beginPath();
      context.arc(p.x, p.y, 4 * s, 0, 6.2832);
      context.fill();
      return;
    }
    const sway = Math.sin(time * 1.4 + node.sway) * 2 * s;
    if (node.kind === 'tree') {
      context.fillStyle = PALETTE.treeTrunk;
      context.fillRect(p.x - 4 * s, p.y - 6 * s, 8 * s, 22 * s);
      context.fillStyle = PALETTE.treeLeaf;
      context.beginPath();
      context.arc(p.x + sway, p.y - 26 * s, 20 * s, 0, 6.2832);
      context.fill();
      context.fillStyle = PALETTE.treeLeafLight;
      context.beginPath();
      context.arc(p.x + sway - 6 * s, p.y - 32 * s, 12 * s, 0, 6.2832);
      context.fill();
      if (node.hits < node.maxHits) {
        context.fillStyle = '#fff';
        context.fillRect(p.x - 14 * s, p.y - 52 * s, 28 * s * (node.hits / node.maxHits), 4 * s);
      }
    } else if (node.kind === 'rock') {
      context.fillStyle = PALETTE.rock;
      context.beginPath();
      context.moveTo(p.x - 18 * s, p.y + 8 * s);
      context.lineTo(p.x - 12 * s, p.y - 14 * s);
      context.lineTo(p.x + 8 * s, p.y - 16 * s);
      context.lineTo(p.x + 18 * s, p.y + 6 * s);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.rockLight;
      context.beginPath();
      context.moveTo(p.x - 12 * s, p.y - 14 * s);
      context.lineTo(p.x + 8 * s, p.y - 16 * s);
      context.lineTo(p.x + 2 * s, p.y - 2 * s);
      context.closePath();
      context.fill();
    } else if (node.kind === 'bush') {
      context.fillStyle = '#2c5a34';
      context.beginPath();
      context.arc(p.x, p.y - 6 * s, 16 * s, 0, 6.2832);
      context.arc(p.x + 12 * s, p.y, 11 * s, 0, 6.2832);
      context.arc(p.x - 12 * s, p.y, 11 * s, 0, 6.2832);
      context.fill();
      context.fillStyle = PALETTE.berry;
      for (const [ox, oy] of [[-8, -12], [6, -14], [12, -2], [-2, -4]]) {
        context.beginPath();
        context.arc(p.x + ox * s, p.y + oy * s, 3.4 * s, 0, 6.2832);
        context.fill();
      }
    } else if (node.kind === 'glowcap') {
      const glow = 0.5 + 0.5 * Math.sin(time * 2 + node.sway);
      context.fillStyle = `rgba(89,242,226,${0.12 + glow * 0.2})`;
      context.beginPath();
      context.arc(p.x, p.y - 8 * s, 26 * s, 0, 6.2832);
      context.fill();
      context.fillStyle = PALETTE.glowcapStem;
      context.fillRect(p.x - 2.5 * s, p.y - 10 * s, 5 * s, 14 * s);
      context.fillStyle = PALETTE.glowcap;
      context.beginPath();
      context.arc(p.x, p.y - 10 * s, 11 * s, Math.PI, 0);
      context.closePath();
      context.fill();
      context.fillStyle = 'rgba(255,255,255,0.8)';
      context.beginPath();
      context.arc(p.x - 3 * s, p.y - 14 * s, 2.4 * s, 0, 6.2832);
      context.fill();
    } else if (node.kind === 'grass') {
      context.strokeStyle = '#7dc383';
      context.lineWidth = 2.4 * s;
      for (let i = -1; i <= 1; i += 1) {
        context.beginPath();
        context.moveTo(p.x + i * 6 * s, p.y + 6 * s);
        context.quadraticCurveTo(p.x + i * 8 * s + sway, p.y - 8 * s, p.x + i * 4 * s + sway, p.y - 18 * s);
        context.stroke();
      }
    }
  }

  function drawBuilding(building, time) {
    const p = toScreen(building.x, building.y);
    const s = view.scale;
    if (building.kind === 'campfire') {
      context.fillStyle = PALETTE.rock;
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * 6.2832;
        context.beginPath();
        context.arc(p.x + Math.cos(a) * 16 * s, p.y + Math.sin(a) * 10 * s, 4.5 * s, 0, 6.2832);
        context.fill();
      }
      const flicker = 1 + 0.18 * Math.sin(time * 9 + building.x);
      context.fillStyle = PALETTE.fire;
      context.beginPath();
      context.moveTo(p.x - 10 * s, p.y);
      context.quadraticCurveTo(p.x - 4 * s, p.y - 26 * s * flicker, p.x, p.y - 8 * s);
      context.quadraticCurveTo(p.x + 4 * s, p.y - 26 * s * flicker, p.x + 10 * s, p.y);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.fireCore;
      context.beginPath();
      context.moveTo(p.x - 5 * s, p.y);
      context.quadraticCurveTo(p.x, p.y - 14 * s * flicker, p.x + 5 * s, p.y);
      context.closePath();
      context.fill();
    } else if (building.kind === 'fence') {
      context.fillStyle = '#6b4423';
      context.fillRect(p.x - 22 * s, p.y - 6 * s, 44 * s, 5 * s);
      context.fillRect(p.x - 22 * s, p.y + 3 * s, 44 * s, 5 * s);
      for (const ox of [-16, 0, 16]) {
        context.beginPath();
        context.moveTo(p.x + (ox - 3) * s, p.y + 8 * s);
        context.lineTo(p.x + (ox - 3) * s, p.y - 10 * s);
        context.lineTo(p.x + ox * s, p.y - 16 * s);
        context.lineTo(p.x + (ox + 3) * s, p.y - 10 * s);
        context.lineTo(p.x + (ox + 3) * s, p.y + 8 * s);
        context.closePath();
        context.fill();
      }
      if (building.hp < 40) {
        context.fillStyle = '#fff';
        context.fillRect(p.x - 22 * s, p.y - 22 * s, 44 * s * (building.hp / 40), 3 * s);
      }
    } else if (building.kind === 'shelter') {
      context.fillStyle = '#7a5a2e';
      context.beginPath();
      context.moveTo(p.x - 34 * s, p.y + 10 * s);
      context.lineTo(p.x, p.y - 30 * s);
      context.lineTo(p.x + 34 * s, p.y + 10 * s);
      context.closePath();
      context.fill();
      context.fillStyle = '#a8843f';
      context.beginPath();
      context.moveTo(p.x - 26 * s, p.y + 10 * s);
      context.lineTo(p.x, p.y - 20 * s);
      context.lineTo(p.x + 26 * s, p.y + 10 * s);
      context.closePath();
      context.fill();
      context.fillStyle = '#3f7d46';
      context.fillRect(p.x - 20 * s, p.y + 2 * s, 40 * s, 8 * s);
    }
  }

  function drawWolf(wolf, time) {
    const p = toScreen(wolf.x, wolf.y);
    const s = view.scale;
    const run = Math.sin(time * 10 + wolf.x) * 3 * s;
    context.fillStyle = wolf.flash > 0 ? '#ffffff' : PALETTE.wolf;
    context.beginPath();
    context.ellipse(p.x, p.y, 18 * s, 10 * s, 0, 0, 6.2832);
    context.fill();
    context.beginPath();
    context.arc(p.x + 16 * s, p.y - 6 * s, 9 * s, 0, 6.2832);
    context.fill();
    context.beginPath();
    context.moveTo(p.x + 10 * s, p.y - 13 * s);
    context.lineTo(p.x + 13 * s, p.y - 20 * s);
    context.lineTo(p.x + 16 * s, p.y - 12 * s);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(p.x - 16 * s, p.y);
    context.quadraticCurveTo(p.x - 28 * s, p.y - 4 * s + run, p.x - 26 * s, p.y + 6 * s);
    context.lineWidth = 4 * s;
    context.strokeStyle = wolf.flash > 0 ? '#ffffff' : PALETTE.wolfDark;
    context.stroke();
    context.fillStyle = PALETTE.wolfEye;
    context.beginPath();
    context.arc(p.x + 19 * s, p.y - 8 * s, 2.2 * s, 0, 6.2832);
    context.fill();
    context.fillStyle = wolf.flash > 0 ? '#ffffff' : PALETTE.wolfDark;
    for (const lx of [-10, -2, 6, 12]) {
      context.fillRect(p.x + lx * s, p.y + 6 * s, 3 * s, 8 * s + (lx % 2 === 0 ? run : -run));
    }
  }

  function drawWisp(wisp, time) {
    const p = toScreen(wisp.x, wisp.y);
    const s = view.scale;
    const pulse = 0.6 + 0.4 * Math.sin(time * 3 + wisp.bob);
    context.fillStyle = `rgba(125,249,255,${0.25 * pulse})`;
    context.beginPath();
    context.arc(p.x, p.y, 26 * s, 0, 6.2832);
    context.fill();
    context.fillStyle = PALETTE.wisp;
    context.beginPath();
    context.arc(p.x, p.y, 9 * s, 0, 6.2832);
    context.fill();
    context.fillStyle = '#062a30';
    context.beginPath();
    context.arc(p.x - 3 * s, p.y - 1 * s, 1.8 * s, 0, 6.2832);
    context.arc(p.x + 3 * s, p.y - 1 * s, 1.8 * s, 0, 6.2832);
    context.fill();
  }

  function drawPlayer(player, time) {
    const p = toScreen(player.x, player.y);
    const s = view.scale;
    const bob = player.moving ? Math.sin(time * 12) * 2 * s : 0;
    // Attack swing arc.
    if (player.attackTimer > 0) {
      const aim = Math.atan2(player.faceY, player.faceX);
      context.strokeStyle = 'rgba(255,215,106,0.9)';
      context.lineWidth = 5 * s;
      context.beginPath();
      context.arc(p.x, p.y, 52 * s, aim - 0.95, aim + 0.95);
      context.stroke();
    }
    // Gather progress ring.
    if (player.gathering !== null && player.gatherTimer > 0) {
      context.strokeStyle = '#ffd76a';
      context.lineWidth = 4 * s;
      context.beginPath();
      context.arc(p.x, p.y - 26 * s, 12 * s, -1.5708, -1.5708 + 6.2832 * (1 - player.gatherTimer / 0.55));
      context.stroke();
    }
    // Cloak and hood.
    context.fillStyle = PALETTE.playerCloak;
    context.beginPath();
    context.moveTo(p.x - 13 * s, p.y + 14 * s);
    context.quadraticCurveTo(p.x - 15 * s, p.y - 8 * s + bob, p.x, p.y - 12 * s + bob);
    context.quadraticCurveTo(p.x + 15 * s, p.y - 8 * s + bob, p.x + 13 * s, p.y + 14 * s);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.arc(p.x, p.y - 14 * s + bob, 10 * s, 0, 6.2832);
    context.fill();
    context.fillStyle = '#2c1e0e';
    context.beginPath();
    context.arc(p.x + player.faceX * 3 * s, p.y - 14 * s + bob + player.faceY * 2 * s, 6 * s, 0, 6.2832);
    context.fill();
    // Spear or torch in hand.
    if (player.hasSpear) {
      context.strokeStyle = '#c89a5e';
      context.lineWidth = 3 * s;
      context.beginPath();
      context.moveTo(p.x + player.faceX * 8 * s, p.y + 6 * s);
      context.lineTo(p.x + player.faceX * 30 * s, p.y - 18 * s);
      context.stroke();
      context.fillStyle = '#dfe6ee';
      context.beginPath();
      context.moveTo(p.x + player.faceX * 30 * s, p.y - 18 * s);
      context.lineTo(p.x + player.faceX * 38 * s, p.y - 24 * s);
      context.lineTo(p.x + player.faceX * 26 * s, p.y - 12 * s);
      context.closePath();
      context.fill();
    }
    if (player.hasTorch) {
      const flicker = 1 + 0.2 * Math.sin(time * 11);
      context.fillStyle = PALETTE.fire;
      context.beginPath();
      context.arc(p.x - player.faceX * 14 * s, p.y - 10 * s, 6 * s * flicker, 0, 6.2832);
      context.fill();
    }
    // Invulnerability blink.
    if (player.invulnerable > 0 && Math.floor(time * 12) % 2 === 0) {
      context.fillStyle = 'rgba(255,255,255,0.35)';
      context.beginPath();
      context.arc(p.x, p.y, 20 * s, 0, 6.2832);
      context.fill();
    }
  }

  function drawFloaters(state) {
    for (const floater of state.floaters) {
      if (!floater.active) continue;
      const p = toScreen(floater.x, floater.y - (1.4 - floater.life) * 30);
      context.globalAlpha = Math.min(1, floater.life);
      text(floater.text, p.x, p.y, 16, floater.color, 'center');
      context.globalAlpha = 1;
    }
  }

  function drawLighting(state, clock) {
    const darkness = Math.max(0, (0.9 - clock.daylight) * 0.82);
    if (darkness <= 0.02 && !state.raining) return;
    lightContext.clearRect(0, 0, lightCanvas.width, lightCanvas.height);
    lightContext.fillStyle = `rgba(5,8,20,${darkness})`;
    lightContext.fillRect(0, 0, lightCanvas.width, lightCanvas.height);
    lightContext.globalCompositeOperation = 'destination-out';
    const lights = [];
    for (const building of state.buildings) {
      if (building.kind === 'campfire') lights.push({ x: building.x, y: building.y, r: FIRE.lightRadius });
    }
    if (state.player.hasTorch) lights.push({ x: state.player.x, y: state.player.y, r: FIRE.torchRadius });
    lights.push({ x: state.player.x, y: state.player.y, r: FIRE.playerRadius });
    for (const light of lights) {
      const p = toScreen(light.x, light.y);
      const r = light.r * view.scale;
      const grad = lightContext.createRadialGradient(p.x, p.y, r * 0.1, p.x, p.y, r);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lightContext.fillStyle = grad;
      lightContext.beginPath();
      lightContext.arc(p.x, p.y, r, 0, 6.2832);
      lightContext.fill();
    }
    lightContext.globalCompositeOperation = 'source-over';
    context.drawImage(lightCanvas, 0, 0, lightCanvas.width, lightCanvas.height,
      view.x, view.y, FIELD.width * view.scale, FIELD.height * view.scale);
    // Rain streaks over everything.
    if (state.raining) {
      context.strokeStyle = 'rgba(174,194,224,0.35)';
      context.lineWidth = 1.5;
      for (let i = 0; i < 70; i += 1) {
        const rx = view.x + hash(i, Math.floor(state.elapsed * 3)) * FIELD.width * view.scale;
        const ry = view.y + ((hash(i, 7) + state.elapsed * 1.7) % 1) * FIELD.height * view.scale;
        context.beginPath();
        context.moveTo(rx, ry);
        context.lineTo(rx - 6, ry + 16);
        context.stroke();
      }
    }
  }

  function drawHud(state, ui) {
    const player = state.player;
    const clock = clockAt(state.elapsed);
    buttons.length = 0;
    const left = view.x + 16;
    const top = view.y + 14;
    // Health, hunger, warmth.
    bar(left, top + 18, 220, 14, player.health / 100, PALETTE.health, '♥ Health', `${Math.ceil(player.health)}`);
    bar(left, top + 52, 220, 14, player.hunger / 100, PALETTE.hunger, '◐ Hunger', `${Math.ceil(player.hunger)}`);
    bar(left, top + 86, 220, 14, player.warmth / 100, PALETTE.warmth, '♦ Warmth', `${Math.ceil(player.warmth)}`);
    // Day dial, top centre.
    const cx = view.x + FIELD.width * view.scale / 2;
    const dialR = 30;
    context.fillStyle = 'rgba(0,0,0,0.55)';
    context.beginPath();
    context.arc(cx, top + 30, dialR + 8, 0, 6.2832);
    context.fill();
    const phaseInto = (clock.day - 1 + (state.elapsed % 150) / 150);
    const angle = -Math.PI / 2 + ((state.elapsed % 150) / 150) * Math.PI * 2;
    context.strokeStyle = clock.phase === 'night' ? '#7df9ff' : '#ffd76a';
    context.lineWidth = 3;
    context.beginPath();
    context.arc(cx, top + 30, dialR, -Math.PI / 2, angle);
    context.stroke();
    text(clock.phase === 'night' ? '☾' : '☀', cx, top + 38, 22, clock.phase === 'night' ? '#7df9ff' : '#ffd76a', 'center');
    text(`Day ${clock.day} · ${clock.phase}`, cx, top + 78, 15, PALETTE.text, 'center');
    // Objective, top right.
    const right = view.x + FIELD.width * view.scale - 16;
    text(`Survive ${NIGHTS_TO_WIN} nights`, right, top + 18, 16, PALETTE.text, 'right');
    const wolvesLeft = state.wolves.filter((w) => !w.dead && w.x > -100).length;
    text(wolvesLeft > 0 ? `🐺 ${wolvesLeft} ${wolvesLeft === 1 ? 'wolf' : 'wolves'} out there` : 'The marsh is quiet… for now', right, top + 40, 14, wolvesLeft > 0 ? '#ff8a7a' : PALETTE.muted, 'right');
    if (state.raining) text('🌧 Rain — fires burn lower', right, top + 62, 14, '#aebfd8', 'right');
    // Inventory bar, bottom centre.
    const invY = view.y + FIELD.height * view.scale - 66;
    const slotW = SLOT + 6;
    const invW = 8 * slotW;
    const invX = view.x + (FIELD.width * view.scale - invW) / 2;
    const invItems = ['wood', 'stone', 'fiber', 'berries', 'glowcap', 'meat', 'meal', 'bandage'];
    for (let i = 0; i < invItems.length; i += 1) {
      const item = invItems[i];
      const sx = invX + i * slotW;
      context.fillStyle = 'rgba(0,0,0,0.55)';
      context.fillRect(sx, invY, SLOT, SLOT);
      context.strokeStyle = 'rgba(255,255,255,0.2)';
      context.strokeRect(sx + 0.5, invY + 0.5, SLOT, SLOT);
      drawItemIcon(item, sx + SLOT / 2, invY + SLOT / 2 - 6, 26);
      text(String(player.inventory[item]), sx + SLOT - 6, invY + SLOT - 6, 14, PALETTE.text, 'right');
    }
    text('Q eat berries · F eat meal · B bandage · E gather · click attack', invX + invW / 2, invY - 10, 13, PALETTE.muted, 'center');
    // Craft panel, right side.
    const panelX = view.x + FIELD.width * view.scale - CRAFT_W - 12;
    const panelY = top + 92;
    context.fillStyle = 'rgba(20,26,38,0.88)';
    context.fillRect(panelX, panelY, CRAFT_W, 34 + RECIPES.length * 44);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(panelX + 0.5, panelY + 0.5, CRAFT_W, 34 + RECIPES.length * 44);
    text('Craft  (1–8)', panelX + 12, panelY + 22, 15, PALETTE.text, 'left');
    for (let i = 0; i < RECIPES.length; i += 1) {
      const recipe = RECIPES[i];
      const by = panelY + 34 + i * 44;
      const blocked = craftBlockReason(player, recipe, ui.nearFire);
      const selected = ui.pendingBuild === recipe.build;
      context.fillStyle = selected ? 'rgba(255,215,106,0.25)' : blocked ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.06)';
      context.fillRect(panelX + 6, by, CRAFT_W - 12, 38);
      context.fillStyle = blocked ? PALETTE.muted : PALETTE.text;
      text(`${recipe.key} ${recipe.name}`, panelX + 12, by + 16, 14, blocked ? PALETTE.muted : PALETTE.text, 'left');
      const costText = Object.entries(recipe.cost).map(([item, n]) => `${n} ${ITEM_NAMES[item]}`).join(' + ');
      text(costText, panelX + 12, by + 32, 12, PALETTE.muted, 'left');
      buttons.push({ x: panelX + 6, y: by, w: CRAFT_W - 12, h: 38, recipeId: recipe.id });
    }
    if (ui.pendingBuild) {
      text(`Placing ${ui.pendingBuild} — click the marsh, Esc cancels`, cx, invY - 12, 15, '#ffd76a', 'center');
    }
    // Toasts, bottom left.
    let toastY = view.y + FIELD.height * view.scale - 110;
    for (const toast of state.toasts.slice(-3)) {
      text(toast, view.x + 16, toastY, 14, '#ffd76a', 'left');
      toastY += 20;
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const cx = view.x + FIELD.width * view.scale / 2;
    const cy = view.y + FIELD.height * view.scale / 2;
    context.fillStyle = 'rgba(5,8,16,0.72)';
    context.fillRect(view.x, view.y, FIELD.width * view.scale, FIELD.height * view.scale);
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = cx - PANEL.width / 2;
    const y = cy - height / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    text(title, cx, y + 58, 40, accent ?? PALETTE.text, 'center');
    lines.forEach((line, i) => {
      text(line, cx, y + 104 + i * PANEL.line, 17, i === 0 ? PALETTE.text : PALETTE.muted, 'center');
    });
    text(prompt, cx, y + height - 26, 16, '#ffd76a', 'center');
  }

  function draw(screen, state, ui) {
    const clock = clockAt(state.elapsed);
    // Camera follows the player, clamped to the island.
    camera.x = Math.min(WORLD.width - FIELD.width / 2, Math.max(FIELD.width / 2, state.player.x));
    camera.y = Math.min(WORLD.height - FIELD.height / 2, Math.max(FIELD.height / 2, state.player.y));
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    drawGround(state, clock);
    // Draw order: ponds are in the ground; nodes, buildings, then creatures by y.
    const drawables = [];
    for (const node of state.nodes) drawables.push({ y: node.y, draw: () => drawNode(node, state.elapsed) });
    for (const building of state.buildings) drawables.push({ y: building.y, draw: () => drawBuilding(building, state.elapsed) });
    for (const wolf of state.wolves) {
      if (!wolf.dead && wolf.x > -100) drawables.push({ y: wolf.y, draw: () => drawWolf(wolf, state.elapsed) });
    }
    for (const wisp of state.wisps) {
      if (!wisp.dead && wisp.x > -100) drawables.push({ y: wisp.y, draw: () => drawWisp(wisp, state.elapsed) });
    }
    drawables.push({ y: state.player.y, draw: () => drawPlayer(state.player, state.elapsed) });
    drawables.sort((a, b) => a.y - b.y);
    for (const item of drawables) item.draw();
    drawFloaters(state);
    drawLighting(state, clock);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state, ui);
    if (screen === SCREEN_TITLE) {
      drawPanel('GLOWCAP HOLLOW', [
        'A hooded forager, a whispering marsh, five nights to live through.',
        'Gather wood, stone, berries and glowcaps by day.',
        'Build a campfire, raise fences, cook your food — and mind the wolves.',
        'WASD move · E gather · click attack · 1–8 craft · Z sleep in a shelter',
        `Best run so far: ${ui.best} ${ui.best === 1 ? 'night' : 'nights'} survived.`,
      ], 'Press Space or click to begin', '#59f2e2');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The marsh waits. The wolves do not — but they will, briefly.',
        'Space resumes · M mutes the marsh sounds.'], 'Press Space to keep going');
    } else if (screen === SCREEN_OVER) {
      drawPanel('THE MARSH KEEPS YOU', [
        `You survived ${ui.nights} ${ui.nights === 1 ? 'night' : 'nights'} and gathered ${ui.gathered} times.`,
        `${ui.kills} ${ui.kills === 1 ? 'wolf' : 'wolves'} fell to your spear. The glowcaps keep glowing.`,
      ], 'Press Space to try again', '#e5534b');
    } else if (screen === SCREEN_WIN) {
      drawPanel('DAWN OF DAY SIX', [
        'Five nights, and you are still standing. The marsh lets you go.',
        `You gathered ${ui.gathered} times, built ${ui.built} things, and felled ${ui.kills} wolves.`,
      ], 'Press Space to play again', '#ffd76a');
    }
  }

  return { draw, resize, toWorld, toScreen, buttons, view };
}
