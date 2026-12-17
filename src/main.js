import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

// Table dimensions in metres (roughly a real playfield: 0.51 m x 1.07 m, tilted 6.5 degrees)
const TABLE_W = 0.51;
const TABLE_L = 1.07;
const TILT = THREE.MathUtils.degToRad(6.5);
const BALL_R = 0.0135; // standard 27 mm pinball

await RAPIER.init();

// ---------- Renderer, scene, camera ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x05070d);

const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.01, 20);
camera.position.set(0, 1.05, 1.2);
camera.lookAt(0, -0.05, 0.02);

scene.add(new THREE.HemisphereLight(0xbcd4ff, 0x101018, 0.6));
const key = new THREE.DirectionalLight(0xffffff, 2.2);
key.position.set(0.4, 1.5, 0.6);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -0.8, right: 0.8, top: 0.8, bottom: -0.8 });
scene.add(key);

// ---------- Physics world ----------
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
world.timestep = 1 / 240; // small step keeps a fast, small ball from tunnelling

// The whole table is one tilted group, front (player end) at +z, lower than the back.
const tableRot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), TILT);
const tableGroup = new THREE.Group();
tableGroup.quaternion.copy(tableRot);
scene.add(tableGroup);

const tableBody = world.createRigidBody(
  RAPIER.RigidBodyDesc.fixed().setRotation({ x: tableRot.x, y: tableRot.y, z: tableRot.z, w: tableRot.w })
);

function addBox(w, h, d, x, y, z, material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  tableGroup.add(mesh);
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z).setFriction(0.2).setRestitution(0.5),
    tableBody
  );
}

// Playfield: green "turf" with simple yard lines drawn on a canvas texture
const turf = document.createElement('canvas');
turf.width = 512; turf.height = 1024;
const g = turf.getContext('2d');
g.fillStyle = '#1f6b2c'; g.fillRect(0, 0, 512, 1024);
for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#1c6428' : '#227332'; g.fillRect(0, 112 + i * 80, 512, 80); }
g.strokeStyle = '#f2f2f2'; g.lineWidth = 4;
for (let i = 0; i <= 10; i++) { g.beginPath(); g.moveTo(24, 112 + i * 80); g.lineTo(488, 112 + i * 80); g.stroke(); }
const turfTex = new THREE.CanvasTexture(turf);
turfTex.colorSpace = THREE.SRGBColorSpace;
turfTex.anisotropy = 8;

const floorMat = new THREE.MeshStandardMaterial({ map: turfTex, roughness: 0.55, metalness: 0.05 });
const wallMat = new THREE.MeshStandardMaterial({ color: 0x8a96a8, roughness: 0.3, metalness: 0.8 });
const woodMat = new THREE.MeshStandardMaterial({ color: 0x3a2516, roughness: 0.7 });

addBox(TABLE_W, 0.02, TABLE_L, 0, -0.01, 0, floorMat);                 // playfield
addBox(0.02, 0.05, TABLE_L, -TABLE_W / 2 - 0.01, 0.025, 0, wallMat);   // left rail
addBox(0.02, 0.05, TABLE_L, TABLE_W / 2 + 0.01, 0.025, 0, wallMat);    // right rail
addBox(TABLE_W + 0.04, 0.05, 0.02, 0, 0.025, -TABLE_L / 2 - 0.01, wallMat); // top rail
addBox(TABLE_W + 0.04, 0.05, 0.02, 0, 0.025, TABLE_L / 2 + 0.01, wallMat);  // bottom rail (drain gets added later)

// A few posts so the ball has something to bounce off
const postMat = new THREE.MeshStandardMaterial({ color: 0xffcc33, emissive: 0x553300, roughness: 0.3, metalness: 0.4 });
for (const [x, z] of [[-0.1, -0.15], [0.1, -0.15], [0, -0.3], [-0.12, 0.1], [0.12, 0.1]]) {
  const r = 0.018, h = 0.04;
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 32), postMat);
  mesh.position.set(x, h / 2, z);
  mesh.castShadow = true;
  tableGroup.add(mesh);
  world.createCollider(
    RAPIER.ColliderDesc.cylinder(h / 2, r).setTranslation(x, h / 2, z).setRestitution(0.8),
    tableBody
  );
}

// Cabinet underneath, just for looks
const cabinet = new THREE.Mesh(new THREE.BoxGeometry(TABLE_W + 0.08, 0.3, TABLE_L + 0.08), woodMat);
cabinet.position.set(0, -0.17, 0);
tableGroup.add(cabinet);

// ---------- Balls ----------
const ballGeo = new THREE.SphereGeometry(BALL_R, 48, 32);
const ballMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.08 });
scene.environment = (() => {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x223355);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  lamp.position.set(2, 4, 2); envScene.add(lamp);
  return pmrem.fromScene(envScene, 0.04).texture;
})();

const balls = [];
const tmpLocal = new THREE.Vector3();

function dropBall() {
  // Spawn near the top of the table in table space, then convert to world space
  tmpLocal.set((Math.random() - 0.5) * 0.3, 0.15, -TABLE_L / 2 + 0.12).applyQuaternion(tableRot);
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(tmpLocal.x, tmpLocal.y, tmpLocal.z).setCcdEnabled(true)
  );
  // Steel ball: ~80 g, density of steel is ~7850 kg/m^3
  world.createCollider(RAPIER.ColliderDesc.ball(BALL_R).setDensity(7850).setFriction(0.15).setRestitution(0.45), body);
  const mesh = new THREE.Mesh(ballGeo, ballMat);
  mesh.castShadow = true;
  scene.add(mesh);
  balls.push({ body, mesh });
  if (balls.length > 8) {
    const old = balls.shift();
    world.removeRigidBody(old.body);
    scene.remove(old.mesh);
  }
}

dropBall();
addEventListener('pointerdown', dropBall);
addEventListener('keydown', (e) => { if (e.code === 'Space') dropBall(); });

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------- Main loop: fixed physics step, render every frame ----------
let acc = 0, last = performance.now();
renderer.setAnimationLoop((now) => {
  acc += Math.min((now - last) / 1000, 0.1);
  last = now;
  while (acc >= world.timestep) { world.step(); acc -= world.timestep; }
  for (const { body, mesh } of balls) {
    const p = body.translation(), q = body.rotation();
    mesh.position.set(p.x, p.y, p.z);
    mesh.quaternion.set(q.x, q.y, q.z, q.w);
  }
  renderer.render(scene, camera);
});
