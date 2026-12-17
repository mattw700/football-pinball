import * as THREE from 'three';
import { INSERTS } from './layout.js';

// The light show. Every insert lamp has a steady state (off, on, slow blink, fast blink),
// a flash that decays, and the show adds effects on top: waves, strobes, bursts and an attract chase.

const STAR = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.45 : 1;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a), Math.sin(a) * 1);
  }
  return s;
})();

function insertGeometry(kind, size) {
  let geo;
  if (kind === 'circle') geo = new THREE.CircleGeometry(size, 28);
  else if (kind === 'ring') geo = new THREE.RingGeometry(size * 0.72, size, 36);
  else if (kind === 'football') { geo = new THREE.CircleGeometry(size, 36); geo.scale(1, 0.55, 1); }
  else if (kind === 'footballRing') { geo = new THREE.RingGeometry(size * 0.9, size, 48); geo.scale(1, 0.55, 1); }
  else if (kind === 'star') geo = new THREE.ShapeGeometry(STAR);
  else if (kind === 'chevron') {
    const s = new THREE.Shape();
    s.moveTo(-1, -0.2); s.lineTo(0, 0.75); s.lineTo(1, -0.2); s.lineTo(1, -0.75); s.lineTo(0, 0.2); s.lineTo(-1, -0.75); s.closePath();
    geo = new THREE.ShapeGeometry(s);
  } else geo = new THREE.PlaneGeometry(size * 2, size);
  if (kind === 'star' || kind === 'chevron') geo.scale(size, size, 1);
  // shapes are drawn in x/y with +y = up the field (table -z)
  geo.rotateX(-Math.PI / 2);
  return geo;
}

export class Lamps {
  constructor(tableGroup) {
    this.t = 0;
    this.attract = false;
    this.effects = [];
    this.byId = new Map();
    this.items = INSERTS.map((d) => {
      const color = new THREE.Color(d.color);
      const mat = new THREE.MeshStandardMaterial({
        color: color.clone().multiplyScalar(0.3), emissive: color, emissiveIntensity: 0,
        roughness: 0.35, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(insertGeometry(d.kind, d.size), mat);
      mesh.position.set(d.x, 0.0008, d.z);
      mesh.rotation.y = d.rot;
      mesh.receiveShadow = true;
      tableGroup.add(mesh);
      const lamp = { ...d, mat, mesh, state: 0, flashV: 0, cur: 0, gain: d.kind === 'star' ? 1.6 : 2.8, phase: Math.random() * 6 };
      this.byId.set(d.id, lamp);
      return lamp;
    });
    // Extra "lamps" attached to 3D parts (bumper caps, flasher domes, slings) register themselves here
    this.extra = [];
  }

  // Register a material that should follow the show. fn(level) is called each frame.
  addExtra(id, x, z, group, fn) {
    const e = { id, x, z, group, fn, state: 0, flashV: 0, cur: 0, phase: Math.random() * 6 };
    this.extra.push(e); this.byId.set(id, e);
    return e;
  }

  // state: 0 off, 1 on, 2 slow blink, 3 fast blink
  set(id, state) { const l = this.byId.get(id); if (l) l.state = state; }
  setGroup(group, state) { for (const l of [...this.items, ...this.extra]) if (l.group === group) l.state = state; }
  flash(id, v = 1) { const l = this.byId.get(id); if (l) l.flashV = v; }
  flashGroup(group, v = 1) { for (const l of [...this.items, ...this.extra]) if (l.group === group) l.flashV = v; }

  wave(dir = -1, speed = 1.6, dur = 1.4) { this.effects.push({ type: 'wave', t0: this.t, dur, dir, speed }); }
  strobe(dur = 2, rate = 14) { this.effects.push({ type: 'strobe', t0: this.t, dur, rate }); }
  burst(x, z, dur = 0.9) { this.effects.push({ type: 'burst', t0: this.t, dur, x, z }); }
  // 0 to 1: how intense the show is right now, used by the marquee and the backglass
  get energy() { return this._energy ?? 0; }

  update(dt) {
    this.t += dt;
    const t = this.t;
    this.effects = this.effects.filter((e) => t - e.t0 < e.dur);
    let strobeOn = null;
    for (const e of this.effects) if (e.type === 'strobe') strobeOn = Math.floor((t - e.t0) * e.rate) % 2 === 0;
    let energy = this.attract ? 0.35 : 0.1;
    if (this.effects.length) energy = 1;
    this._energy = energy;

    const flashDecay = Math.exp(-dt * 7);
    const all = [...this.items, ...this.extra];
    for (const l of all) {
      let v = 0;
      if (l.state === 1) v = 1;
      else if (l.state === 2) v = Math.floor(t * 2.2 + l.phase) % 2 ? 1 : 0.08;
      else if (l.state === 3) v = Math.floor(t * 7 + l.phase) % 2 ? 1 : 0.08;
      v = Math.max(v, l.flashV);
      l.flashV *= flashDecay;

      if (this.attract) {
        // two interleaved chases running up the table, plus a slow random sparkle
        const w = (t * 2.5 + l.z * -9) % 3;
        const chase = w < 0.8 ? 1 : 0.08;
        const sparkle = Math.sin(t * 5 + l.phase * 11 + l.x * 40) > 0.88 ? 1 : 0;
        v = Math.max(v, chase, sparkle);
      }
      for (const e of this.effects) {
        const age = t - e.t0;
        if (e.type === 'wave') {
          const front = (e.dir < 0 ? 0.5 : -0.5) + e.dir * e.speed * age;
          v = Math.max(v, Math.exp(-Math.abs(l.z - front) * 22));
        } else if (e.type === 'burst') {
          const d = Math.hypot(l.x - e.x, l.z - e.z), front = age * 0.9;
          v = Math.max(v, Math.exp(-Math.abs(d - front) * 30));
        }
      }
      if (strobeOn !== null) v = strobeOn ? 1 : v * 0.1;
      l.cur += (v - l.cur) * Math.min(1, dt * 40); // incandescent-ish: tiny lag
      if (l.mat) l.mat.emissiveIntensity = 0.04 + l.cur * l.gain;
      if (l.fn) l.fn(l.cur);
    }
  }
}
