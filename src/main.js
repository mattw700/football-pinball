import RAPIER from '@dimforge/rapier3d-compat';
import { Physics } from './physics.js';
import { Renderer } from './render.js';
import { TARGETS, ROLLOVERS, BUMPERS } from './layout.js';

await RAPIER.init();

const physics = new Physics(RAPIER);
const view = new Renderer(physics);
const L = view.lamps;
const msgEl = document.getElementById('msg');

// ---------- Simple football scoring (the full rules and modes come in step 4) ----------
// Every switch gains yards. Ten yards in four plays is a first down; 100 yards is a touchdown.
const BALLS_PER_GAME = 3;
const POINTS = { bumper: 100, sling: 10, target: 500, helmet: 250, ramp: 5000, saucer: 2500, rollover: 1000, flasher: 50 };
const YARDS = { bumper: 1, sling: 1, target: 3, helmet: 2, ramp: 10, saucer: 5, rollover: 2, flasher: 0 };
const ORD = ['', '1ST', '2ND', '3RD', '4TH'];

let high = 0;
try { high = Number(localStorage.getItem('pinball-high')) || 0; } catch {}

const game = {
  score: 0, ball: 1, over: true, started: false,
  down: 1, toGo: 10, field: 25, hitsThisDown: 0,
  targets: TARGETS.map(() => false), rollovers: ROLLOVERS.map(() => false),
  msg: '', msgTimer: 0,
};

function show(text, secs = 2, board = text) { game.msg = board; game.msgTimer = secs; msgEl.textContent = text; }

function updateBoard() {
  const goal = 100 - game.field;
  view.setBoard({
    ball: game.over ? '-' : game.ball,
    score: game.score,
    high,
    line: `${ORD[game.down]} & ${game.toGo}  ${goal <= 10 ? 'GOAL' : goal + ' TO GO'}`,
    msg: game.over ? (game.started ? 'GAME OVER' : 'PRESS SPACE') : game.msg.toUpperCase(),
  });
}

function setLampsForState() {
  // the four ladder chevrons show how far through the current ten yards we are
  const gained = 10 - game.toGo;
  for (let i = 0; i < 4; i++) L.set(`ladder${i}`, gained >= (i + 1) * 2.5 ? 1 : (gained >= i * 2.5 ? 2 : 0));
  for (let i = 0; i < 4; i++) L.set(`down${i}`, i + 1 === game.down ? 1 : 0);
  game.rollovers.forEach((on, i) => L.set(`roll${i}`, on ? 1 : 2));
  TARGETS.forEach((_, i) => L.set(`target${i}`, game.targets[i] ? 1 : 0));
  TARGETS.forEach((_, i) => L.set(`fg${i}`, game.targets[i] ? 1 : 2));
  for (let i = 0; i < 3; i++) L.set(`ramp${i}`, 2);
  L.set('kickoff', 2); L.set('touchdown', game.field >= 90 ? 3 : 2); L.set('saucer', 2);
  L.set('outL', 1); L.set('outR', 1); L.set('inL', 2); L.set('inR', 2);
  BUMPERS.forEach((_, i) => L.set(`bumper${i}`, 0));
}

function gain(type) {
  const y = YARDS[type] ?? 0;
  if (!y) return;
  game.field = Math.min(100, game.field + y);
  game.toGo -= y;
  game.hitsThisDown++;
  if (game.field >= 100) {
    game.score += 25000; show('TOUCHDOWN! +25,000', 3, 'TOUCHDOWN!');
    view.celebrate('touchdown');
    game.field = 25; game.down = 1; game.toGo = 10; game.hitsThisDown = 0;
  } else if (game.toGo <= 0) {
    game.score += 2500; show('FIRST DOWN! +2,500', 2, '1ST DOWN!');
    view.celebrate('firstdown');
    game.down = 1; game.toGo = 10; game.hitsThisDown = 0;
  } else if (game.hitsThisDown >= 8) {
    game.down++; game.hitsThisDown = 0;
    if (game.down > 4) { show('TURNOVER ON DOWNS', 2, 'TURNOVER'); game.down = 1; game.toGo = 10; game.field = Math.max(5, game.field - 10); }
    else show(`${ORD[game.down]} DOWN`, 1.2, `${ORD[game.down]} DOWN`);
  }
}

function newGame() {
  Object.assign(game, { score: 0, ball: 1, over: false, started: true, down: 1, toGo: 10, field: 25, hitsThisDown: 0 });
  game.targets.fill(false); game.rollovers.fill(false);
  L.attract = false; L.effects.length = 0;
  setLampsForState();
  physics.resetBall();
  show('KICKOFF! Hold Space to launch', 3, 'KICKOFF!');
  updateBoard();
}

physics.onHit = (hd) => {
  view.flash(hd);
  if (game.over) return;
  game.score += POINTS[hd.type] ?? 0;
  gain(hd.type);

  if (hd.type === 'target') {
    game.targets[hd.index] = true;
    if (game.targets.every(Boolean)) {
      game.score += 5000; show('FIELD GOAL! +5,000', 2, 'FIELD GOAL!');
      view.celebrate('fieldgoal');
      game.targets.fill(false);
    }
  } else if (hd.type === 'rollover') {
    game.rollovers[hd.index] = true;
    if (game.rollovers.every(Boolean)) {
      game.score += 7500; show('BONUS! +7,500', 2, 'BONUS 7,500');
      view.celebrate('rollovers');
      game.rollovers.fill(false);
    }
  } else if (hd.type === 'ramp') show('STADIUM RAMP! +5,000', 2, 'RAMP 5,000');
  else if (hd.type === 'saucer') show('4TH DOWN! +2,500', 2, '4TH DOWN');
  setLampsForState();
  updateBoard();
};

physics.onDrain = () => {
  if (game.over) return;
  view.celebrate('drain');
  setTimeout(() => {
    if (game.ball >= BALLS_PER_GAME) {
      game.over = true;
      if (game.score > high) { high = game.score; try { localStorage.setItem('pinball-high', String(high)); } catch {} }
      L.attract = true;
      show('Game over. Press N or tap for a new game', 9999, '');
    } else {
      game.ball++;
      show(`BALL ${game.ball}`, 2, `BALL ${game.ball}`);
    }
    physics.resetBall();
    updateBoard();
  }, 900);
};

// ---------- Input ----------
const keyMap = {
  ShiftLeft: 'left', KeyZ: 'left', ArrowLeft: 'left',
  ShiftRight: 'right', Slash: 'right', ArrowRight: 'right',
  Space: 'plunger', ArrowDown: 'plunger', Enter: 'plunger',
};
addEventListener('keydown', (e) => {
  if (e.code === 'KeyN' || (game.over && e.code === 'Space')) { e.preventDefault(); newGame(); return; }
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

// ---------- Main loop ----------
setLampsForState();
L.attract = true;       // attract mode until the first game starts
physics.resetBall();
show('PRESS SPACE OR TAP TO START', 9999, '');
updateBoard();

let last = performance.now();
let slowFrames = 0, pixelRatio = Math.min(devicePixelRatio, 2);
view.renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  // adaptive quality: if frames stay slow for a couple of seconds, lower the resolution
  slowFrames = dt > 1 / 32 ? slowFrames + 1 : Math.max(0, slowFrames - 2);
  if (slowFrames > 90 && pixelRatio > 1) { pixelRatio = 1; view.setQuality(1); slowFrames = 0; }
  physics.update(dt);
  if (game.msgTimer > 0 && game.msgTimer < 9000 && (game.msgTimer -= dt) <= 0) { game.msg = ''; msgEl.textContent = ''; updateBoard(); }
  view.render(dt);
});

window.pinball = { physics, view, game };
