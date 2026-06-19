# Flappy Challenge — Design

**Date:** 2026-06-13
**Status:** Approved (pending spec review)

## Summary

Add a new head-to-head challenge type to Notch: a 2D Flappy Bird recreation.
Each player plays the game asynchronously during the challenge window; the higher
score wins the pot. Rendering uses `@shopify/react-native-skia` (already a project
dependency), not three.js — Flappy Bird is 2D, and Skia is purpose-built for 2D
canvas rendering with a frame-driven render loop, adding zero new dependencies.

## Decisions

- **Rendering:** `@shopify/react-native-skia` (already installed). Pairs with
  `react-native-reanimated` (already installed). No `expo-gl` / `expo-three`.
- **Scoring model:** Best of unlimited attempts. Players may run the game as many
  times as they like during the challenge window; the highest score counts.
- **Styling:** Monochrome (black on white) to match the app's existing aesthetic.
  Anton display font for the score, consistent with `PushupSession`.
- **Multiplayer:** Asynchronous, like the rest of the app — each player posts a
  score; the opponent tries to beat it. No real-time play, no server.

## Architecture

### 1. New challenge type (`App.js`)

Add to the `challengeTypes` array:

```js
{ name: "Flappy", icon: "game-controller-outline", detail: "Highest score wins" }
```

- Flows through the existing 3-step create wizard with no changes.
- `unit` resolves to `"pts"` (extend the unit ternary in `createChallenge`).
- `inverse: false` — higher score is better, so the existing progress/share math
  works unchanged.

### 2. Game module — `src/game/` (new)

Two units with a clean boundary, mirroring the existing `src/pushups/` layout.

**`flappyEngine.js` — pure game logic (no React, no Skia)**

Responsibilities: physics, pipe spawning/movement, collision, scoring. Fully
unit-testable in isolation.

- `createGame(config)` → initial state (bird y/velocity, pipes, score, alive).
- `flap(state)` → applies an upward impulse to the bird.
- `tick(state, dt)` → advances physics by `dt`, moves pipes, spawns/recycles
  pipes, detects collisions (ground/ceiling/pipe), increments score when a pipe
  is cleared, sets `alive: false` on collision.
- Config holds tunables: gravity, flap impulse, pipe gap, pipe speed, spawn
  interval, bird radius, world bounds.

**`FlappySession.js` — full-screen overlay (rendering + input)**

Same contract as `PushupSession`: props `{ challenge, onClose, onFinish }`.

- Owns a Skia `<Canvas>` filling the screen, driven by a frame clock.
- Phases: `intro → playing → gameover`.
- Input: tap anywhere = flap (via `Pressable`/gesture over the canvas).
- Each frame: call `tick`, render bird + pipes + live score; on `!alive`,
  transition to `gameover`.
- Tracks `bestScore` across attempts within the session.
- `gameover` screen shows the run score and best-so-far, with:
  - "Submit score" → `onFinish(bestScore)`
  - "Play again" → reset engine, return to `playing`
  - Close (X) in the top bar → `onClose`

### 3. App wiring (`App.js`)

- New state: `playingChallenge` (parallel to `recordingChallenge`).
- `DetailScreen` gains a "Play your run" button gated on `item.type === "Flappy"`,
  alongside the existing push-up button. It calls `onPlay` → sets `playingChallenge`.
- `finishFlappySession(score)` handler:
  - Updates the target challenge with `mine = Math.max(mine, score)`
    (best-of-unlimited semantics — note this differs from `finishPushupSession`,
    which *adds* reps).
  - Recomputes `trend` ("In the lead" / "Catching up") the same way push-ups do.
  - Updates `selectedChallenge` if it matches, clears `playingChallenge`, toasts.
- Render `<FlappySession>` as a full-screen overlay (inside `StyleSheet.absoluteFill`)
  when `playingChallenge` is set, mirroring the `PushupSession` block.

## Data Flow

```
DetailScreen "Play your run"
  → setPlayingChallenge(challenge)
  → <FlappySession> mounts, plays (best of unlimited runs)
  → onFinish(bestScore)
  → setChallenges: mine = max(mine, bestScore), recompute trend
  → setSelectedChallenge (if matching)
  → setPlayingChallenge(null)  // back to DetailScreen with updated score
```

## Error / Edge Handling

- Submitting a score of 0 (closed without scoring) is a no-op on the challenge,
  matching `finishPushupSession`'s `reps <= 0` guard.
- Closing mid-run via the X discards the current run (only submitted scores count).
- Frame loop is paused when not in the `playing` phase to avoid wasted work.

## Testing

- Unit tests for `flappyEngine.js`: gravity integration, flap impulse, pipe
  collision (hit vs clear), score increment on pipe pass, ground/ceiling death.
- Skia rendering and gesture input are not unit-tested (manual verification on a
  device, consistent with the rest of the app).

## Out of Scope (YAGNI)

- Real-time/synchronous multiplayer.
- Leaderboards, global high scores, server persistence.
- Sound effects, particle effects, multiple game modes.
- Tests for the rendering layer.
