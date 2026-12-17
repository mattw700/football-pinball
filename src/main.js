import RAPIER from '@dimforge/rapier3d-compat';
import { Physics } from './physics.js';
import { Renderer } from './render.js';
import { TARGETS } from './layout.js';

await RAPIER.init();

const physics = new Physics(RAPIER);
const view = new Renderer(physics);

// ---------- Minimal scoring so the prototype is playable (full rules come in step 4) ----------
const BALLS_PER_GAME = 3;
const POINTS = { bumper: 100, sling: 10, target: 500 };
const hud = {
  score: document.getElementById('score'),
  ball: document.getElementById('ball'),
  high: document.getElementById('high'),
  msg: document.getElementById('msg'),
};

let high = 0;
try { high = Number(localStorage.getItem('pinball-high')) || 0; } catch {}

const game = { score: 0, ball: 1, over: false, targetsLit: TARGETS.map(() => false), msgTimer: 0 };

function show(text, secs = 2) { hud.msg.textContent = text; game.msgTimer = secs; }
function updateHud() {
  hud.score.textContent = game.score.toLocaleString();
  hud.ball.textContent = game.over ? '-' : String(game.ball);
  hud.high.textContent = high.toLocaleString();
}

function newGame() {
  Object.assign(game, { score: 0, ball: 1, over: false });
  game.targetsLit.fill(false);
  TARGETS.forEach((_, i) => view.setTargetLit(i, false));
  physics.resetBall();
  show('Kickoff! Hold Space to pull the plunger');
  updateHud();
}

physics.onHit = (hd) => {
  if (game.over) return;
  view.flash(hd);
  game.score += POINTS[hd.type] ?? 0;
  if (hd.type === 'target') {
    game.targetsLit[hd.index] = true;
    view.setTargetLit(hd.index, true);
    if (game.targetsLit.every(Boolean)) {
      game.score += 5000;
      show('FIELD GOAL! +5,000');
      game.targetsLit.fill(false);
      TARGETS.forEach((_, i) => view.setTargetLit(i, false));
    }
  }
  updateHud();
};

physics.onDrain = () => {
  if (game.over) return;
  setTimeout(() => {
    if (game.ball >= BALLS_PER_GAME) {
      game.over = true;
      if (game.score > high) { high = game.score; try { localStorage.setItem('pinball-high', String(high)); } catch {} }
      show('Game over. Press N (or tap here) for a new game', 9999);
    } else {
      game.ball++;
      show(`Ball ${game.ball}`);
    }
    physics.resetBall();
    updateHud();
  }, 900);
};

// ---------- Input ----------
const keyMap = {
  ShiftLeft: 'left', KeyZ: 'left', ArrowLeft: 'left',
  ShiftRight: 'right', Slash: 'right', ArrowRight: 'right',
  Space: 'plunger', ArrowDown: 'plunger', Enter: 'plunger',
};
addEventListener('keydown', (e) => {
  if (e.code === 'KeyN') { newGame(); return; }
  const a = keyMap[e.code];
  if (!a) return;
  e.preventDefault();
  physics.input[a] = true;
});
addEventListener('keyup', (e) => {
  const a = keyMap[e.code];
  if (a) physics.input[a] = false;
});
addEventListener('blur', () => { physics.input.left = physics.input.right = physics.input.plunger = false; });

// Touch / mouse: left third = left flipper, right third = right flipper, middle = plunger
const pointers = new Map();
const canvas = view.renderer.domElement;
canvas.style.touchAction = 'none';
canvas.addEventListener('pointerdown', (e) => {
  if (game.over) { newGame(); return; }
  const f = e.clientX / innerWidth;
  const a = f < 0.4 ? 'left' : f > 0.6 ? 'right' : 'plunger';
  pointers.set(e.pointerId, a);
  physics.input[a] = true;
});
const release = (e) => {
  const a = pointers.get(e.pointerId);
  if (!a) return;
  pointers.delete(e.pointerId);
  if (![...pointers.values()].includes(a)) physics.input[a] = false;
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
hud.msg.addEventListener('click', () => { if (game.over) newGame(); });

// ---------- Main loop ----------
newGame();
let last = performance.now();
view.renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  physics.update(dt);
  if (game.msgTimer > 0 && (game.msgTimer -= dt) <= 0) hud.msg.textContent = '';
  view.render(dt);
});

// Handy for debugging in the console
window.pinball = { physics, view, game };
