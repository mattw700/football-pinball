// Table layout, all in metres in "table space":
//   x = right, y = up from the playfield surface, z = toward the player (bottom of the table).
// The physics and the renderer both build from this data.

export const TABLE = {
  W: 0.51, // a standard widebody-ish playfield: 20.25 in
  L: 1.07, // 42 in
  TILT_DEG: 6.5,
  BALL_R: 0.0135, // 1-1/16 in steel ball
  WALL_H: 0.05,
  GLASS_Y: 0.1,
};

const HW = TABLE.W / 2;
const HL = TABLE.L / 2;

// Shooter lane on the right, behind a divider wall
export const LANE = { dividerX: 0.213, x: 0.236, topZ: -0.26 };

// Centre of the playable area (left wall to lane divider). Lower playfield is mirrored about it.
export const CX = -0.023;
const mirror = ([x, z]) => [2 * CX - x, z];

export const ARC = { cx: 0, cz: -0.28, r: HW, segments: 32 };

export const MATERIALS = {
  metal: { restitution: 0.35, friction: 0.15 },
  rubber: { restitution: 0.6, friction: 0.5 },
  ramp: { restitution: 0.0, friction: 0.12 },
  playfield: { restitution: 0.1, friction: 0.2 },
};

// Straight walls: a, b are the centre line end points, t is thickness
export const WALLS = [];
const wall = (a, b, t = 0.008, kind = 'metal', h = TABLE.WALL_H) => WALLS.push({ a, b, t, kind, h });

// Outer cabinet walls
wall([-HW - 0.004, ARC.cz], [-HW - 0.004, HL]);
wall([HW + 0.004, ARC.cz], [HW + 0.004, HL]);
wall([-HW, HL + 0.004], [HW, HL + 0.004]);
// Shooter lane divider
wall([LANE.dividerX, LANE.topZ], [LANE.dividerX, HL]);

// Lower playfield guides (left side, then mirrored for the right)
const leftGuides = [
  [[CX - 0.19, 0.24], [CX - 0.19, 0.362]], // inlane / outlane divider
  [[CX - 0.19, 0.362], [CX - 0.098, 0.414]], // inlane guide down to the flipper
];
for (const [a, b] of leftGuides) {
  wall(a, b, 0.006);
  wall(mirror(a), mirror(b), 0.006);
}

// Rubber posts at the top of the inlane dividers
export const POSTS = [
  { x: CX - 0.19, z: 0.24, r: 0.007 },
  { x: CX + 0.19, z: 0.24, r: 0.007 },
];

// Flippers: pivot position, length, radii, rest and raised angles (degrees, about the table normal)
export const FLIPPERS = [
  { side: 'left', x: CX - 0.085, z: 0.42, len: 0.07, rBase: 0.0115, rTip: 0.0058, h: 0.02, rest: -30, up: 28 },
  { side: 'right', x: CX + 0.085, z: 0.42, len: 0.07, rBase: 0.0115, rTip: 0.0058, h: 0.02, rest: -30, up: 28 },
];
export const FLIPPER_SPEED = { up: 34, down: 16 }; // rad/s, about 30 ms for a full stroke up, like a real coil

// Slingshots: triangle points, kicking face is p[0] -> p[2]
// Bottom edge sits far enough above the inlane guide for the ball to roll through (needs > 27 mm)
const slingL = [[CX - 0.15, 0.25], [CX - 0.15, 0.337], [CX - 0.106, 0.362]];
export const SLINGS = [
  { side: 'left', pts: slingL },
  { side: 'right', pts: slingL.map(mirror) },
];
export const SLING_KICK = 1.4; // m/s along the face normal

// Pop bumpers: a cluster at the top, spaced so the ball can always pass between them
export const BUMPERS = [
  { name: 'BLOCK', x: -0.115, z: -0.33, r: 0.022 },
  { name: 'TACKLE', x: -0.025, z: -0.36, r: 0.022 },
  { name: 'SACK', x: 0.065, z: -0.33, r: 0.022 },
  { name: 'BLITZ', x: -0.07, z: -0.25, r: 0.022 },
  { name: 'SNAP', x: 0.025, z: -0.25, r: 0.022 },
  { name: 'PUNT', x: 0.115, z: -0.22, r: 0.022 },
  { name: 'HIKE', x: -0.19, z: -0.3, r: 0.022 },
];
export const BUMPER_KICK = 1.3;

// Stadium ramp: a solid wedge on the left. The ball needs about 1.5 m/s at the entry to make it over the top.
// profile is (z, height) points from the entry toe up to the top lip; it starts gently so the ball rolls on smoothly
const RAMP_PROFILE = [[0.13, -0.006], [0.078, 0.0025], [0.05, 0.007], [0.02, 0.0145], [-0.06, 0.031]];
export const RAMP = {
  x0: -0.2, x1: -0.148, profile: RAMP_PROFILE, rail: 0.004, railH: 0.014,
  zStart: RAMP_PROFILE[0][0], zEnd: RAMP_PROFILE.at(-1)[0], h: RAMP_PROFILE.at(-1)[1],
};

// Helmet toy (a rubber dome the ball bounces off) and the 4th-down saucer
export const HELMET = { x: -0.055, z: -0.045, rx: 0.03, rz: 0.037, h: 0.03 };
export const SAUCER = { x: 0.085, z: -0.07, r: 0.015, captureSpeed: 2.5, holdTime: 1.0, ejectSpeed: 1.7 };

// Top rollover lanes (the ball rolls over them, they don't block it) and the posts between them
export const ROLLOVERS = [-0.105, -0.035, 0.035, 0.105].map((x, i) => ({ x, z: -0.455, r: 0.011, index: i }));
export const LANE_POSTS = [-0.07, 0, 0.07].map((x) => ({ x, z: -0.455, r: 0.005 }));

// Flasher domes, mounted on posts the ball can bounce off
export const FLASHERS = [
  { id: 'flasherL', x: -0.15, z: -0.41, r: 0.013, color: 0xff2a1a },
  { id: 'flasherR', x: 0.15, z: -0.41, r: 0.013, color: 0xff2a1a },
];

// Goalposts: poles right of the field goal targets (they collide), and a decorative pair in the end zone
export const GOALPOSTS = {
  right: { x: 0.205, z0: -0.105, z1: 0.056, r: 0.003, h: 0.1, bar: 0.05 },
  endZone: { z: -0.528, x0: -0.07, x1: 0.07, r: 0.003, h: 0.1, bar: 0.05 },
};

// Stand-up targets on the right side (placeholder for the field goal shots)
export const TARGETS = [-0.07, -0.025, 0.02].map((z, i) => ({
  name: `FG${i + 1}`,
  x: LANE.dividerX - 0.008, // flush with the lane divider so the ball can't wedge behind
  z,
  w: 0.026,
  t: 0.008,
  h: 0.03,
}));

// Plunger in the shooter lane
export const PLUNGER = {
  x: LANE.x,
  restZ: 0.49,
  half: [0.014, 0.01, 0.012],
  maxPull: 0.045,
  pullSpeed: 0.11, // m/s while held
  maxSpeed: 3.4, // m/s at full pull
};
export const BALL_SPAWN = { x: LANE.x, z: PLUNGER.restZ - PLUNGER.half[2] - TABLE.BALL_R - 0.002 };

// Drain: anything below the flippers
export const DRAIN = { z0: 0.49, z1: HL, x0: -HW, x1: LANE.dividerX - 0.004 };

// ---------- Insert lamps (all lit by the light show) ----------
// kind: circle | chevron | football | star | ring | footballRing | rect;  group is used by the light effects
export const COLORS = { red: 0xff2a1a, orange: 0xff8a1a, yellow: 0xffd21f, white: 0xfff4d6, blue: 0x2a7bff, green: 0x30ff6a };
const L = (id, kind, x, z, size, color, group, rot = 0) => ({ id, kind, x, z, size, color, group, rot });
export const INSERTS = [
  // the yard ladder up the middle: first down chevrons
  ...[0.34, 0.29, 0.24, 0.19].map((z, i) => L(`ladder${i}`, 'chevron', CX, z, 0.016, COLORS.yellow, 'ladder')),
  L('kickoff', 'footballRing', CX, 0.12, 0.034, COLORS.orange, 'misc'),
  L('touchdown', 'star', CX, -0.15, 0.026, COLORS.yellow, 'misc'),
  // ramp entry arrows
  ...[0.215, 0.175, 0.135].map((z, i) => L(`ramp${i}`, 'chevron', (RAMP.x0 + RAMP.x1) / 2, z, 0.013, COLORS.blue, 'ramp')),
  // down lamps in the end zone
  ...[-0.09, -0.03, 0.03, 0.09].map((x, i) => L(`down${i}`, 'circle', x, -0.5, 0.009, COLORS.green, 'down')),
  // rollover lamps
  ...ROLLOVERS.map((r) => L(`roll${r.index}`, 'circle', r.x, r.z, 0.008, COLORS.white, 'roll')),
  // saucer ring
  L('saucer', 'ring', SAUCER.x, SAUCER.z, 0.027, COLORS.red, 'misc'),
  // in and outlanes
  L('outL', 'circle', -0.234, 0.3, 0.008, COLORS.red, 'lane'),
  L('inL', 'circle', -0.181, 0.3, 0.008, COLORS.orange, 'lane'),
  L('inR', 'circle', 0.135, 0.3, 0.008, COLORS.orange, 'lane'),
  L('outR', 'circle', 0.188, 0.3, 0.008, COLORS.red, 'lane'),
  // field goal arrows beside the targets
  ...[-0.07, -0.025, 0.02].map((z, i) => L(`fg${i}`, 'chevron', 0.178, z, 0.008, COLORS.yellow, 'fg', Math.PI / 2)),
];
