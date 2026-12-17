// Table layout, all in metres in "table space":
//   x = right, y = up from the playfield surface, z = toward the player (bottom of the table).
// The physics and the renderer both build from this data.

export const TABLE = {
  W: 0.51, // a standard widebody-ish playfield: 20.25 in
  L: 1.07, // 42 in
  TILT_DEG: 6.5,
  BALL_R: 0.0135, // 1-1/16 in steel ball
  WALL_H: 0.05,
  GLASS_Y: 0.075,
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

// Pop bumpers (upper left, like the reference art)
export const BUMPERS = [
  { name: 'BLOCK', x: CX - 0.095, z: -0.2, r: 0.022 },
  { name: 'TACKLE', x: CX - 0.012, z: -0.235, r: 0.022 },
  { name: 'SACK', x: CX - 0.05, z: -0.125, r: 0.022 },
];
export const BUMPER_KICK = 1.3;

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
