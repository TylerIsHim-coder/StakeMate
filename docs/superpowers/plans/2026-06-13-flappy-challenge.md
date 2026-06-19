# Flappy Challenge Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "Flappy" head-to-head challenge type where each player plays a 2D Flappy Bird recreation and the highest score wins the pot.

**Architecture:** A pure, testable game engine (`flappyEngine.js`) holds all physics/scoring with no React or rendering. A full-screen overlay component (`FlappySession.js`) renders the engine state with `@shopify/react-native-skia` and drives a `requestAnimationFrame` loop, mirroring the existing `PushupSession` overlay contract (`{ challenge, onClose, onFinish }`). `App.js` wires in the new challenge type, a launch button in `DetailScreen`, and a finish handler that records the best score (`mine = max(mine, score)`).

**Tech Stack:** React Native (Expo SDK 53), `@shopify/react-native-skia` (already installed), Jest for engine unit tests. No three.js / expo-gl.

> **Repo note:** This project is **not** a git repository. The `git commit` steps below are optional — run them only if you first `git init`. Otherwise treat each "Commit" step as a logical checkpoint and skip the command.

---

## File Structure

- **Create** `src/game/flappyEngine.js` — pure game state, physics, collision, scoring. No React, no Skia.
- **Create** `src/game/flappyEngine.test.js` — Jest unit tests for the engine.
- **Create** `src/game/FlappySession.js` — full-screen Skia overlay; render loop, tap input, intro/playing/gameover phases.
- **Modify** `App.js` — add the `Flappy` challenge type, `playingChallenge` state, `finishFlappySession` handler, `DetailScreen` launch button, and the overlay render.

---

## Task 1: Game engine (pure logic, TDD)

**Files:**
- Create: `src/game/flappyEngine.js`
- Test: `src/game/flappyEngine.test.js`

- [ ] **Step 1: Write the failing tests**

Create `src/game/flappyEngine.test.js`:

```js
import { createGame, flap, tick, hitsPipe, DEFAULT_CONFIG } from "./flappyEngine";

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

  test("clearing a pipe increments the score exactly once", () => {
    const pipe = { x: 35, gapY: 350, scored: false }; // x + width(64) = 99 < birdX(110) - r(16) = 94 after a small move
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

describe("hitsPipe", () => {
  test("returns false when the bird is inside the gap", () => {
    const pipe = { x: 100, gapY: 350, scored: false };
    expect(hitsPipe(350, pipe, baseConfig)).toBe(false);
  });

  test("returns true when the bird is above the gap and overlapping the pipe", () => {
    const pipe = { x: 100, gapY: 350, scored: false };
    expect(hitsPipe(240, pipe, baseConfig)).toBe(true);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx jest src/game/flappyEngine.test.js`
Expected: FAIL — `Cannot find module './flappyEngine'`.

- [ ] **Step 3: Write the engine implementation**

Create `src/game/flappyEngine.js`:

```js
// Pure Flappy Bird game state + physics. No React, no rendering — fully testable.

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
};

export function createGame(config = DEFAULT_CONFIG) {
  return {
    config,
    birdY: config.height / 2,
    velocity: 0,
    pipes: [], // { x, gapY, scored }
    spawnTimer: 0,
    score: 0,
    alive: true,
    started: false, // bird hovers until the first flap
  };
}

export function flap(state) {
  if (!state.alive) return state;
  return { ...state, velocity: state.config.flapVelocity, started: true };
}

export function hitsPipe(birdY, pipe, c) {
  const birdLeft = c.birdX - c.birdRadius;
  const birdRight = c.birdX + c.birdRadius;
  const overlapsX = birdRight > pipe.x && birdLeft < pipe.x + c.pipeWidth;
  if (!overlapsX) return false;
  const gapTop = pipe.gapY - c.pipeGap / 2;
  const gapBottom = pipe.gapY + c.pipeGap / 2;
  const insideGap = birdY - c.birdRadius > gapTop && birdY + c.birdRadius < gapBottom;
  return !insideGap;
}

function randomGapY(c) {
  const rng = c.rng || Math.random;
  const min = c.edgeMargin + c.pipeGap / 2;
  const max = c.height - c.edgeMargin - c.pipeGap / 2;
  return min + rng() * (max - min);
}

export function tick(state, dt) {
  // Before the first flap, or after death, the world is frozen.
  if (!state.alive || !state.started) return state;

  const c = state.config;
  const velocity = state.velocity + c.gravity * dt;
  let birdY = state.birdY + velocity * dt;

  // Move existing pipes left, then drop any that have fully exited.
  let pipes = state.pipes
    .map((p) => ({ ...p, x: p.x - c.pipeSpeed * dt }))
    .filter((p) => p.x + c.pipeWidth > 0);

  // Spawn on the interval.
  let spawnTimer = state.spawnTimer + dt;
  if (spawnTimer >= c.pipeSpawnInterval) {
    spawnTimer -= c.pipeSpawnInterval;
    pipes.push({ x: c.width, gapY: randomGapY(c), scored: false });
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

  // Collisions: floor/ceiling, then pipes.
  let alive = true;
  if (birdY + c.birdRadius >= c.height || birdY - c.birdRadius <= 0) {
    alive = false;
    birdY = Math.min(Math.max(birdY, c.birdRadius), c.height - c.birdRadius);
  }
  if (alive) {
    for (const p of pipes) {
      if (hitsPipe(birdY, p, c)) {
        alive = false;
        break;
      }
    }
  }

  return { ...state, birdY, velocity, pipes, spawnTimer, score, alive };
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx jest src/game/flappyEngine.test.js`
Expected: PASS — 8 tests passing.

- [ ] **Step 5: Commit** (optional — see repo note)

```bash
git add src/game/flappyEngine.js src/game/flappyEngine.test.js
git commit -m "feat: add pure Flappy Bird game engine with tests"
```

---

## Task 2: Flappy session overlay (Skia rendering)

**Files:**
- Create: `src/game/FlappySession.js`

No unit test — the rendering/gesture layer is verified manually on device, consistent with `PushupSession` (which also has no test). The logic it depends on is already covered by Task 1.

- [ ] **Step 1: Write the session component**

Create `src/game/FlappySession.js`:

```jsx
// Full-screen Flappy challenge: tap to flap, highest score wins the pot.
import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Canvas, Circle, Group, Rect } from "@shopify/react-native-skia";
import { createGame, flap, tick, DEFAULT_CONFIG } from "./flappyEngine";

const FONT_DISPLAY = "Anton_400Regular";
const FONT_BOLD = "PlusJakartaSans_700Bold";
const FONT_MEDIUM = "PlusJakartaSans_500Medium";

export default function FlappySession({ challenge, onClose, onFinish }) {
  const { width, height } = useWindowDimensions();
  const makeGame = () => createGame({ ...DEFAULT_CONFIG, width, height });

  const [phase, setPhase] = useState("intro"); // intro | playing | gameover
  const [game, setGame] = useState(makeGame);
  const [best, setBest] = useState(0);

  const gameRef = useRef(game);
  const rafRef = useRef(null);
  const lastRef = useRef(0);

  useEffect(() => {
    gameRef.current = game;
  }, [game]);

  // Frame loop runs only while playing.
  useEffect(() => {
    if (phase !== "playing") return undefined;
    lastRef.current = 0;
    const step = (now) => {
      if (!lastRef.current) lastRef.current = now;
      const dt = Math.min((now - lastRef.current) / 1000, 0.05); // clamp big stalls
      lastRef.current = now;
      const next = tick(gameRef.current, dt);
      gameRef.current = next;
      setGame(next);
      if (!next.alive) {
        setBest((b) => Math.max(b, next.score));
        setPhase("gameover");
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [phase]);

  const startRun = () => {
    const fresh = makeGame();
    gameRef.current = fresh;
    setGame(fresh);
    setPhase("playing");
  };

  const onTap = () => {
    if (phase === "intro" || phase === "gameover") {
      startRun();
      return;
    }
    if (phase === "playing") {
      const next = flap(gameRef.current);
      gameRef.current = next;
      setGame(next);
    }
  };

  const c = game.config;

  return (
    <View style={styles.fill}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onTap}>
        <Canvas style={StyleSheet.absoluteFill}>
          {game.pipes.map((p, i) => (
            <Group key={i}>
              <Rect x={p.x} y={0} width={c.pipeWidth} height={Math.max(0, p.gapY - c.pipeGap / 2)} color="#000" />
              <Rect
                x={p.x}
                y={p.gapY + c.pipeGap / 2}
                width={c.pipeWidth}
                height={c.height}
                color="#000"
              />
            </Group>
          ))}
          <Circle cx={c.birdX} cy={game.birdY} r={c.birdRadius} color="#000" />
        </Canvas>
      </Pressable>

      <View style={styles.topBar} pointerEvents="box-none">
        <Pressable onPress={onClose} style={styles.iconBtn} hitSlop={12}>
          <Ionicons name="close" size={24} color="#000" />
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>
          {challenge?.type ?? "Flappy"}
        </Text>
        <View style={styles.iconBtn} />
      </View>

      {phase === "playing" && (
        <View style={styles.scoreWrap} pointerEvents="none">
          <Text style={styles.scoreValue}>{game.score}</Text>
        </View>
      )}

      {phase === "intro" && (
        <View style={styles.center} pointerEvents="none">
          <Text style={styles.bigHint}>Tap to flap</Text>
          <Text style={styles.subHint}>Clear as many pipes as you can. Highest score wins the pot.</Text>
        </View>
      )}

      {phase === "gameover" && (
        <View style={styles.doneCard}>
          <Text style={styles.doneLabel}>RUN OVER</Text>
          <Text style={styles.doneValue}>{game.score}</Text>
          <Text style={styles.doneUnit}>this run · best {best}</Text>
          <Pressable style={styles.primaryBtn} onPress={() => onFinish?.(best)}>
            <Text style={styles.primaryBtnText}>Submit score</Text>
          </Pressable>
          <Pressable style={styles.secondaryBtn} onPress={startRun}>
            <Text style={styles.secondaryBtnText}>Play again</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: "#fff" },
  center: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", paddingHorizontal: 40 },
  topBar: {
    position: "absolute",
    top: 58,
    left: 20,
    right: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  title: { color: "#000", fontFamily: FONT_BOLD, fontSize: 15 },
  scoreWrap: { position: "absolute", top: 110, left: 0, right: 0, alignItems: "center" },
  scoreValue: { fontFamily: FONT_DISPLAY, fontSize: 96, color: "#000" },
  bigHint: { fontFamily: FONT_DISPLAY, fontSize: 44, color: "#000" },
  subHint: { fontFamily: FONT_MEDIUM, fontSize: 14, color: "#666", textAlign: "center", marginTop: 10, lineHeight: 22 },
  doneCard: {
    position: "absolute",
    bottom: 48,
    left: 24,
    right: 24,
    backgroundColor: "#000",
    borderRadius: 28,
    padding: 28,
    alignItems: "center",
  },
  doneLabel: { fontFamily: FONT_BOLD, fontSize: 11, color: "#9E9E9E", letterSpacing: 2 },
  doneValue: { fontFamily: FONT_DISPLAY, fontSize: 80, color: "#fff", marginTop: 4 },
  doneUnit: { fontFamily: FONT_MEDIUM, fontSize: 13, color: "rgba(255,255,255,0.6)", marginBottom: 18 },
  primaryBtn: {
    alignSelf: "stretch",
    height: 56,
    borderRadius: 28,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { fontFamily: FONT_BOLD, fontSize: 16, color: "#000" },
  secondaryBtn: { alignSelf: "stretch", height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", marginTop: 10 },
  secondaryBtnText: { fontFamily: FONT_BOLD, fontSize: 16, color: "#fff" },
});
```

- [ ] **Step 2: Verify it parses / lint-compiles**

Run: `npx expo export --platform web` (the existing `check` script).
Expected: build completes without module-resolution or syntax errors referencing `src/game/`. (Gameplay itself is verified on device in Task 3.)

- [ ] **Step 3: Commit** (optional — see repo note)

```bash
git add src/game/FlappySession.js
git commit -m "feat: add Flappy session Skia overlay"
```

---

## Task 3: Wire the challenge into the app

**Files:**
- Modify: `App.js`

- [ ] **Step 1: Import the session component**

In `App.js`, immediately after the existing line `import PushupSession from "./src/pushups/PushupSession";` (line 26), add:

```js
import FlappySession from "./src/game/FlappySession";
```

- [ ] **Step 2: Add the challenge type**

In `App.js`, replace the `challengeTypes` array (lines 42-47) with:

```js
const challengeTypes = [
  { name: "Steps", icon: "footsteps-outline", detail: "Most steps" },
  { name: "Push-ups", icon: "barbell-outline", detail: "Most push-ups in 12 hours" },
  { name: "Flappy", icon: "game-controller-outline", detail: "Highest score wins" },
  { name: "Screen time", icon: "phone-portrait-outline", detail: "Lowest time" },
  { name: "Reading", icon: "book-outline", detail: "Most minutes" },
];
```

- [ ] **Step 3: Give the Flappy challenge a score unit**

In `App.js`, inside `createChallenge`, replace the `unit` line (line 754):

```js
      unit: type.name === "Steps" ? "steps" : type.name === "Push-ups" ? "reps" : "min",
```

with:

```js
      unit:
        type.name === "Steps"
          ? "steps"
          : type.name === "Push-ups"
          ? "reps"
          : type.name === "Flappy"
          ? "pts"
          : "min",
```

- [ ] **Step 4: Add the `playingChallenge` state**

In `App.js`, immediately after the line `const [recordingChallenge, setRecordingChallenge] = useState(null);` (line 724), add:

```js
  const [playingChallenge, setPlayingChallenge] = useState(null);
```

- [ ] **Step 5: Add the finish handler**

In `App.js`, immediately after the `finishPushupSession` function (ends at line 775, just before the `return (` of the component), add:

```js
  const finishFlappySession = (score) => {
    const target = playingChallenge;
    setPlayingChallenge(null);
    if (!target || score <= 0) return;
    const apply = (c) => {
      const mine = Math.max(c.mine, score); // best of unlimited attempts
      return { ...c, mine, trend: mine >= c.theirs ? "In the lead" : "Catching up" };
    };
    setChallenges((prev) => prev.map((c) => (c.id === target.id ? apply(c) : c)));
    setSelectedChallenge((sc) => (sc && sc.id === target.id ? apply(sc) : sc));
    showToast(`Posted a score of ${score}`);
  };
```

- [ ] **Step 6: Add the launch button to `DetailScreen`**

In `App.js`, change the `DetailScreen` signature (line 352) from:

```js
function DetailScreen({ item, onBack, onRecord }) {
```

to:

```js
function DetailScreen({ item, onBack, onRecord, onPlay }) {
```

Then, in `DetailScreen`'s JSX, replace the push-up button block (lines 386-394):

```js
      {item.type === "Push-ups" ? (
        <Pressable
          onPress={onRecord}
          style={({ pressed }) => [styles.recordButton, pressed && styles.pressed]}
        >
          <AppIcon name="videocam" size={19} color={C.white} />
          <Text style={styles.recordButtonText}>Start push-up session</Text>
        </Pressable>
      ) : null}
```

with:

```js
      {item.type === "Push-ups" ? (
        <Pressable
          onPress={onRecord}
          style={({ pressed }) => [styles.recordButton, pressed && styles.pressed]}
        >
          <AppIcon name="videocam" size={19} color={C.white} />
          <Text style={styles.recordButtonText}>Start push-up session</Text>
        </Pressable>
      ) : null}
      {item.type === "Flappy" ? (
        <Pressable
          onPress={onPlay}
          style={({ pressed }) => [styles.recordButton, pressed && styles.pressed]}
        >
          <AppIcon name="game-controller" size={19} color={C.white} />
          <Text style={styles.recordButtonText}>Play your run</Text>
        </Pressable>
      ) : null}
```

- [ ] **Step 7: Pass `onPlay` where `DetailScreen` is rendered**

In `App.js`, replace the `DetailScreen` render block (lines 795-801):

```js
          {screen === "detail" && selectedChallenge ? (
            <DetailScreen
              item={selectedChallenge}
              onBack={() => setScreen("home")}
              onRecord={() => setRecordingChallenge(selectedChallenge)}
            />
          ) : null}
```

with:

```js
          {screen === "detail" && selectedChallenge ? (
            <DetailScreen
              item={selectedChallenge}
              onBack={() => setScreen("home")}
              onRecord={() => setRecordingChallenge(selectedChallenge)}
              onPlay={() => setPlayingChallenge(selectedChallenge)}
            />
          ) : null}
```

- [ ] **Step 8: Render the Flappy overlay**

In `App.js`, immediately after the closing `)}` of the `recordingChallenge` overlay block (ends at line 836, just before the final `</View>` of the component's return), add:

```jsx
      {playingChallenge ? (
        <View style={StyleSheet.absoluteFill}>
          <FlappySession
            challenge={playingChallenge}
            onClose={() => setPlayingChallenge(null)}
            onFinish={finishFlappySession}
          />
        </View>
      ) : null}
```

- [ ] **Step 9: Verify the web build still compiles**

Run: `npx expo export --platform web`
Expected: build completes with no errors.

- [ ] **Step 10: Manual device verification**

Run: `npm run ios` (or `npm run android`). Then:
1. Tap `+` → create a challenge → on step 2 pick **Flappy** → finish the wizard.
2. Open the new challenge from Home → tap **Play your run**.
3. Confirm: tap flaps the bird, pipes scroll, score increments per pipe, a collision ends the run.
4. On the game-over card, tap **Submit score** and confirm the detail screen's "You" score updates to the run's best and the toast appears.
5. Play again and submit a *lower* score — confirm "You" does **not** decrease (best-of semantics).

Expected: all behaviors hold.

- [ ] **Step 11: Commit** (optional — see repo note)

```bash
git add App.js
git commit -m "feat: wire Flappy challenge type, launch button, and finish handler"
```

---

## Self-Review Notes

- **Spec coverage:** New challenge type (Task 3.2), `unit: "pts"` (3.3), engine + best-of scoring (Task 1 + 3.5 `Math.max`), Skia monochrome overlay matching `PushupSession` contract (Task 2), `playingChallenge` state + `DetailScreen` button + overlay render (Task 3.4/3.6/3.7/3.8), async/no-server (no networking added), engine-only tests (Task 1). All spec sections map to a task.
- **Type consistency:** Engine exports `createGame`, `flap`, `tick`, `hitsPipe`, `DEFAULT_CONFIG` — all used consistently in tests and `FlappySession`. Pipe shape `{ x, gapY, scored }` is uniform across engine and renderer. `onFinish(best)` ↔ `finishFlappySession(score)` ↔ `mine = Math.max(c.mine, score)` line up.
- **No placeholders:** Every code step contains complete code; line numbers reference current `App.js`.
