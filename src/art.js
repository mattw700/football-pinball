import * as THREE from 'three';
import { TABLE, LANE, CX, RAMP, SAUCER, BUMPERS, ROLLOVERS } from './layout.js';

// All art is drawn on canvases at load time, so the project has no image files to ship.
// Everything here is original: team names, logos and colours are invented.

const NAVY = '#0c1f45', GOLD = '#ffc928', GREEN = '#1f6b2c';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c, aniso = 8) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}
function football(g, x, y, len, rot, fill = '#7a3b17') {
  g.save(); g.translate(x, y); g.rotate(rot);
  const w = len * 0.28;
  g.beginPath(); g.moveTo(-len / 2, 0);
  g.quadraticCurveTo(0, -w * 1.9, len / 2, 0); g.quadraticCurveTo(0, w * 1.9, -len / 2, 0);
  g.fillStyle = fill; g.fill();
  g.strokeStyle = '#f4efe2'; g.lineWidth = len * 0.035;
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * len * 0.34, -w * 0.62); g.lineTo(s * len * 0.34, w * 0.62); g.stroke(); }
  g.lineWidth = len * 0.025;
  g.beginPath(); g.moveTo(-len * 0.17, 0); g.lineTo(len * 0.17, 0); g.stroke();
  for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(i * len * 0.045, -w * 0.28); g.lineTo(i * len * 0.045, w * 0.28); g.stroke(); }
  g.restore();
}
function helmet(g, x, y, s, flip = 1) {
  g.save(); g.translate(x, y); g.scale(flip * s, s);
  g.fillStyle = '#f4f6fb'; g.beginPath(); g.ellipse(0, 0, 100, 82, 0, Math.PI, 0); g.lineTo(100, 40);
  g.quadraticCurveTo(60, 70, 10, 60); g.lineTo(-100, 60); g.closePath(); g.fill();
  g.fillStyle = NAVY; g.fillRect(-6, -84, 12, 60); g.fillStyle = GOLD; g.fillRect(-14, -84, 6, 60); g.fillRect(8, -84, 6, 60);
  g.strokeStyle = '#2b2f3a'; g.lineWidth = 7;
  for (const yy of [8, 24, 40]) { g.beginPath(); g.moveTo(40, yy); g.lineTo(104, yy + 6); g.stroke(); }
  g.beginPath(); g.moveTo(40, 8); g.lineTo(52, 56); g.stroke();
  g.fillStyle = '#9aa3b4'; g.beginPath(); g.arc(-20, 30, 12, 0, 7); g.fill();
  g.restore();
}
function goalpost(g, x, y, s) {
  g.strokeStyle = '#ffd21f'; g.lineWidth = 8 * s; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x - 50 * s, y - 110 * s); g.lineTo(x - 50 * s, y - 40 * s); g.lineTo(x + 50 * s, y - 40 * s); g.lineTo(x + 50 * s, y - 110 * s);
  g.moveTo(x, y - 40 * s); g.lineTo(x, y + 60 * s); g.stroke();
}
function outlinedText(g, text, x, y, size, fill, stroke, lw = 0.12, font = 'Impact, "Arial Black", system-ui, sans-serif') {
  g.font = `900 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = size * lw; g.strokeStyle = stroke; g.strokeText(text, x, y);
  g.fillStyle = fill; g.fillText(text, x, y);
}

// ---------- Playfield ----------
export function playfieldTexture() {
  const [c, g] = canvas(1280, 2686);
  const sx = c.width / TABLE.W, sz = c.height / TABLE.L;
  const X = (x) => (x + TABLE.W / 2) * sx, Z = (z) => (z + TABLE.L / 2) * sz;

  g.fillStyle = GREEN; g.fillRect(0, 0, c.width, c.height);
  const top = -0.4, bottom = 0.36, step = (bottom - top) / 10;
  for (let i = -2; i < 12; i++) { g.fillStyle = i % 2 ? '#1b6327' : '#247634'; g.fillRect(0, Z(top + i * step), c.width, step * sz); }
  // grass noise
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},.025)`; g.fillRect(Math.random() * c.width, Math.random() * c.height, 3, 9); }

  // End zone
  const ez = g.createLinearGradient(0, 0, 0, Z(top));
  ez.addColorStop(0, '#0a1738'); ez.addColorStop(1, '#16316b');
  g.fillStyle = ez; g.fillRect(0, 0, c.width, Z(top));
  g.save(); g.beginPath(); g.rect(0, 0, c.width, Z(top)); g.clip();
  g.strokeStyle = 'rgba(255,201,40,.22)'; g.lineWidth = 14;
  for (let i = -40; i < 60; i++) { g.beginPath(); g.moveTo(i * 60, 0); g.lineTo(i * 60 + 300, Z(top)); g.stroke(); }
  g.restore();
  g.fillStyle = GOLD; g.fillRect(0, Z(top) - 5, c.width, 10);
  outlinedText(g, 'END ZONE', X(CX), Z(-0.405) - 80, 40, 'rgba(255,201,40,.55)', 'rgba(0,0,0,.0)');

  // Yard lines, numbers, hash marks
  g.strokeStyle = 'rgba(245,245,245,.9)'; g.lineWidth = 8;
  g.fillStyle = 'rgba(245,245,245,.85)'; g.font = 'bold 70px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const nums = ['G', 10, 20, 30, 40, 50, 40, 30, 20, 10, 'G'];
  for (let i = 1; i <= 10; i++) {
    const z = Z(top + i * step);
    g.beginPath(); g.moveTo(X(-0.25), z); g.lineTo(X(LANE.dividerX - 0.004), z); g.stroke();
    if (i < 10) { g.fillText(String(nums[i]), X(-0.236), z - 14); g.fillText(String(nums[i]), X(0.192), z - 14); }
  }
  g.lineWidth = 5;
  for (let i = 0; i < 76; i++) {
    const z = Z(top + (i * step) / 5);
    for (const x of [CX - 0.05, CX + 0.05]) { g.beginPath(); g.moveTo(X(x - 0.007), z); g.lineTo(X(x + 0.007), z); g.stroke(); }
  }

  // Midfield logo
  g.save(); g.globalAlpha = 0.9;
  g.fillStyle = 'rgba(12,31,69,.55)'; g.beginPath(); g.ellipse(X(CX), Z(0.12), 100, 100, 0, 0, 7); g.fill();
  g.restore();
  football(g, X(CX), Z(0.12), 170, -Math.PI / 2);
  outlinedText(g, 'KICKOFF', X(CX), Z(0.12) + 128, 36, '#fff', '#0c1f45');

  // Labels beside inserts
  outlinedText(g, 'TOUCHDOWN', X(CX), Z(-0.15) + 68, 30, '#ffd21f', '#0c1f45');
  outlinedText(g, 'STADIUM', X((RAMP.x0 + RAMP.x1) / 2), Z(0.25), 26, '#fff', '#0c1f45');
  outlinedText(g, 'RAMP', X((RAMP.x0 + RAMP.x1) / 2), Z(0.25) + 30, 26, '#fff', '#0c1f45');
  ['1ST', '2ND', '3RD', '4TH'].forEach((t, i) => outlinedText(g, t, X([-0.09, -0.03, 0.03, 0.09][i]), Z(-0.5) + 40, 24, '#fff', '#0c1f45'));
  g.save(); g.translate(X(0.185), Z(-0.025)); g.rotate(-Math.PI / 2);
  outlinedText(g, 'FIELD GOAL', 0, 0, 28, '#ffd21f', '#0c1f45'); g.restore();
  outlinedText(g, 'OUT', X(-0.234), Z(0.3) + 36, 20, '#fff', '#0c1f45');
  outlinedText(g, 'IN', X(-0.181), Z(0.3) + 36, 20, '#fff', '#0c1f45');
  outlinedText(g, 'IN', X(0.135), Z(0.3) + 36, 20, '#fff', '#0c1f45');
  outlinedText(g, 'OUT', X(0.188), Z(0.3) + 36, 20, '#fff', '#0c1f45');

  // Saucer hole
  const sxp = X(SAUCER.x), szp = Z(SAUCER.z);
  const hole = g.createRadialGradient(sxp, szp, 8, sxp, szp, SAUCER.r * sx);
  hole.addColorStop(0, '#000'); hole.addColorStop(1, '#101010');
  g.fillStyle = hole; g.beginPath(); g.arc(sxp, szp, SAUCER.r * sx, 0, 7); g.fill();
  outlinedText(g, '4TH DOWN', sxp, szp + 78, 30, '#fff', '#0c1f45');

  // Helmet decal and a goalpost graphic in the lower field
  g.save(); g.globalAlpha = 0.28; helmet(g, X(CX + 0.1), Z(0.2), 0.85); g.restore();

  // Shooter lane
  g.fillStyle = '#10301a'; g.fillRect(X(LANE.dividerX), 0, c.width - X(LANE.dividerX), c.height);
  g.fillStyle = GOLD; for (let i = 0; i < 12; i++) g.fillRect(X(LANE.x) - 6, Z(-0.2) + i * 120, 12, 50);

  // Dark ring under the bumpers
  for (const b of BUMPERS) { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(X(b.x), Z(b.z), b.r * sx * 1.55, 0, 7); g.fill(); }
  for (const r of ROLLOVERS) { g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(X(r.x), Z(r.z), 30, 0, 7); g.fill(); }
  return tex(c);
}

// ---------- Apron plate under the flippers ----------
export function apronTexture() {
  const [c, g] = canvas(1024, 112);
  const grad = g.createLinearGradient(0, 0, 0, 112);
  grad.addColorStop(0, '#16316b'); grad.addColorStop(1, '#0a1738');
  g.fillStyle = grad; g.fillRect(0, 0, 1024, 112);
  g.fillStyle = GOLD; g.fillRect(0, 0, 1024, 6); g.fillRect(0, 106, 1024, 6);
  outlinedText(g, 'GRIDIRON PINBALL', 512, 58, 62, GOLD, '#05122b', 0.1);
  football(g, 90, 56, 90, -0.3); football(g, 934, 56, 90, 0.3);
  return tex(c);
}

// ---------- Cabinet side art ----------
export function cabinetSideTexture() {
  const [c, g] = canvas(1024, 256);
  g.fillStyle = NAVY; g.fillRect(0, 0, 1024, 256);
  g.fillStyle = GREEN;
  for (let i = -2; i < 12; i++) { g.beginPath(); g.moveTo(i * 120, 256); g.lineTo(i * 120 + 70, 0); g.lineTo(i * 120 + 110, 0); g.lineTo(i * 120 + 40, 256); g.fill(); }
  g.fillStyle = GOLD; g.fillRect(0, 0, 1024, 12); g.fillRect(0, 244, 1024, 12);
  outlinedText(g, 'GRIDIRON', 512, 128, 130, '#fff', '#05122b', 0.1);
  football(g, 150, 128, 190, 0.2); football(g, 880, 128, 190, -0.2);
  return tex(c);
}

// ---------- Backglass ----------
export function backglassTexture() {
  const W = 1024, H = 940;
  const [c, g] = canvas(W, H);
  // sunset sky
  const sky = g.createLinearGradient(0, 0, 0, H * 0.7);
  sky.addColorStop(0, '#0a1230'); sky.addColorStop(0.5, '#3a2a63'); sky.addColorStop(0.8, '#e8732a'); sky.addColorStop(1, '#ffc15a');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  // stadium bowl
  g.fillStyle = '#0d1426'; g.beginPath(); g.moveTo(0, 620); g.quadraticCurveTo(512, 440, W, 620); g.lineTo(W, 760); g.lineTo(0, 760); g.fill();
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * W, y = 520 + Math.random() * 240;
    const edge = 620 - 180 * Math.sin((x / W) * Math.PI) * 0.98;
    if (y < edge + 20) continue;
    g.fillStyle = ['#d9c7a5', '#a33', '#e8e8f0', '#3b66c4', '#222a44'][i % 5]; g.fillRect(x, y, 3, 3);
  }
  // flood lights
  for (const [x, y] of [[90, 470], [200, 440], [824, 440], [934, 470]]) {
    const gl = g.createRadialGradient(x, y, 2, x, y, 90);
    gl.addColorStop(0, 'rgba(255,255,255,1)'); gl.addColorStop(0.2, 'rgba(255,245,200,.7)'); gl.addColorStop(1, 'rgba(255,230,160,0)');
    g.fillStyle = gl; g.fillRect(x - 100, y - 100, 200, 200);
    g.fillStyle = '#222'; g.fillRect(x - 3, y, 6, 140);
  }
  // field
  const f = g.createLinearGradient(0, 700, 0, H);
  f.addColorStop(0, '#2d8a3a'); f.addColorStop(1, '#134d1f');
  g.fillStyle = f; g.fillRect(0, 700, W, H - 700);
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 4;
  for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(0, 740 + i * i * 9); g.lineTo(W, 740 + i * i * 9); g.stroke(); }
  // goalposts
  goalpost(g, 240, 760, 1.2); goalpost(g, 800, 760, 1.2);
  // helmet and balls
  helmet(g, 800, 260, 1.15);
  football(g, 190, 360, 120, -0.5); football(g, 650, 300, 100, 0.5); football(g, 860, 470, 90, -0.3);
  // two original player silhouettes (runner and tackler)
  g.fillStyle = '#e9edf7'; g.strokeStyle = '#0c1f45'; g.lineWidth = 6;
  g.beginPath(); g.ellipse(520, 560, 46, 60, 0.3, 0, 7); g.fill(); g.stroke();
  g.fillRect(470, 610, 96, 130); g.strokeRect(470, 610, 96, 130);
  g.fillStyle = NAVY; g.font = '900 64px Impact, system-ui'; g.textAlign = 'center'; g.fillText('12', 518, 700);
  g.fillStyle = '#e9edf7'; g.beginPath(); g.ellipse(520, 560, 46, 60, 0.3, 0, 7); g.fill(); g.stroke();
  helmet(g, 520, 560, 0.5);
  football(g, 600, 650, 70, 0.6, '#7a3b17');
  g.fillStyle = '#10244f'; g.beginPath(); g.ellipse(720, 690, 40, 46, -0.5, 0, 7); g.fill(); g.fillRect(660, 700, 130, 40);
  // title
  g.save(); g.shadowColor = '#000'; g.shadowBlur = 22;
  outlinedText(g, 'GRIDIRON', 400, 120, 170, '#f1f3f8', '#0b1d45', 0.1);
  outlinedText(g, 'PINBALL', 400, 250, 120, GOLD, '#0b1d45', 0.1);
  g.restore();
  g.fillStyle = NAVY; g.fillRect(190, 300, 420, 44); g.strokeStyle = GOLD; g.lineWidth = 4; g.strokeRect(190, 300, 420, 44);
  g.fillStyle = '#f1f3f8'; g.font = 'bold 26px system-ui'; g.textBaseline = 'middle'; g.fillText('FOOTBALL THEMED PINBALL', 400, 322);
  g.textBaseline = 'alphabetic';
  g.fillStyle = 'rgba(255,255,255,.85)'; g.font = 'italic bold 26px system-ui'; g.textAlign = 'right'; g.fillText('PLAY LIKE CHAMPIONS', W - 30, H - 24);
  return tex(c, 4);
}

// ---------- LED scoreboard ----------
export class Scoreboard {
  constructor() {
    [this.canvas, this.g] = canvas(640, 280);
    this.texture = tex(this.canvas, 4);
    this.last = '';
    this.draw({ ball: 1, score: 0, high: 0, line: '1ST & 10', msg: '' });
  }
  draw(s) {
    const key = JSON.stringify(s);
    if (key === this.last) return;
    this.last = key;
    const g = this.g, W = 640;
    g.fillStyle = '#070303'; g.fillRect(0, 0, W, 280);
    g.strokeStyle = '#4a3a2a'; g.lineWidth = 8; g.strokeRect(4, 4, W - 8, 272);
    g.font = 'bold 46px ui-monospace, Consolas, monospace'; g.textBaseline = 'middle';
    const led = (text, x, y, align = 'left', color = '#ff4a2a') => {
      g.textAlign = align; g.shadowColor = color; g.shadowBlur = 16; g.fillStyle = color; g.fillText(text, x, y); g.shadowBlur = 0;
    };
    led(`BALL ${s.ball}`, 24, 48);
    led(s.score.toLocaleString(), W - 24, 48, 'right');
    led('HIGH SCORE', 24, 106, 'left', '#ff7a2a');
    led(s.high.toLocaleString(), W - 24, 106, 'right', '#ff7a2a');
    led(s.line, 24, 168, 'left', '#ffb02a');
    g.font = 'bold 54px ui-monospace, Consolas, monospace';
    led(s.msg || '', W / 2, 230, 'center', '#ff3a1a');
    this.texture.needsUpdate = true;
  }
}

// ---------- Soft round sprite for glows ----------
export function glowTexture() {
  const [c, g] = canvas(128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function bumperLabel(text) {
  const [c, g] = canvas(256, 256);
  g.fillStyle = NAVY; g.beginPath(); g.arc(128, 128, 128, 0, 7); g.fill();
  g.strokeStyle = GOLD; g.lineWidth = 12; g.beginPath(); g.arc(128, 128, 108, 0, 7); g.stroke();
  outlinedText(g, text, 128, 132, text.length > 5 ? 44 : 56, '#fff', '#05122b', 0.1);
  const t = tex(c); return t;
}
