import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  TABLE, ARC, WALLS, POSTS, FLIPPERS, SLINGS, BUMPERS, TARGETS, PLUNGER, LANE, CX,
} from './layout.js';
import { flipperOutline } from './physics.js';

// Shape in the table's x/z plane, extruded up from y = 0 to y = h
function prismGeometry(outline, h) {
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, z)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0012, bevelSegments: 2 });
  geo.rotateX(Math.PI / 2); // shape (x, y) -> (x, 0, y); extrusion goes downward
  geo.translate(0, h, 0);
  return geo;
}

function labelTexture(text, bg, fg) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.beginPath(); g.arc(128, 128, 128, 0, Math.PI * 2); g.fill();
  g.strokeStyle = fg; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 110, 0, Math.PI * 2); g.stroke();
  g.fillStyle = fg; g.font = 'bold 58px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 132);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function turfTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 2148;
  const g = c.getContext('2d');
  const sx = c.width / TABLE.W, sz = c.height / TABLE.L;
  const X = (x) => (x + TABLE.W / 2) * sx, Z = (z) => (z + TABLE.L / 2) * sz;
  g.fillStyle = '#1d6a2b'; g.fillRect(0, 0, c.width, c.height);
  // Mowed stripes and yard lines from the top arc to the flippers
  const top = -0.42, bottom = 0.36, step = (bottom - top) / 10;
  for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#1b6327' : '#237532'; g.fillRect(0, Z(top + i * step), c.width, step * sz); }
  g.strokeStyle = 'rgba(245,245,245,.9)'; g.lineWidth = 6;
  g.fillStyle = 'rgba(245,245,245,.85)'; g.font = 'bold 44px system-ui, sans-serif'; g.textAlign = 'center';
  const nums = ['G', 10, 20, 30, 40, 50, 40, 30, 20, 10, 'G'];
  for (let i = 0; i <= 10; i++) {
    const z = Z(top + i * step);
    g.beginPath(); g.moveTo(X(-0.24), z); g.lineTo(X(LANE.dividerX - 0.01), z); g.stroke();
    if (i > 0 && i < 10) { g.fillText(String(nums[i]), X(-0.215), z - 10); g.fillText(String(nums[i]), X(0.19), z - 10); }
  }
  // Hash marks
  g.lineWidth = 3;
  for (let i = 0; i < 50; i++) {
    const z = Z(top + (i * step) / 5);
    for (const x of [CX - 0.04, CX + 0.04]) { g.beginPath(); g.moveTo(X(x - 0.008), z); g.lineTo(X(x + 0.008), z); g.stroke(); }
  }
  // Shooter lane is a darker strip
  g.fillStyle = '#10301a'; g.fillRect(X(LANE.dividerX), 0, c.width - X(LANE.dividerX), c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export class Renderer {
  constructor(physics) {
    this.ph = physics;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.setSize(innerWidth, innerHeight);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    document.body.appendChild(r.domElement);

    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05070d);
    const pmrem = new THREE.PMREMGenerator(r);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.35;

    this.camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.01, 20);
    this.fitCamera();

    scene.add(new THREE.HemisphereLight(0xbcd4ff, 0x101018, 0.5));
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(0.3, 1.5, 0.5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0005;
    Object.assign(key.shadow.camera, { left: -0.7, right: 0.7, top: 0.7, bottom: -0.7 });
    scene.add(key);

    this.table = new THREE.Group();
    this.table.quaternion.copy(physics.tableRot);
    scene.add(this.table);

    this.buildTable();
    this.buildMoving();

    addEventListener('resize', () => {
      r.setSize(innerWidth, innerHeight);
      this.fitCamera();
    });
  }

  fitCamera() {
    const c = this.camera;
    c.aspect = innerWidth / innerHeight;
    // Pull back on narrow screens so the whole table fits
    const d = c.aspect < 1 ? 1 + (1 - c.aspect) * 1.1 : 1;
    c.position.set(0, 0.98 * d, 1.08 * d);
    c.lookAt(0, -0.06, 0.02);
    c.updateProjectionMatrix();
  }

  add(mesh, shadow = true) {
    mesh.castShadow = shadow; mesh.receiveShadow = true;
    this.table.add(mesh);
    return mesh;
  }

  wallMesh(a, b, t, h, mat) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz) + t;
    const m = new THREE.Mesh(new THREE.BoxGeometry(len, h, t), mat);
    m.position.set((a[0] + b[0]) / 2, h / 2, (a[1] + b[1]) / 2);
    m.rotation.y = -Math.atan2(dz, dx);
    return this.add(m);
  }

  buildTable() {
    const mats = this.mats = {
      floor: new THREE.MeshStandardMaterial({ map: turfTexture(), roughness: 0.6, metalness: 0.02 }),
      metal: new THREE.MeshStandardMaterial({ color: 0xc8d0dc, roughness: 0.22, metalness: 1 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 }),
      sling: new THREE.MeshStandardMaterial({ color: 0x14325e, roughness: 0.4, metalness: 0.2 }),
      wood: new THREE.MeshStandardMaterial({ color: 0x0f1a33, roughness: 0.5, metalness: 0.2 }),
      plastic: new THREE.MeshStandardMaterial({ color: 0xd7b23a, roughness: 0.35, metalness: 0.3 }),
    };

    const floor = new THREE.Mesh(new THREE.BoxGeometry(TABLE.W, 0.02, TABLE.L), mats.floor);
    floor.position.y = -0.01;
    this.add(floor, false);

    for (const w of WALLS) this.wallMesh(w.a, w.b, w.t, w.h, mats.metal);
    const r = ARC.r + 0.004;
    for (let i = 0; i < ARC.segments; i++) {
      const a0 = (i / ARC.segments) * Math.PI, a1 = ((i + 1) / ARC.segments) * Math.PI;
      this.wallMesh([ARC.cx + r * Math.cos(a0), ARC.cz - r * Math.sin(a0)], [ARC.cx + r * Math.cos(a1), ARC.cz - r * Math.sin(a1)], 0.008, TABLE.WALL_H, mats.metal);
    }
    // Fill the corners above the arc so the cabinet looks solid
    const corner = new THREE.Shape();
    corner.moveTo(-TABLE.W / 2 - 0.02, ARC.cz);
    for (let i = 32; i >= 0; i--) { const a = (i / 32) * Math.PI; corner.lineTo(ARC.r * Math.cos(a) + 0.008 * Math.cos(a), ARC.cz - (ARC.r + 0.008) * Math.sin(a)); }
    corner.lineTo(TABLE.W / 2 + 0.02, ARC.cz);
    corner.lineTo(TABLE.W / 2 + 0.02, -TABLE.L / 2 - 0.02);
    corner.lineTo(-TABLE.W / 2 - 0.02, -TABLE.L / 2 - 0.02);
    const cornerGeo = new THREE.ExtrudeGeometry(corner, { depth: TABLE.WALL_H, bevelEnabled: false });
    cornerGeo.rotateX(Math.PI / 2); cornerGeo.translate(0, TABLE.WALL_H, 0);
    this.add(new THREE.Mesh(cornerGeo, mats.wood));

    // Cabinet
    const cab = new THREE.Mesh(new THREE.BoxGeometry(TABLE.W + 0.07, 0.3, TABLE.L + 0.07), mats.wood);
    cab.position.y = -0.165;
    this.add(cab, false);
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, TABLE.L + 0.07), mats.metal);
      rail.position.set(s * (TABLE.W / 2 + 0.02), TABLE.WALL_H + 0.01, 0);
      this.add(rail);
    }
    const lockdown = new THREE.Mesh(new THREE.BoxGeometry(TABLE.W + 0.07, 0.025, 0.06), mats.metal);
    lockdown.position.set(0, TABLE.WALL_H + 0.0125, TABLE.L / 2 + 0.02);
    this.add(lockdown);

    for (const p of POSTS) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r, 0.035, 24), mats.rubber);
      m.position.set(p.x, 0.0175, p.z);
      this.add(m);
    }

    this.slings = SLINGS.map((s) => {
      this.add(new THREE.Mesh(prismGeometry(s.pts, 0.028), mats.sling));
      const [a, , c] = s.pts;
      const rubberMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.55, emissive: 0xff5a1f, emissiveIntensity: 0 });
      const band = this.wallMesh(a, c, 0.006, 0.022, rubberMat);
      band.position.y = 0.014;
      return { mat: rubberMat, flash: 0 };
    });

    this.bumpers = BUMPERS.map((b) => {
      const g = new THREE.Group();
      g.position.set(b.x, 0, b.z);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(b.r, b.r * 1.05, 0.02, 32), mats.rubber);
      base.position.y = 0.01;
      const capMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, emissive: 0xffaa44, emissiveIntensity: 0.15 });
      const topMat = new THREE.MeshStandardMaterial({ map: labelTexture(b.name, '#0f2a52', '#ffd34d'), roughness: 0.3, emissive: 0xffffff, emissiveMap: null, emissiveIntensity: 0 });
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(b.r * 1.25, b.r * 1.25, 0.012, 40), [capMat, topMat, capMat]);
      cap.position.y = 0.028;
      cap.rotation.y = Math.PI / 2; // turn the label to face the player
      const light = new THREE.PointLight(0xffaa44, 0, 0.18, 2);
      light.position.y = 0.045;
      g.add(base, cap, light);
      base.castShadow = cap.castShadow = true;
      this.table.add(g);
      return { capMat, topMat, light, flash: 0 };
    });

    this.targets = TARGETS.map((t) => {
      const mat = new THREE.MeshStandardMaterial({ color: 0xffd34d, roughness: 0.4, emissive: 0xffc400, emissiveIntensity: 0 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(t.t, t.h, t.w), mat);
      m.position.set(t.x, t.h / 2, t.z);
      this.add(m);
      return { mat, flash: 0, lit: false };
    });
  }

  buildMoving() {
    const mats = this.mats;
    const flipperMat = new THREE.MeshStandardMaterial({ color: 0xf7f7f7, roughness: 0.35 });
    const rubberMat = new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.6 });
    this.flipperMeshes = this.ph.flippers.map((fl) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(prismGeometry(flipperOutline(fl.f, fl.sign), fl.f.h - 0.004), flipperMat);
      body.position.y = 0.002;
      const ring = new THREE.Mesh(prismGeometry(flipperOutline({ ...fl.f, rBase: fl.f.rBase + 0.0012, rTip: fl.f.rTip + 0.0012 }, fl.sign), 0.008), rubberMat);
      ring.position.y = 0.007;
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, fl.f.h + 0.003, 16), mats.metal);
      pin.position.y = fl.f.h / 2;
      body.castShadow = ring.castShadow = true;
      g.add(body, ring, pin);
      this.scene.add(g);
      return g;
    });

    const pl = new THREE.Group();
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, PLUNGER.half[2] * 2, 24), new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.7 }));
    tip.rotation.x = Math.PI / 2;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 12), mats.metal);
    rod.rotation.x = Math.PI / 2; rod.position.z = 0.06;
    pl.add(tip, rod);
    this.table.add(pl);
    this.plungerMesh = pl;

    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(TABLE.BALL_R, 48, 32),
      new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.06, envMapIntensity: 3 })
    );
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);
  }

  flash(hd) {
    const list = { bumper: this.bumpers, sling: this.slings, target: this.targets }[hd.type];
    if (list) list[hd.index].flash = 1;
  }

  setTargetLit(i, lit) { this.targets[i].lit = lit; }

  render(dt) {
    const ph = this.ph;
    const p = ph.ball.translation(), q = ph.ball.rotation();
    this.ballMesh.position.set(p.x, p.y, p.z);
    this.ballMesh.quaternion.set(q.x, q.y, q.z, q.w);

    ph.flippers.forEach((fl, i) => {
      const t = fl.body.translation(), r = fl.body.rotation();
      this.flipperMeshes[i].position.set(t.x, t.y, t.z);
      this.flipperMeshes[i].quaternion.set(r.x, r.y, r.z, r.w);
    });
    this.plungerMesh.position.set(PLUNGER.x, PLUNGER.half[1] + 0.001, ph.plunger.z);

    const decay = Math.exp(-dt * 9);
    for (const b of this.bumpers) {
      b.flash *= decay;
      b.light.intensity = 0.02 + b.flash * 0.25;
      b.capMat.emissiveIntensity = 0.15 + b.flash * 2.5;
      b.topMat.emissiveIntensity = b.flash * 0.6;
    }
    for (const s of this.slings) { s.flash *= decay; s.mat.emissiveIntensity = s.flash * 1.5; }
    for (const t of this.targets) { t.flash *= decay; t.mat.emissiveIntensity = (t.lit ? 0.8 : 0) + t.flash * 2; }

    this.renderer.render(this.scene, this.camera);
  }
}
