// Pure Flappy Bird game state + physics. No React, no rendering — fully testable.

export const FLAPPY_MAX_ATTEMPTS = 3;
export const HARD_MODE_SCORE = 20;

export const DEFAULT_CONFIG = {
  width: 400,
  height: 700,
  gravity: 1400, // px/s^2
  flapVelocity: -420, // px/s impulse applied on tap
  birdX: 110,
  birdRadius: 16,
  pipeWidth: 64,
  pipeGap: 200, // vertical opening between top and bottom pipe
  pipeSpeed: 170, // px/s leftward
  pipeSpawnInterval: 1.6, // seconds between pipes
  edgeMargin: 90, // keep gap centers away from the very top/bottom
  groundHeight: 110, // height of the ground strip the bird dies against
  minPipeGap: 165, // floor so late-game gaps stay fair
};

/** Speed + gap tighten after 20 points; ramps gently so high scores are harder. */
export function difficultyForScore(score, config = DEFAULT_CONFIG) {
  if (score < HARD_MODE_SCORE) {
    return { pipeSpeed: config.pipeSpeed, pipeGap: config.pipeGap, hardMode: false };
  }
  const tiers = Math.min(score - HARD_MODE_SCORE, 20);
  return {
    pipeSpeed: config.pipeSpeed * (1.12 + tiers * 0.01),
    pipeGap: Math.max(config.pipeGap - 22 - tiers * 1.2, config.minPipeGap ?? 165),
    hardMode: true,
  };
}

export function pipeGapSize(pipe, config) {
  return pipe.gapSize ?? config.pipeGap;
}

export function createGame(config = DEFAULT_CONFIG) {
  return {
    config,
    birdY: config.height / 2,
    velocity: 0,
    pipes: [], // { x, gapY, gapSize, scored }
    spawnTimer: 0,
    score: 0,
    scrollX: 0,
    alive: true,
    started: false, // bird hovers until the first flap
  };
}

export function flap(state) {
  if (!state.alive) return state;
  return { ...state, velocity: state.config.flapVelocity, started: true };
}

export function hitsPipe(birdY, pipe, c) {
  const gap = pipeGapSize(pipe, c);
  const birdLeft = c.birdX - c.birdRadius;
  const birdRight = c.birdX + c.birdRadius;
  const overlapsX = birdRight > pipe.x && birdLeft < pipe.x + c.pipeWidth;
  if (!overlapsX) return false;
  const gapTop = pipe.gapY - gap / 2;
  const gapBottom = pipe.gapY + gap / 2;
  const insideGap = birdY - c.birdRadius > gapTop && birdY + c.birdRadius < gapBottom;
  return !insideGap;
}

function randomGapY(c, gapSize) {
  const rng = c.rng || Math.random;
  const ground = c.groundHeight || 0;
  const min = c.edgeMargin + gapSize / 2;
  const max = c.height - ground - c.edgeMargin - gapSize / 2;
  return min + rng() * (max - min);
}

export function tick(state, dt) {
  // Before the first flap, or after death, the world is frozen.
  if (!state.alive || !state.started) return state;

  const c = state.config;
  const { pipeSpeed } = difficultyForScore(state.score, c);

  const velocity = state.velocity + c.gravity * dt;
  let birdY = state.birdY + velocity * dt;

  const scrollX = state.scrollX + pipeSpeed * dt;

  // Move existing pipes left, then drop any that have fully exited.
  let pipes = state.pipes
    .map((p) => ({ ...p, x: p.x - pipeSpeed * dt }))
    .filter((p) => p.x + c.pipeWidth > 0);

  // Spawn on the interval — new pipes use difficulty at current score.
  let spawnTimer = state.spawnTimer + dt;
  if (spawnTimer >= c.pipeSpawnInterval) {
    spawnTimer -= c.pipeSpawnInterval;
    const { pipeGap } = difficultyForScore(state.score, c);
    pipes.push({ x: c.width, gapY: randomGapY(c, pipeGap), gapSize: pipeGap, scored: false });
  }

  // Score a pipe once its trailing edge passes the bird.
  let score = state.score;
  pipes = pipes.map((p) => {
    if (!p.scored && p.x + c.pipeWidth < c.birdX - c.birdRadius) {
      score += 1;
      return { ...p, scored: true };
    }
    return p;
  });

  // Collisions: floor (top of the ground strip)/ceiling, then pipes.
  let alive = true;
  const floor = c.height - (c.groundHeight || 0);
  if (birdY + c.birdRadius >= floor || birdY - c.birdRadius <= 0) {
    alive = false;
    birdY = Math.min(Math.max(birdY, c.birdRadius), floor - c.birdRadius);
  }
  if (alive) {
    for (const p of pipes) {
      if (hitsPipe(birdY, p, c)) {
        alive = false;
        break;
      }
    }
  }

  return { ...state, birdY, velocity, pipes, spawnTimer, score, scrollX, alive };
}
