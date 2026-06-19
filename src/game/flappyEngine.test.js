import { createGame, flap, tick, hitsPipe, difficultyForScore, HARD_MODE_SCORE, DEFAULT_CONFIG } from "./flappyEngine";

const baseConfig = { ...DEFAULT_CONFIG, width: 400, height: 700 };

function startedGame(overrides = {}) {
  return { ...createGame(baseConfig), started: true, alive: true, ...overrides };
}

describe("flap", () => {
  test("sets upward velocity and marks the game started", () => {
    const next = flap(createGame(baseConfig));
    expect(next.velocity).toBe(baseConfig.flapVelocity);
    expect(next.started).toBe(true);
  });

  test("does nothing once the bird is dead", () => {
    const dead = startedGame({ alive: false, velocity: 99 });
    expect(flap(dead).velocity).toBe(99);
  });
});

describe("tick", () => {
  test("bird hovers (no change) before the first flap", () => {
    const idle = createGame(baseConfig); // started === false
    expect(tick(idle, 0.1)).toEqual(idle);
  });

  test("gravity increases downward velocity and lowers the bird", () => {
    const g = startedGame({ birdY: 350, velocity: 0, pipes: [] });
    const next = tick(g, 0.1);
    expect(next.velocity).toBeCloseTo(140); // 0 + 1400 * 0.1
    expect(next.birdY).toBeCloseTo(364); // 350 + 140 * 0.1
  });

  test("hitting the ground ends the game", () => {
    const g = startedGame({ birdY: baseConfig.height - 5, velocity: 0, pipes: [] });
    expect(tick(g, 0.1).alive).toBe(false);
  });

  test("hitting the ceiling ends the game", () => {
    const g = startedGame({ birdY: 5, velocity: -200, pipes: [] });
    expect(tick(g, 0.1).alive).toBe(false);
  });

  test("colliding with a pipe body (outside the gap) ends the game", () => {
    // Bird at y=240 is above the gap centered at 350; pipe overlaps the bird's X.
    const pipe = { x: baseConfig.birdX - baseConfig.pipeWidth / 2, gapY: 350, scored: false };
    const g = startedGame({ birdY: 240, velocity: 0, pipes: [pipe] });
    expect(tick(g, 0.1).alive).toBe(false);
  });

  test("clearing a pipe increments the score exactly once", () => {
    const pipe = { x: 35, gapY: 350, scored: false };
    const g = startedGame({ birdY: 350, velocity: 0, pipes: [pipe] });
    const afterFirst = tick(g, 0.1); // moves pipe to x ~18, crosses bird
    expect(afterFirst.score).toBe(1);
    expect(afterFirst.pipes[0].scored).toBe(true);
    const afterSecond = tick(afterFirst, 0.1);
    expect(afterSecond.score).toBe(1); // not double-counted
  });

  test("spawns a new pipe once the spawn interval elapses", () => {
    const g = startedGame({
      birdY: 350,
      velocity: 0,
      pipes: [],
      spawnTimer: baseConfig.pipeSpawnInterval - 0.05,
    });
    const next = tick(g, 0.1);
    expect(next.pipes.length).toBe(1);
    expect(next.pipes[0].x).toBe(baseConfig.width);
  });
});

describe("difficultyForScore", () => {
  test("stays normal below 20 points", () => {
    const d = difficultyForScore(19, baseConfig);
    expect(d.pipeSpeed).toBe(baseConfig.pipeSpeed);
    expect(d.pipeGap).toBe(baseConfig.pipeGap);
    expect(d.hardMode).toBe(false);
  });

  test("ramps speed and tightens gap from score 20 onward", () => {
    const d20 = difficultyForScore(20, baseConfig);
    expect(d20.hardMode).toBe(true);
    expect(d20.pipeSpeed).toBeGreaterThan(baseConfig.pipeSpeed);
    expect(d20.pipeGap).toBeLessThan(baseConfig.pipeGap);

    const d35 = difficultyForScore(35, baseConfig);
    expect(d35.pipeSpeed).toBeGreaterThan(d20.pipeSpeed);
    expect(d35.pipeGap).toBeLessThan(d20.pipeGap);
  });

  test("respects minimum pipe gap", () => {
    const d = difficultyForScore(200, baseConfig);
    expect(d.pipeGap).toBeGreaterThanOrEqual(baseConfig.minPipeGap);
  });
});

describe("hitsPipe", () => {
  test("returns false when the bird is inside the gap", () => {
    const pipe = { x: 100, gapY: 350, scored: false };
    expect(hitsPipe(350, pipe, baseConfig)).toBe(false);
  });

  test("returns true when the bird is above the gap and overlapping the pipe", () => {
    const pipe = { x: 100, gapY: 350, gapSize: 200, scored: false };
    expect(hitsPipe(240, pipe, baseConfig)).toBe(true);
  });

  test("uses per-pipe gapSize when present", () => {
    const at = 268;
    expect(hitsPipe(at, { x: 100, gapY: 350, gapSize: 170, scored: false }, baseConfig)).toBe(true);
    expect(hitsPipe(at, { x: 100, gapY: 350, gapSize: 200, scored: false }, baseConfig)).toBe(false);
  });
});
