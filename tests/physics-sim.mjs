// Headless physics checks: node tests/physics-sim.mjs
import RAPIER from '@dimforge/rapier3d-compat';
import { Physics, STEP } from '../src/physics.js';
import { BUMPERS, FLIPPERS } from '../src/layout.js';

await RAPIER.init();
const run = (ph, secs, every, log) => { for (let i = 0; i < secs / STEP; i++) { ph.fixedStep(); if (log && i % (every / STEP | 0) === 0) log(ph, i * STEP); } };
const fmt = (v) => `x=${v.x.toFixed(3)} y=${v.y.toFixed(3)} z=${v.z.toFixed(3)}`;
let failures = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${info}`); if (!ok) failures++; };

// 1. Ball rests on the plunger
{
  const ph = new Physics(RAPIER);
  run(ph, 1);
  const p = ph.ballTable();
  check('ball rests in shooter lane', Math.abs(p.x - 0.236) < 0.005 && p.z > 0.44 && p.z < 0.48, fmt(p));
}

// 2. Plunger launch at several strengths: track how far up the ball gets
for (const hold of [0.15, 0.25, 0.45]) {
  const ph = new Physics(RAPIER);
  const hits = [];
  ph.onHit = (h) => hits.push(h.type + h.index);
  let drained = false; ph.onDrain = () => { drained = true; };
  run(ph, 0.5);
  ph.input.plunger = true; run(ph, hold); ph.input.plunger = false;
  let minZ = 1, maxSpeed = 0, leftLane = false;
  run(ph, 4, STEP, (p) => { const b = p.ballTable(); minZ = Math.min(minZ, b.z); maxSpeed = Math.max(maxSpeed, p.ballSpeed()); if (b.x < 0.2) leftLane = true; });
  check(`plunger hold ${hold}s`, true, `top z=${minZ.toFixed(3)} launch=${maxSpeed.toFixed(2)} m/s leftLane=${leftLane} drained=${drained} hits=${hits.slice(0, 8).join(',')} final ${fmt(ph.ballTable())}`);
}

// 3. Flipper shot: drop the ball on the left flipper, then flip
{
  const ph = new Physics(RAPIER);
  const f = FLIPPERS[0];
  const p = ph.toWorld(f.x + 0.045, 0.02, f.z + 0.015);
  ph.ball.setTranslation(p, true);
  run(ph, 0.4);
  const rest = ph.ballTable();
  ph.input.left = true;
  let maxSpeed = 0, minZ = 1;
  run(ph, 0.6, STEP, (q) => { maxSpeed = Math.max(maxSpeed, q.ballSpeed()); minZ = Math.min(minZ, q.ballTable().z); });
  check('left flipper launches ball', maxSpeed > 2 && minZ < 0, `rest ${fmt(rest)} speed=${maxSpeed.toFixed(2)} m/s reached z=${minZ.toFixed(3)}`);
}

// 4. Ball dropped in the middle with flippers down drains
{
  const ph = new Physics(RAPIER);
  let drained = false; ph.onDrain = () => { drained = true; };
  ph.ball.setTranslation(ph.toWorld(-0.023, 0.02, 0.3), true);
  run(ph, 2);
  check('centre drain works', drained, fmt(ph.ballTable()));
}

// 5. Pop bumper kicks the ball
{
  const ph = new Physics(RAPIER);
  const b = BUMPERS[2];
  let hit = false; ph.onHit = (h) => { if (h.type === 'bumper') hit = true; };
  ph.ball.setTranslation(ph.toWorld(b.x + 0.005, 0.02, b.z - 0.06), true);
  let maxSpeed = 0;
  run(ph, 0.6, STEP, (q) => { maxSpeed = Math.max(maxSpeed, q.ballSpeed()); });
  check('pop bumper kicks', hit && maxSpeed > 1.2, `speed=${maxSpeed.toFixed(2)}`);
}

// 6. Ball never escapes in a long random game (flippers flapping)
{
  const ph = new Physics(RAPIER);
  let drains = 0, escapes = 0;
  ph.onDrain = () => { drains++; ph.resetBall(); };
  for (let t = 0; t < 60 / STEP; t++) {
    if (t % 240 === 0) { ph.input.plunger = true; }
    if (t % 240 === 100) { ph.input.plunger = false; }
    ph.input.left = (t % 90) < 20; ph.input.right = ((t + 45) % 90) < 20;
    ph.fixedStep();
    const b = ph.ballTable();
    if (b.y > 0.12 || b.y < 0 || Math.abs(b.x) > 0.26 || Math.abs(b.z) > 0.54) { escapes++; ph.resetBall(); }
  }
  check('ball stays inside the cabinet over 60 s', escapes === 0, `drains=${drains} escapes=${escapes}`);
}

// 7a. Stadium ramp: a firm shot up the left side goes over the top, a soft one rolls back
for (const [speed, expectRamp] of [[2.2, true], [0.5, false]]) {
  const ph = new Physics(RAPIER);
  let ramp = false; ph.onHit = (h) => { if (h.type === 'ramp') ramp = true; };
  const sinT = Math.sin(6.5 * Math.PI / 180);
  ph.ball.setTranslation(ph.toWorld(-0.174, 0.0145, 0.2), true);
  ph.ball.setLinvel(ph.toWorld(0, 0, -speed), true);
  run(ph, 2);
  check(`ramp shot at ${speed} m/s ${expectRamp ? 'makes it' : 'rolls back'}`, ramp === expectRamp, `ramp=${ramp} final ${fmt(ph.ballTable())}`);
}

// 7b. Saucer holds the ball, then ejects it up the field
{
  const ph = new Physics(RAPIER);
  const ev = []; ph.onHit = (h) => ev.push(h.type);
  ph.ball.setTranslation(ph.toWorld(0.085, 0.0145, -0.04), true);
  ph.ball.setLinvel(ph.toWorld(0, 0, -0.6), true);
  run(ph, 0.6); const heldAt = ph.ballTable();
  const wasHeld = ph.saucer.held;
  run(ph, 2.5);
  check('saucer captures then ejects', wasHeld && ev.includes('saucer') && ev.includes('saucerEject') && !ph.saucer.held, `events=${ev.join(',')} heldAt ${fmt(heldAt)}`);
}

// 7c. Rollover lanes register
{
  const ph = new Physics(RAPIER);
  const hits = []; ph.onHit = (h) => { if (h.type === 'rollover') hits.push(h.index); };
  ph.ball.setTranslation(ph.toWorld(0.035, 0.0145, -0.42), true);
  ph.ball.setLinvel(ph.toWorld(0, 0, -1.2), true);
  run(ph, 0.8);
  check('rollover lane registers', hits.includes(2), `hits=${hits}`);
}

// 7. No endless sling/bumper ping-pong and no spots where the ball gets wedged
{
  let worst = 0, stuck = 0;
  for (let g = 0; g < 20; g++) {
    const ph = new Physics(RAPIER);
    let run = { type: '', n: 0 }, lastMove = 0;
    ph.onHit = (h) => { run = h.type === run.type ? { type: h.type, n: run.n + 1 } : { type: h.type, n: 1 }; if (h.type !== 'target') worst = Math.max(worst, run.n); };
    ph.onDrain = () => ph.resetBall();
    const o1 = g * 13, o2 = g * 29;
    for (let i = 0; i < 30 / STEP; i++) {
      const t = i * STEP;
      ph.input.plunger = (i % 2400) > 50 && (i % 2400) < 110 + (g % 5) * 15;
      ph.input.left = ((i + o1) % 110) < 25; ph.input.right = ((i + o2) % 130) < 25;
      ph.fixedStep();
      if (ph.ballSpeed() > 0.05 || ph.ballTable().x > 0.215) lastMove = t;
      if (t - lastMove > 3) { stuck++; ph.resetBall(); lastMove = t; }
    }
  }
  check('no bounce loops or stuck balls in 20 random games', worst < 8 && stuck === 0, `longest sling/bumper streak=${worst} stuck=${stuck}`);
}

process.exitCode = failures ? 1 : 0;
