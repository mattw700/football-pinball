import * as THREE from 'three';
import {
  TABLE, ARC, WALLS, POSTS, FLIPPERS, FLIPPER_SPEED, SLINGS, SLING_KICK, BUMPERS, BUMPER_KICK,
  TARGETS, PLUNGER, BALL_SPAWN, DRAIN, MATERIALS,
} from './layout.js';

export const STEP = 1 / 240; // small fixed step so a fast, small ball can't tunnel
const DEG = Math.PI / 180;
const Y_AXIS = new THREE.Vector3(0, 1, 0);

// Points of the 2D convex hull around a flipper's base and tip circles (table x/z plane)
export function flipperOutline(f, sign) {
  const pts = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    pts.push([Math.cos(a) * f.rBase, Math.sin(a) * f.rBase]);
    pts.push([sign * f.len + Math.cos(a) * f.rTip, Math.sin(a) * f.rTip]);
  }
  return convexHull2D(pts);
}

function convexHull2D(points) {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), q) <= 0) lower.pop(); lower.push(q); }
  for (const q of p.reverse()) { while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), q) <= 0) upper.pop(); upper.push(q); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

// Prism collider points from a 2D outline (x, z) extruded from y0 to y1
function prism(outline, y0, y1) {
  const out = [];
  for (const [x, z] of outline) out.push(x, y0, z, x, y1, z);
  return new Float32Array(out);
}

// Face normal of a slingshot's kicking face, pointing away from the triangle
export function slingNormal(pts) {
  const [a, b, c] = pts;
  const dx = c[0] - a[0], dz = c[1] - a[1];
  let nx = dz, nz = -dx;
  const len = Math.hypot(nx, nz); nx /= len; nz /= len;
  if ((b[0] - a[0]) * nx + (b[1] - a[1]) * nz > 0) { nx = -nx; nz = -nz; }
  return [nx, nz];
}

export class Physics {
  constructor(RAPIER) {
    this.R = RAPIER;
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = STEP;
    this.events = new RAPIER.EventQueue(true);
    this.tableRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), TABLE.TILT_DEG * DEG);
    this.invRot = this.tableRot.clone().invert();
    this.handlers = new Map(); // collider handle -> { type, index }
    this.cooldown = new Map();
    this.time = 0;
    this.acc = 0;
    this.onHit = () => {};
    this.onDrain = () => {};

    this.input = { left: false, right: false, plunger: false };

    this.buildTable();
    this.buildFlippers();
    this.buildPlunger();
    this.buildBall();
  }

  // ---------- helpers ----------
  toWorld(x, y, z) { return new THREE.Vector3(x, y, z).applyQuaternion(this.tableRot); }
  toTable(v) { return new THREE.Vector3(v.x, v.y, v.z).applyQuaternion(this.invRot); }

  addStatic(desc, kind, handler) {
    const m = MATERIALS[kind] ?? MATERIALS.metal;
    desc.setRestitution(m.restitution).setFriction(m.friction);
    if (handler) desc.setActiveEvents(this.R.ActiveEvents.COLLISION_EVENTS);
    const c = this.world.createCollider(desc, this.table);
    if (handler) this.handlers.set(c.handle, handler);
    return c;
  }

  wallDesc(a, b, t, h) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    const q = new THREE.Quaternion().setFromAxisAngle(Y_AXIS, -Math.atan2(dz, dx));
    return this.R.ColliderDesc.cuboid(len / 2 + t / 2, h / 2, t / 2)
      .setTranslation((a[0] + b[0]) / 2, h / 2, (a[1] + b[1]) / 2)
      .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
  }

  // ---------- build ----------
  buildTable() {
    const R = this.R, q = this.tableRot;
    this.table = this.world.createRigidBody(R.RigidBodyDesc.fixed().setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));

    // Playfield and glass
    this.addStatic(R.ColliderDesc.cuboid(TABLE.W / 2 + 0.02, 0.01, TABLE.L / 2 + 0.02).setTranslation(0, -0.01, 0), 'playfield');
    this.addStatic(R.ColliderDesc.cuboid(TABLE.W / 2 + 0.02, 0.003, TABLE.L / 2 + 0.02).setTranslation(0, TABLE.GLASS_Y, 0), 'playfield');

    for (const w of WALLS) this.addStatic(this.wallDesc(w.a, w.b, w.t, w.h), w.kind);

    // Top arc
    const r = ARC.r + 0.004;
    for (let i = 0; i < ARC.segments; i++) {
      const a0 = (i / ARC.segments) * Math.PI, a1 = ((i + 1) / ARC.segments) * Math.PI;
      this.addStatic(this.wallDesc(
        [ARC.cx + r * Math.cos(a0), ARC.cz - r * Math.sin(a0)],
        [ARC.cx + r * Math.cos(a1), ARC.cz - r * Math.sin(a1)], 0.008, TABLE.WALL_H), 'metal');
    }

    for (const p of POSTS) this.addStatic(R.ColliderDesc.cylinder(0.02, p.r).setTranslation(p.x, 0.02, p.z), 'rubber');

    SLINGS.forEach((s, i) => {
      // Solid body, plus a rubber band across the kicking face that triggers the kick
      this.addStatic(R.ColliderDesc.convexHull(prism(s.pts, 0, 0.03)), 'rubber');
      const n = slingNormal(s.pts);
      s.normal = n;
      const [a, , c] = s.pts;
      const off = 0.003;
      this.addStatic(this.wallDesc([a[0] + n[0] * off, a[1] + n[1] * off], [c[0] + n[0] * off, c[1] + n[1] * off], 0.004, 0.03),
        'rubber', { type: 'sling', index: i });
    });

    BUMPERS.forEach((b, i) => {
      this.addStatic(R.ColliderDesc.cylinder(0.02, b.r).setTranslation(b.x, 0.02, b.z), 'rubber', { type: 'bumper', index: i });
    });

    TARGETS.forEach((t, i) => {
      this.addStatic(R.ColliderDesc.cuboid(t.t / 2, t.h / 2, t.w / 2).setTranslation(t.x, t.h / 2, t.z), 'metal', { type: 'target', index: i });
    });

    // Drain sensor
    const d = DRAIN;
    const drain = R.ColliderDesc.cuboid((d.x1 - d.x0) / 2, 0.04, (d.z1 - d.z0) / 2)
      .setTranslation((d.x0 + d.x1) / 2, 0.03, (d.z0 + d.z1) / 2)
      .setSensor(true)
      .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);
    const dc = this.world.createCollider(drain, this.table);
    this.handlers.set(dc.handle, { type: 'drain' });
  }

  buildFlippers() {
    const R = this.R;
    this.flippers = FLIPPERS.map((f) => {
      const sign = f.side === 'left' ? 1 : -1; // left flipper points +x, right points -x
      const body = this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased());
      const desc = R.ColliderDesc.convexHull(prism(flipperOutline(f, sign), 0.001, f.h))
        .setRestitution(0.45).setFriction(0.6);
      this.world.createCollider(desc, body);
      // Angle about the table normal; positive = tip toward the back of the table
      const toAngle = (deg) => sign * deg * DEG;
      const flipper = { f, sign, body, angle: toAngle(f.rest), rest: toAngle(f.rest), up: toAngle(f.up) };
      this.poseFlipper(flipper, true);
      return flipper;
    });
  }

  poseFlipper(fl, teleport = false) {
    const pos = this.toWorld(fl.f.x, 0, fl.f.z);
    const rot = this.tableRot.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Y_AXIS, fl.angle));
    const r = { x: rot.x, y: rot.y, z: rot.z, w: rot.w };
    if (teleport) { fl.body.setTranslation(pos, true); fl.body.setRotation(r, true); }
    fl.body.setNextKinematicTranslation(pos);
    fl.body.setNextKinematicRotation(r);
  }

  buildPlunger() {
    const R = this.R, P = PLUNGER;
    this.plunger = { z: P.restZ, pull: 0, firing: false, speed: 0 };
    const body = this.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased());
    const q = this.tableRot;
    body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    this.world.createCollider(R.ColliderDesc.cuboid(...P.half).setRestitution(0.25).setFriction(0.3), body);
    this.plunger.body = body;
    this.posePlunger(true);
  }

  posePlunger(teleport = false) {
    const pos = this.toWorld(PLUNGER.x, PLUNGER.half[1] + 0.001, this.plunger.z);
    if (teleport) this.plunger.body.setTranslation(pos, true);
    this.plunger.body.setNextKinematicTranslation(pos);
  }

  buildBall() {
    const R = this.R;
    this.ball = this.world.createRigidBody(
      R.RigidBodyDesc.dynamic().setCcdEnabled(true).setLinearDamping(0.04).setAngularDamping(0.04).setCanSleep(false)
    );
    // Steel: ~7850 kg/m^3 gives ~81 g. Restitution 0 with the Max rule lets each surface set the bounce.
    this.ballCollider = this.world.createCollider(
      R.ColliderDesc.ball(TABLE.BALL_R).setDensity(7850).setFriction(0.15)
        .setRestitution(0).setRestitutionCombineRule(R.CoefficientCombineRule.Max),
      this.ball
    );
    this.resetBall();
  }

  resetBall() {
    const p = this.toWorld(BALL_SPAWN.x, TABLE.BALL_R + 0.0005, BALL_SPAWN.z);
    this.ball.setTranslation(p, true);
    this.ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.ball.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.drained = false;
  }

  // ---------- simulation ----------
  update(dt) {
    this.acc += Math.min(dt, 0.1);
    while (this.acc >= STEP) { this.fixedStep(); this.acc -= STEP; }
  }

  fixedStep() {
    const dt = STEP;
    this.time += dt;

    for (const fl of this.flippers) {
      const held = fl.f.side === 'left' ? this.input.left : this.input.right;
      const target = held ? fl.up : fl.rest;
      const speed = (held ? FLIPPER_SPEED.up : FLIPPER_SPEED.down) * dt;
      fl.angle += THREE.MathUtils.clamp(target - fl.angle, -speed, speed);
      this.poseFlipper(fl);
    }

    const pl = this.plunger, P = PLUNGER;
    if (pl.firing) {
      pl.z -= pl.speed * dt;
      if (pl.z <= P.restZ) { pl.z = P.restZ; pl.firing = false; }
    } else if (this.input.plunger) {
      pl.pull = Math.min(P.maxPull, pl.pull + P.pullSpeed * dt);
      pl.z = P.restZ + pl.pull;
    } else if (pl.pull > 0) {
      pl.firing = true;
      pl.speed = (pl.pull / P.maxPull) * P.maxSpeed;
      pl.pull = 0;
    }
    this.posePlunger();

    this.preVel = this.toTable(this.ball.linvel()); // velocity before contacts, for switch checks
    this.world.step(this.events);

    this.events.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const ballHandle = this.ballCollider.handle;
      if (h1 !== ballHandle && h2 !== ballHandle) return;
      const hd = this.handlers.get(h1 === ballHandle ? h2 : h1);
      if (hd) this.handleHit(hd);
    });

    // Safety net: if the ball ever leaves the cabinet, count it as drained
    const p = this.ball.translation();
    if (!this.drained && (p.y < -1 || Math.abs(p.x) > 1 || Math.abs(p.z) > 1.5)) this.handleHit({ type: 'drain' });
  }

  handleHit(hd) {
    if (hd.type === 'drain') {
      if (!this.drained) { this.drained = true; this.onDrain(); }
      return;
    }
    const key = `${hd.type}${hd.index}`;
    if (this.time - (this.cooldown.get(key) ?? -1) < 0.15) return;
    const p = this.toTable(this.ball.translation());
    const v = this.preVel ?? new THREE.Vector3();

    if (hd.type === 'bumper') {
      // The skirt switch needs a real hit, not a ball resting against it
      const b = BUMPERS[hd.index];
      const dx = p.x - b.x, dz = p.z - b.z, len = Math.hypot(dx, dz) || 1;
      if (-(v.x * dx + v.z * dz) / len < 0.08) return;
      this.cooldown.set(key, this.time);
      this.kick(dx, dz, BUMPER_KICK);
    } else if (hd.type === 'sling') {
      // Like a real slingshot switch: only fires when the middle of the rubber is hit hard enough.
      // Glancing hits on the corners just bounce off the rubber.
      const s = SLINGS[hd.index], [a, , c] = s.pts, n = s.normal;
      const fx = c[0] - a[0], fz = c[1] - a[1];
      const t = ((p.x - a[0]) * fx + (p.z - a[1]) * fz) / (fx * fx + fz * fz);
      const vin = -(v.x * n[0] + v.z * n[1]);
      if (t < 0.15 || t > 0.85 || vin < 0.25) return;
      this.cooldown.set(key, this.time);
      this.kick(n[0], n[1], SLING_KICK);
    } else {
      this.cooldown.set(key, this.time);
    }
    this.onHit(hd);
  }

  // Make sure the ball leaves along (nx, nz) in table space at least `speed` m/s
  kick(nx, nz, speed) {
    const len = Math.hypot(nx, nz) || 1;
    const n = new THREE.Vector3(nx / len, 0, nz / len);
    const v = this.toTable(this.ball.linvel());
    const vn = v.dot(n);
    if (vn < speed) v.addScaledVector(n, speed - vn);
    this.ball.setLinvel(v.applyQuaternion(this.tableRot), true);
  }

  // Ball position in table space, for tests and the HUD
  ballTable() { return this.toTable(this.ball.translation()); }
  ballSpeed() { const v = this.ball.linvel(); return Math.hypot(v.x, v.y, v.z); }
}
