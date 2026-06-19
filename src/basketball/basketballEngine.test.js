import {
  GAME_DURATION_SEC,
  BALL_RADIUS,
  MIN_PULL,
  MAX_PULL,
  buildCourt,
  createBall,
  computeShotVector,
  previewPath,
  rimCollision,
  backboardCollision,
  tickBall,
} from "./basketballEngine";

describe("buildCourt", () => {
  test("places rim, backboard, ball rest and bounds", () => {
    const c = buildCourt();
    expect(c.rim).toMatchObject({ x: 0, y: 4.5, z: 0, radius: 0.45 });
    expect(c.backboard).toMatchObject({ z: -0.35, cx: 0, cy: 5.3 });
    expect(c.ballRest).toMatchObject({ x: 0, y: 1.2, z: 6 });
    expect(c.floorY).toBe(0);
  });
});

describe("createBall", () => {
  test("starts idle at rest position", () => {
    const c = buildCourt();
    const b = createBall(c);
    expect(b).toMatchObject({ x: 0, y: 1.2, z: 6, vx: 0, vy: 0, vz: 0, state: "idle", scored: false });
  });
});

describe("computeShotVector", () => {
  test("returns null below MIN_PULL", () => {
    expect(computeShotVector({ x: 2, y: 2 })).toBeNull();
  });
  test("aims forward (-z) and up (+y)", () => {
    const v = computeShotVector({ x: 0, y: 80 });
    expect(v.vz).toBeLessThan(0);
    expect(v.vy).toBeGreaterThan(0);
    expect(v.vx).toBeCloseTo(0, 5);
  });
  test("lateral sign follows pull.x", () => {
    expect(computeShotVector({ x: 60, y: 80 }).vx).toBeGreaterThan(0);
    expect(computeShotVector({ x: -60, y: 80 }).vx).toBeLessThan(0);
  });
  test("power caps at 1 beyond MAX_PULL", () => {
    const v = computeShotVector({ x: 0, y: 999 });
    expect(v.power).toBe(1);
  });
  test("bigger pull -> bigger forward speed", () => {
    const small = computeShotVector({ x: 0, y: 40 });
    const big = computeShotVector({ x: 0, y: 120 });
    expect(Math.abs(big.vz)).toBeGreaterThan(Math.abs(small.vz));
  });
});

describe("previewPath", () => {
  test("samples a downward-curving arc that starts at the launch point", () => {
    const c = buildCourt();
    const pts = previewPath(c.ballRest, { vx: 0, vy: 8, vz: -8 }, c, 20);
    expect(pts.length).toBeGreaterThan(2);
    expect(pts[0]).toMatchObject({ x: 0, z: 6 });
    expect(pts[pts.length - 1].z).toBeLessThan(pts[0].z);
  });
});

describe("rimCollision", () => {
  test("returns null when ball is far from ring", () => {
    const c = buildCourt();
    const ball = { x: 5, y: 4.5, z: 0, vx: 0, vy: -5, vz: 0 };
    expect(rimCollision(ball, c)).toBeNull();
  });
  test("reflects velocity when ball contacts the ring edge moving inward", () => {
    const c = buildCourt();
    const ball = { x: c.rim.radius + BALL_RADIUS - 0.05, y: 4.5, z: 0, vx: -4, vy: -2, vz: 0 };
    const res = rimCollision(ball, c);
    expect(res).not.toBeNull();
    expect(res.vx).toBeGreaterThan(-4);
  });
});

describe("backboardCollision", () => {
  test("reflects forward velocity off the board", () => {
    const c = buildCourt();
    const ball = { x: 0, y: 5.3, z: c.backboard.z - 0.1, vx: 0, vy: 0, vz: -6 };
    const res = backboardCollision(ball, c);
    expect(res).not.toBeNull();
    expect(res.vz).toBeGreaterThan(0);
  });
  test("ignores ball outside the board face", () => {
    const c = buildCourt();
    const ball = { x: 5, y: 5.3, z: c.backboard.z - 0.1, vx: 0, vy: 0, vz: -6 };
    expect(backboardCollision(ball, c)).toBeNull();
  });
});

describe("tickBall", () => {
  test("idle ball is unchanged", () => {
    const c = buildCourt();
    const b = createBall(c);
    expect(tickBall(b, 0.016, c)).toMatchObject({ scored: false, reset: false });
  });
  test("ball dropping through ring center scores", () => {
    const c = buildCourt();
    const ball = { x: 0, y: 4.6, z: 0, vx: 0, vy: -3, vz: 0, scored: false, state: "flying" };
    const res = tickBall(ball, 0.1, c);
    expect(res.scored).toBe(true);
    expect(res.ball.state).toBe("scored");
  });
  test("ball crossing rim plane outside the radius does NOT score", () => {
    const c = buildCourt();
    const ball = { x: 1.5, y: 4.6, z: 0, vx: 0, vy: -3, vz: 0, scored: false, state: "flying" };
    expect(tickBall(ball, 0.1, c).scored).toBe(false);
  });
  test("upward-moving ball at rim plane does NOT score", () => {
    const c = buildCourt();
    const ball = { x: 0, y: 4.4, z: 0, vx: 0, vy: 5, vz: 0, scored: false, state: "flying" };
    expect(tickBall(ball, 0.1, c).scored).toBe(false);
  });
  test("ball hitting the floor resets to idle at rest", () => {
    const c = buildCourt();
    const ball = { x: 0, y: 0.2, z: 6, vx: 0, vy: -5, vz: 0, scored: false, state: "flying" };
    const res = tickBall(ball, 0.1, c);
    expect(res.reset).toBe(true);
    expect(res.ball).toMatchObject({ state: "idle", y: c.ballRest.y });
  });
});

describe("constants", () => {
  test("exposed sanity", () => {
    expect(GAME_DURATION_SEC).toBe(60);
    expect(MIN_PULL).toBeLessThan(MAX_PULL);
  });
});
