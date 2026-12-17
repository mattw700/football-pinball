import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  TABLE, ARC, WALLS, POSTS, SLINGS, BUMPERS, TARGETS, PLUNGER, RAMP, HELMET, FLASHERS, GOALPOSTS, LANE_POSTS, DRAIN,
} from './layout.js';
import { flipperOutline } from './physics.js';
import { Lamps } from './lamps.js';
import { playfieldTexture, apronTexture, cabinetSideTexture, backglassTexture, Scoreboard, bumperLabel } from './art.js';

// Shape in the table's x/z plane, extruded up from y = 0 to y = h
function prismGeometry(outline, h) {
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, z)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0012, bevelSegments: 2 });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, h, 0);
  return geo;
}

const BB = { w: 0.56, h: 0.52, d: 0.07 }; // backbox

export class Renderer {
  constructor(physics) {
    this.ph = physics;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.setSize(innerWidth, innerHeight);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.88;
    document.body.appendChild(r.domElement);

    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(0x04060d);
    scene.fog = new THREE.FogExp2(0x04060d, 0.16);
    const pmrem = new THREE.PMREMGenerator(r);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.3;

    this.camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.02, 30);
    this.fitCamera();

    this.buildLights();
    this.table = new THREE.Group();
    this.table.quaternion.copy(physics.tableRot);
    scene.add(this.table);
    this.lamps = new Lamps(this.table);

    this.buildTable();
    this.buildMoving();
    this.buildRoom();
    this.buildBackbox();

    // Bloom makes the lamps glow
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(r, target);
    this.composer.addPass(new RenderPass(scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.42, 0.45, 0.95);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    addEventListener('resize', () => {
      r.setSize(innerWidth, innerHeight);
      this.composer.setSize(innerWidth, innerHeight);
      this.fitCamera();
    });
  }

  fitCamera() {
    const c = this.camera;
    c.aspect = innerWidth / innerHeight;
    // The view has to hold the table and backbox. Pull back on narrow screens.
    const d = c.aspect < 0.9 ? 1 + (0.9 - c.aspect) * 1.6 : 1;
    c.position.set(0, 1.3 * d, 1.62 * d);
    c.lookAt(0, 0.04, -0.07);
    c.updateProjectionMatrix();
  }

  buildLights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0xbcd4ff, 0x101018, 0.5));
    const key = new THREE.DirectionalLight(0xfff1dd, 1.5);
    key.position.set(0.4, 1.6, 0.7);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.002;
    Object.assign(key.shadow.camera, { left: -0.9, right: 0.9, top: 0.9, bottom: -0.9 });
    s.add(key);
    const rimA = new THREE.PointLight(0x3a6bff, 0.6, 3, 2); rimA.position.set(-0.8, 0.5, 0.2); s.add(rimA);
    const rimB = new THREE.PointLight(0xff8a3a, 0.5, 3, 2); rimB.position.set(0.8, 0.5, 0.2); s.add(rimB);
  }

  add(mesh, shadow = true, parent = this.table) {
    mesh.castShadow = shadow; mesh.receiveShadow = true;
    parent.add(mesh);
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
      floor: new THREE.MeshStandardMaterial({ map: playfieldTexture(), roughness: 0.42, metalness: 0.0 }),
      metal: new THREE.MeshStandardMaterial({ color: 0xa9b4c8, roughness: 0.22, metalness: 1 }),
      rubber: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 }),
      sling: new THREE.MeshStandardMaterial({ color: 0x14325e, roughness: 0.4, metalness: 0.2 }),
      wood: new THREE.MeshStandardMaterial({ color: 0x0b1530, roughness: 0.5, metalness: 0.2 }),
      yellow: new THREE.MeshStandardMaterial({ color: 0xffcf1f, roughness: 0.3, metalness: 0.5, emissive: 0x553f00, emissiveIntensity: 0.6 }),
      white: new THREE.MeshPhysicalMaterial({ color: 0xf5f7fb, roughness: 0.25, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.1 }),
    };

    const floor = new THREE.Mesh(new THREE.BoxGeometry(TABLE.W, 0.02, TABLE.L), [mats.wood, mats.wood, mats.floor, mats.wood, mats.wood, mats.wood]);
    floor.position.y = -0.01;
    this.add(floor, false);

    for (const w of WALLS) this.wallMesh(w.a, w.b, w.t, w.h, mats.metal);
    const r = ARC.r + 0.004;
    for (let i = 0; i < ARC.segments; i++) {
      const a0 = (i / ARC.segments) * Math.PI, a1 = ((i + 1) / ARC.segments) * Math.PI;
      this.wallMesh([ARC.cx + r * Math.cos(a0), ARC.cz - r * Math.sin(a0)], [ARC.cx + r * Math.cos(a1), ARC.cz - r * Math.sin(a1)], 0.008, TABLE.WALL_H, mats.metal);
    }
    const corner = new THREE.Shape();
    corner.moveTo(-TABLE.W / 2 - 0.02, ARC.cz);
    for (let i = 32; i >= 0; i--) { const a = (i / 32) * Math.PI; corner.lineTo((ARC.r + 0.008) * Math.cos(a), ARC.cz - (ARC.r + 0.008) * Math.sin(a)); }
    corner.lineTo(TABLE.W / 2 + 0.02, ARC.cz);
    corner.lineTo(TABLE.W / 2 + 0.02, -TABLE.L / 2 - 0.02);
    corner.lineTo(-TABLE.W / 2 - 0.02, -TABLE.L / 2 - 0.02);
    const cornerGeo = new THREE.ExtrudeGeometry(corner, { depth: TABLE.WALL_H, bevelEnabled: false });
    cornerGeo.rotateX(Math.PI / 2); cornerGeo.translate(0, TABLE.WALL_H, 0);
    this.add(new THREE.Mesh(cornerGeo, mats.wood));

    // Cabinet with side art, chrome side rails and a lockdown bar
    const sideMat = new THREE.MeshStandardMaterial({ map: cabinetSideTexture(), roughness: 0.5 });
    const cab = new THREE.Mesh(new THREE.BoxGeometry(TABLE.W + 0.07, 0.3, TABLE.L + 0.07), [sideMat, sideMat, mats.wood, mats.wood, mats.wood, mats.wood]);
    cab.position.y = -0.165;
    this.add(cab, false);
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.022, TABLE.L + 0.075), mats.metal);
      rail.position.set(s * (TABLE.W / 2 + 0.02), TABLE.WALL_H + 0.011, 0);
      this.add(rail);
    }
    const lockdown = new THREE.Mesh(new THREE.BoxGeometry(TABLE.W + 0.075, 0.026, 0.05), mats.metal);
    lockdown.position.set(0, TABLE.WALL_H + 0.013, TABLE.L / 2 + 0.022);
    this.add(lockdown);
    const front = new THREE.Mesh(new THREE.BoxGeometry(TABLE.W + 0.075, 0.06, 0.012), mats.metal);
    front.position.set(0, -0.03, TABLE.L / 2 + 0.04);
    this.add(front);

    // Apron: covers the drain so the ball disappears under it
    const apronMat = new THREE.MeshStandardMaterial({ map: apronTexture(), roughness: 0.4, metalness: 0.1 });
    const aw = DRAIN.x1 - DRAIN.x0 + 0.01;
    const apron = new THREE.Mesh(new THREE.BoxGeometry(aw, 0.03, TABLE.L / 2 + 0.004 - DRAIN.z0), [mats.wood, mats.wood, apronMat, mats.wood, mats.wood, mats.wood]);
    apron.position.set((DRAIN.x0 + DRAIN.x1) / 2, 0.015, (DRAIN.z0 + TABLE.L / 2 + 0.004) / 2);
    this.add(apron);

    for (const p of [...POSTS, ...LANE_POSTS]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r, 0.035, 24), mats.rubber);
      m.position.set(p.x, 0.0175, p.z);
      this.add(m);
    }

    // Slingshots (rubber band glows when kicked)
    SLINGS.forEach((s, i) => {
      const tri = new THREE.Shape(s.pts.map(([x, z]) => new THREE.Vector2(x, z)));
      const g = new THREE.ExtrudeGeometry(tri, { depth: 0.028, bevelEnabled: false });
      g.rotateX(Math.PI / 2); g.translate(0, 0.028, 0);
      this.add(new THREE.Mesh(g, mats.sling));
      const [a, , c] = s.pts;
      const bandMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.55, emissive: 0xff5a1f, emissiveIntensity: 0 });
      const band = this.wallMesh(a, c, 0.006, 0.022, bandMat);
      band.position.y = 0.014;
      this.lamps.addExtra(`sling${i}`, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2, 'sling', (v) => { bandMat.emissiveIntensity = v * 1.6; });
    });

    // Pop bumpers
    BUMPERS.forEach((b, i) => {
      const g = new THREE.Group();
      g.position.set(b.x, 0, b.z);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(b.r, b.r * 1.05, 0.02, 32), mats.rubber);
      base.position.y = 0.01;
      const capMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, emissive: 0xffaa44, emissiveIntensity: 0.1 });
      const label = bumperLabel(b.name);
      const topMat = new THREE.MeshStandardMaterial({ map: label, roughness: 0.3, emissive: 0xffffff, emissiveMap: label, emissiveIntensity: 0.15 });
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(b.r * 1.25, b.r * 1.25, 0.012, 40), [capMat, topMat, capMat]);
      cap.position.y = 0.028; cap.rotation.y = Math.PI / 2;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(b.r * 1.28, 0.0022, 8, 40), mats.metal);
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.021;
      g.add(base, cap, ring);
      base.castShadow = cap.castShadow = true;
      this.table.add(g);
      this.lamps.addExtra(`bumper${i}`, b.x, b.z, 'bumper', (v) => { capMat.emissiveIntensity = 0.1 + v * 3; topMat.emissiveIntensity = 0.15 + v * 1.1; });
    });

    // Field goal targets
    TARGETS.forEach((t, i) => {
      const mat = new THREE.MeshStandardMaterial({ color: 0xffd34d, roughness: 0.4, emissive: 0xffc400, emissiveIntensity: 0 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(t.t, t.h, t.w), mat);
      m.position.set(t.x, t.h / 2, t.z);
      this.add(m);
      this.lamps.addExtra(`target${i}`, t.x, t.z, 'target', (v) => { mat.emissiveIntensity = 0.04 + v * 2.2; });
    });

    this.buildRamp();
    this.buildHelmet();
    this.buildPosts();
  }

  buildRamp() {
    const { x0, x1, profile, rail, railH } = RAMP;
    const mats = this.mats;
    const pts = profile.map(([z, y]) => new THREE.Vector2(z, y));
    pts.push(new THREE.Vector2(profile.at(-1)[0], 0));
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: x1 - x0, bevelEnabled: false });
    geo.rotateY(-Math.PI / 2); geo.translate(x1, 0, 0);
    const rampMat = new THREE.MeshStandardMaterial({ color: 0x17397a, roughness: 0.3, metalness: 0.3, emissive: 0x0a1f50, emissiveIntensity: 0.6 });
    this.add(new THREE.Mesh(geo, rampMat));
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xffc928, roughness: 0.4, emissive: 0xaa7a00, emissiveIntensity: 0.5 });
    for (let i = 0; i < profile.length - 1; i++) {
      const [za, ya] = profile[i], [zb, yb] = profile[i + 1];
      const len = Math.hypot(za - zb, yb - ya), ang = Math.atan2(yb - ya, za - zb);
      const zc = (za + zb) / 2, yc = (ya + yb) / 2;
      for (const xc of [x0 - rail / 2, x1 + rail / 2]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(rail, railH, len), mats.metal);
        m.position.set(xc, yc + railH / 2, zc);
        m.rotation.x = ang;
        this.add(m);
      }
      if (i > 0) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 - 0.002, 0.0012, 0.006), stripeMat);
        s.position.set((x0 + x1) / 2, ya + 0.0014, za);
        s.rotation.x = ang;
        this.add(s, false);
      }
    }
  }

  buildHelmet() {
    const m = this.mats, H = HELMET;
    const g = new THREE.Group();
    g.position.set(H.x, 0, H.z);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), m.white);
    dome.scale.set(H.rx, H.h, H.rz);
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x0c1f45, roughness: 0.35, metalness: 0.2 });
    for (const phi of [Math.PI / 2, (3 * Math.PI) / 2]) {
      const stripe = new THREE.Mesh(new THREE.SphereGeometry(1.004, 16, 20, phi - 0.12, 0.24, 0, Math.PI / 2), stripeMat);
      stripe.scale.set(H.rx, H.h, H.rz);
      g.add(stripe);
    }
    const mask = new THREE.Mesh(new THREE.TorusGeometry(H.rx * 0.68, 0.0012, 6, 24, Math.PI), m.metal);
    mask.rotation.set(Math.PI / 2, 0, Math.PI); mask.position.set(0, 0.008, H.rz * 0.72);
    g.add(dome, mask);
    dome.castShadow = true;
    this.table.add(g);
  }

  buildPosts() {
    const m = this.mats;
    const R = GOALPOSTS.right;
    for (const z of [R.z0, R.z1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(R.r, R.r, R.h, 10), m.yellow);
      p.position.set(R.x, R.h / 2, z); this.add(p);
    }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(R.r, R.r, R.z1 - R.z0, 10), m.yellow);
    bar.rotation.x = Math.PI / 2; bar.position.set(R.x, R.bar, (R.z0 + R.z1) / 2); this.add(bar);
    const E = GOALPOSTS.endZone;
    for (const x of [E.x0, E.x1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(E.r, E.r, E.h, 10), m.yellow);
      p.position.set(x, E.h / 2, E.z); this.add(p);
    }
    const bar2 = new THREE.Mesh(new THREE.CylinderGeometry(E.r, E.r, E.x1 - E.x0, 10), m.yellow);
    bar2.rotation.z = Math.PI / 2; bar2.position.set(0, E.bar, E.z); this.add(bar2);

    FLASHERS.forEach((f) => {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(f.r * 1.05, f.r * 1.1, 0.012, 24), m.metal);
      base.position.set(f.x, 0.006, f.z);
      const mat = new THREE.MeshStandardMaterial({ color: f.color, roughness: 0.15, metalness: 0, emissive: f.color, emissiveIntensity: 0, transparent: true, opacity: 0.92 });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(f.r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat);
      dome.position.set(f.x, 0.012, f.z);
      this.add(base); this.add(dome, false);
      const light = new THREE.PointLight(f.color, 0, 0.45, 2);
      light.position.set(f.x, 0.04, f.z);
      this.table.add(light);
      this.lamps.addExtra(f.id, f.x, f.z, 'flasher', (v) => { mat.emissiveIntensity = 0.05 + v * 5; light.intensity = v * 0.5; });
    });
  }

  buildMoving() {
    const mats = this.mats;
    const flipperMat = new THREE.MeshPhysicalMaterial({ color: 0xf7f7f7, roughness: 0.3, clearcoat: 0.6 });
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
      new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.05, envMapIntensity: 3 })
    );
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);
  }

  // Floor and chrome legs
  buildRoom() {
    const floorY = -0.8;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(3, 48), new THREE.MeshStandardMaterial({ color: 0x060914, roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = floorY; floor.receiveShadow = true;
    this.scene.add(floor);
    for (const [x, z, y0] of [[-0.25, 0.5, -0.33], [0.25, 0.5, -0.33], [-0.25, -0.5, -0.25], [0.25, -0.5, -0.25]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.016, y0 - floorY, 16), this.mats.metal);
      leg.position.set(x, (y0 + floorY) / 2, z); leg.castShadow = true;
      this.scene.add(leg);
    }
  }

  buildBackbox() {
    const g = this.backbox = new THREE.Group();
    const back = new THREE.Vector3(0, 0, -(TABLE.L / 2 + 0.02)).applyQuaternion(this.ph.tableRot);
    g.position.set(0, back.y - 0.02, back.z - BB.d / 2 + 0.005);
    this.scene.add(g);

    const body = new THREE.Mesh(new THREE.BoxGeometry(BB.w, BB.h, BB.d), new THREE.MeshStandardMaterial({ color: 0x0b1530, roughness: 0.5, metalness: 0.3 }));
    body.position.y = BB.h / 2; body.castShadow = true;
    g.add(body);

    this.glassMat = new THREE.MeshBasicMaterial({ map: backglassTexture(), toneMapped: true });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(BB.w - 0.04, BB.h - 0.07), this.glassMat);
    glass.position.set(0, BB.h / 2 - 0.005, BB.d / 2 + 0.0008);
    g.add(glass);

    // LED scoreboard, lower left of the glass
    this.board = new Scoreboard();
    const sw = 0.26, sh = sw * (280 / 640);
    const board = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ map: this.board.texture, toneMapped: false }));
    board.position.set(-BB.w / 2 + 0.03 + sw / 2, 0.145, BB.d / 2 + 0.0016);
    g.add(board);

    // Frame and marquee bulbs
    const fx = BB.w / 2 - 0.008;
    for (const [w, h, x, y] of [[BB.w, 0.016, 0, BB.h - 0.008], [BB.w, 0.016, 0, 0.008], [0.016, BB.h, -fx, BB.h / 2], [0.016, BB.h, fx, BB.h / 2]]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.01), this.mats.metal);
      f.position.set(x, y, BB.d / 2 + 0.004); g.add(f);
    }
    const onMat = new THREE.MeshStandardMaterial({ color: 0xfff0b0, emissive: 0xffc44a, emissiveIntensity: 5 });
    const offMat = new THREE.MeshStandardMaterial({ color: 0x4a3a20, emissive: 0x331a00, emissiveIntensity: 0.2 });
    this.bulbMats = { onMat, offMat };
    this.bulbs = [];
    const per = [];
    const bx0 = -BB.w / 2 + 0.02, bx1 = BB.w / 2 - 0.02, by0 = 0.02, by1 = BB.h - 0.02;
    const n = 15, m = 14;
    for (let i = 0; i < n; i++) per.push([bx0 + ((bx1 - bx0) * i) / n, by1]);
    for (let i = 0; i < m; i++) per.push([bx1, by1 - ((by1 - by0) * i) / m]);
    for (let i = 0; i < n; i++) per.push([bx1 - ((bx1 - bx0) * i) / n, by0]);
    for (let i = 0; i < m; i++) per.push([bx0, by0 + ((by1 - by0) * i) / m]);
    for (const [x, y] of per) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.0048, 10, 8), offMat);
      b.position.set(x, y, BB.d / 2 + 0.011);
      g.add(b); this.bulbs.push(b);
    }

    // Flasher domes on top of the backbox
    [0xff2a1a, 0x2a7bff, 0xffffff, 0x2a7bff, 0xff2a1a].forEach((c, i) => {
      const mat = new THREE.MeshStandardMaterial({ color: c, roughness: 0.2, emissive: c, emissiveIntensity: 0, transparent: true, opacity: 0.95 });
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.018, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat);
      d.position.set(-0.2 + i * 0.1, BB.h, BB.d / 2 - 0.02);
      g.add(d);
      this.lamps.addExtra(`top${i}`, -0.2 + i * 0.1, -0.5 - i * 0.01, 'topflash', (v) => { mat.emissiveIntensity = 0.1 + v * 6; });
    });
  }

  // Map a physics event to light effects
  flash(hd) {
    const L = this.lamps;
    this.glassPulse = Math.max(this.glassPulse ?? 0, 0.35);
    if (hd.type === 'bumper') L.flash(`bumper${hd.index}`);
    else if (hd.type === 'sling') { L.flash(`sling${hd.index}`); L.flash(hd.index ? 'inR' : 'inL'); }
    else if (hd.type === 'target') { L.flash(`target${hd.index}`); L.flash(`fg${hd.index}`); }
    else if (hd.type === 'flasher') L.flash(FLASHERS[hd.index].id, 1.2);
    else if (hd.type === 'rollover') L.flash(`roll${hd.index}`);
    else if (hd.type === 'ramp') { L.wave(-1, 1.8, 1.0); L.flashGroup('topflash'); this.glassPulse = 1; }
    else if (hd.type === 'saucer') { L.set('saucer', 3); L.burst(0.085, -0.07, 1.0); }
    else if (hd.type === 'saucerEject') { L.set('saucer', 0); L.flashGroup('flasher'); L.wave(-1, 1.4, 0.9); }
    else if (hd.type === 'helmet') L.flash('touchdown', 0.5);
  }

  // Big celebrations
  celebrate(kind) {
    const L = this.lamps;
    if (kind === 'touchdown') { L.strobe(2.6, 13); L.wave(-1, 1.5, 2.6); L.flashGroup('topflash'); L.flashGroup('flasher', 1.5); this.glassPulse = 1.5; }
    else if (kind === 'firstdown') { L.wave(-1, 1.4, 1.4); L.flashGroup('ladder'); L.flashGroup('topflash'); this.glassPulse = 1; }
    else if (kind === 'fieldgoal') { L.strobe(1.2, 16); L.flashGroup('fg'); this.glassPulse = 1; }
    else if (kind === 'rollovers') { L.burst(0, -0.45, 1.2); L.flashGroup('roll'); this.glassPulse = 0.8; }
    else if (kind === 'drain') { L.flashGroup('lane'); }
  }

  setBoard(s) { this.board.draw(s); }

  // Drop to 1x resolution if the machine can't keep up
  setQuality(pixelRatio) {
    this.renderer.setPixelRatio(pixelRatio);
    this.composer.setPixelRatio(pixelRatio);
    this.renderer.setSize(innerWidth, innerHeight);
    this.composer.setSize(innerWidth, innerHeight);
  }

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

    this.lamps.update(dt);

    // Marquee bulbs: chase speed follows the show energy
    const e = this.lamps.energy, t = this.lamps.t;
    const rate = 3 + e * 14, k = Math.floor(t * rate);
    this.bulbs.forEach((b, i) => { b.material = ((i + k) % 4 < 2) ? this.bulbMats.onMat : this.bulbMats.offMat; });

    this.glassPulse = (this.glassPulse ?? 0) * Math.exp(-dt * 6);
    const strobeBoost = e >= 1 && Math.floor(t * 14) % 2 === 0 ? 0.3 : 0;
    this.glassMat.color.setScalar(0.82 + this.glassPulse * 0.5 + strobeBoost + (this.lamps.attract ? 0.1 * Math.sin(t * 3) : 0));

    this.composer.render(dt);
  }
}
