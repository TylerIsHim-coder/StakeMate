# 3D Basketball Game (three.js) — Design

Date: 2026-06-14
Status: Approved (design)

## Goal

Replace the current 2D Skia basketball mini-game with a 3D three.js version that
fixes the four problems the user flagged: clunky shooting controls, fake-feeling
physics, janky scoring, and a flat/boring look.

## Constraints

- Must preserve the existing integration contract. `App.js` renders
  `<BasketballSession challenge onClose onFinish />` and expects `onFinish(score)`
  to fire after the 60-second round. No other app code changes.
- Game loop is unchanged: 60-second shootout, single hoop, single ball,
  drag-back-to-shoot, "most baskets wins".
- Must build on Expo SDK 53 / React Native 0.79 / React 19, targeting iOS,
  Android, and web (all current targets).

## Rendering approach

Use `expo-gl` + `expo-three` driving an **imperative** three.js scene, not
`@react-three/fiber`. Rationale: single self-contained game screen, fewer deps,
and r3f's native/drei support is patchier on Expo 53 / React 19. `expo-gl` runs
on iOS, Android, and web via WebGL.

New dependencies: `three`, `expo-gl`, `expo-three`.

## Architecture — three layers

### 1. `src/basketball/basketballEngine.js` (rewritten — pure, no three import)

All physics and collision in 3D vector math. Stays unit-testable like today.
Responsibilities:

- Constants: gravity, ball radius, court/hoop geometry, shot power curve,
  drag pull min/max, restitution coefficients.
- `createBall(court)` — ball at rest position.
- `computeShotVector(ballRest, dragX, dragY)` — drag delta → 3D launch velocity
  (direction + power). Maps the 2D screen drag into a 3D velocity aimed toward
  the hoop (depth component derived from vertical drag).
- `previewPath(start, velocity, court, steps)` — sampled 3D trajectory points
  for the aim preview line.
- `tickBall(ball, dt, court)` — integrate gravity, then resolve collisions in
  order against: backboard plane, rim ring (torus), net (soft dampening), floor.
  Returns `{ ball, scored, reset }`.

Collision model:
- **Backboard**: axis-aligned plane behind the rim; reflect velocity with
  restitution when the ball crosses it within the board bounds.
- **Rim**: ring of given radius at rim height. Test ball-vs-ring distance; on
  contact, push out and reflect along the contact normal (enables in/out
  rattles).
- **Score**: ball center passes downward through the rim plane while inside the
  ring radius AND vy < 0. Only counts once per shot (`scored` flag).
- **Net**: below-rim region applies mild velocity damping for feel.
- **Floor / out of bounds**: reset ball to rest.

### 2. `src/basketball/BasketballScene.js` (new — pure renderer)

three.js scene wired to a `GLView`. Owns no game logic — it reads positions from
the engine state each frame and draws them.

- Scene contents: court floor, perspective camera with depth, lighting
  (ambient + directional), backboard, rim ring (torus), net (cylinder/lines),
  ball (sphere with basketball texture + rotation).
- Exposes an imperative API: set ball transform, set/clear preview arc, set pull
  line. Driven by `BasketballSession` each animation frame.
- Handles GL context lifecycle (create renderer on `onContextCreate`, dispose on
  unmount).

### 3. `src/basketball/BasketballSession.js` (rewritten — state + UI glue)

Owns React state and orchestration:

- 60-second countdown, score, phase (`intro` / `playing` / `complete`).
- Drag-back `PanResponder` → `computeShotVector` → launch; live 3D arc preview +
  power meter while dragging.
- `requestAnimationFrame` loop: advance engine via `tickBall`, push transforms
  into `BasketballScene`, handle score (haptic + increment + reset).
- Reuses existing HUD, score display, shot clock, intro/complete modals, and
  styles from the current implementation.
- Calls `onFinish(score)` after the round, `onClose()` on the close button —
  unchanged contract.

## Controls

Keep drag-back: drag away from the ball to set direction + power, release to
shoot. Improvements: live 3D dotted arc preview of the predicted path, retuned
power curve so aiming is predictable, power meter retained.

## Testing

- Pure engine module gets unit tests (`basketballEngine.test.js`) following the
  existing repo test pattern: shot vector math, trajectory sampling, rim
  collision/bounce, score detection (made vs missed vs impossible), reset on out
  of bounds.
- Renderer and session are validated by running the app (manual / screenshot).

## Out of scope (YAGNI)

Multiplayer, new game modes, leaderboards, multiple hoops, multiple balls,
moving hoop. Same single-player 60s shootout as today.
