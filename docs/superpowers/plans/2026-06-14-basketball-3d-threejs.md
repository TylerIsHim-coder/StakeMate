# 3D Basketball Game (three.js) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the 2D Skia basketball mini-game with a 3D three.js version with real physics (rim/backboard bounce), reliable scoring, an improved drag-back shot, and a 3D look.

**Architecture:** Three layers — a pure, unit-tested 3D physics engine (`basketballEngine.js`, no three import), an imperative three.js renderer (`BasketballScene.js`, no game logic), and a session component (`BasketballSession.js`) that owns state/clock/HUD/gesture and wires engine → scene. The `<BasketballSession challenge onClose onFinish />` contract from `App.js` is unchanged.

**Tech Stack:** Expo SDK 53, React Native 0.79, React 19, `three`, `expo-gl`, `expo-three`, Jest.

---

## Coordinate system (used by all tasks)

World units (~0.5 m each). `x` = left(−)/right(+), `y` = up(+)/down(−), `z` = toward camera(+)/toward hoop(−). Gravity pulls −y.

- Ball rest: `{ x: 0, y: 1.2, z: 6 }`
- Rim center: `{ x: 0, y: 4.5, z: 0 }`, ring radius `0.45`
- Backboard plane: `z = -0.35`, center `(0, 5.3)`, halfWidth `1.8`, halfHeight `1.2`
- Floor: `y = 0`; out-of-bounds: `|x| > 12` or `|z| > 14`
- `BALL_RADIUS = 0.3`, `GRAVITY = 18`
- Camera (scene only): `{ x: 0, y: 5, z: 11 }` looking at `(0, 3, 0)`

`computeShotVector` input `pull` is the screen-pixel drag-back delta `{ x, y }` = `(ballScreen − dragPoint)`. Pulling down/back gives `pull.y > 0`. `MIN_PULL = 10`, `MAX_PULL = 130`.

---

## Task 1: Install dependencies

**Files:**
- Modify: `package.json` (via installer)

- [ ] **Step 1: Install GL + three**

```bash
npx expo install expo-gl
npm install three expo-three
```

- [ ] **Step 2: Verify they resolve**

```bash
node -e "require('three'); require('expo-three'); require('expo-gl'); console.log('ok')"
```

Expected: prints `ok` (no MODULE_NOT_FOUND).

- [ ] **Step 3: Commit**

```bash
git add package.json package-lock.json 2>/dev/null; git commit -m "chore: add three.js, expo-gl, expo-three for 3D basketball" || echo "no git repo - skip commit"
```

---

## Task 2: Engine — constants, court, ball, shot vector

**Files:**
- Create: `src/basketball/basketballEngine.js`
- Test: `src/basketball/basketballEngine.test.js`

- [ ] **Step 1: Write failing tests**

```js
import {
  GAME_DURATION_SEC,
  BALL_RADIUS,
  MIN_PULL,
  MAX_PULL,
  buildCourt,
  createBall,
  computeShotVector,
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
  test("aims forward (−z) and up (+y)", () => {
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
  test("bigger pull → bigger forward speed", () => {
    const small = computeShotVector({ x: 0, y: 40 });
    const big = computeShotVector({ x: 0, y: 120 });
    expect(Math.abs(big.vz)).toBeGreaterThan(Math.abs(small.vz));
  });
});

export {};
```

- [ ] **Step 2: Run tests, verify they fail**

Run: `npx jest src/basketball/basketballEngine.test.js`
Expected: FAIL — `Cannot find module './basketballEngine'`.

- [ ] **Step 3: Implement the module (this part only)**

```js
export const GAME_DURATION_SEC = 60;
export const GRAVITY = 18;
export const BALL_RADIUS = 0.3;
export const MIN_PULL = 10;
export const MAX_PULL = 130;

const BASE_SPEED = 7.5;   // world units/s at power 0
const MAX_SPEED = 16.5;   // world units/s at power 1
const LAUNCH_ANGLE = (58 * Math.PI) / 180; // up vs forward split
const LATERAL_SPEED = 5.5;

export function buildCourt() {
  return {
    ballRest: { x: 0, y: 1.2, z: 6 },
    rim: { x: 0, y: 4.5, z: 0, radius: 0.45 },
    backboard: { z: -0.35, cx: 0, cy: 5.3, halfW: 1.8, halfH: 1.2 },
    floorY: 0,
    bounds: { x: 12, z: 14 },
  };
}

export function createBall(court) {
  const r = court.ballRest;
  return { x: r.x, y: r.y, z: r.z, vx: 0, vy: 0, vz: 0, spin: 0, state: "idle", scored: false };
}

export function computeShotVector(pull) {
  const dist = Math.hypot(pull.x, pull.y);
  if (dist < MIN_PULL) return null;
  const power = Math.min(dist, MAX_PULL) / MAX_PULL;
  const speed = BASE_SPEED + power * (MAX_SPEED - BASE_SPEED);
  const lateral = (Math.max(-MAX_PULL, Math.min(MAX_PULL, pull.x)) / MAX_PULL) * LATERAL_SPEED;
  return {
    vx: lateral,
    vy: speed * Math.sin(LAUNCH_ANGLE),
    vz: -speed * Math.cos(LAUNCH_ANGLE),
    power,
  };
}
```

- [ ] **Step 4: Run tests, verify they pass**

Run: `npx jest src/basketball/basketballEngine.test.js`
Expected: PASS (all describe blocks above).

- [ ] **Step 5: Commit**

```bash
git add src/basketball/basketballEngine.js src/basketball/basketballEngine.test.js && git commit -m "feat: 3D basketball engine — court, ball, shot vector" || echo "no git repo - skip commit"
```

---

## Task 3: Engine — collisions, scoring, preview, tick

**Files:**
- Modify: `src/basketball/basketballEngine.js`
- Modify: `src/basketball/basketballEngine.test.js`

- [ ] **Step 1: Add failing tests**

Append to `basketballEngine.test.js` (add the new names to the existing import at top of the file):

```js
import {
  previewPath,
  rimCollision,
  backboardCollision,
  tickBall,
} from "./basketballEngine";

describe("previewPath", () => {
  test("samples a downward-curving arc that starts at the launch point", () => {
    const c = buildCourt();
    const pts = previewPath(c.ballRest, { vx: 0, vy: 8, vz: -8 }, c, 20);
    expect(pts.length).toBeGreaterThan(2);
    expect(pts[0]).toMatchObject({ x: 0, z: 6 });
    // later sample is further toward hoop (smaller z)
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
    // ball sitting on the +x edge of the ring, moving toward center (−x)
    const ball = { x: c.rim.radius + BALL_RADIUS - 0.05, y: 4.5, z: 0, vx: -4, vy: -2, vz: 0 };
    const res = rimCollision(ball, c);
    expect(res).not.toBeNull();
    expect(res.vx).toBeGreaterThan(-4); // horizontal velocity damped/flipped outward
  });
});

describe("backboardCollision", () => {
  test("reflects forward velocity off the board", () => {
    const c = buildCourt();
    const ball = { x: 0, y: 5.3, z: c.backboard.z - 0.1, vx: 0, vy: 0, vz: -6 };
    const res = backboardCollision(ball, c);
    expect(res).not.toBeNull();
    expect(res.vz).toBeGreaterThan(0); // bounced back toward camera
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
```

- [ ] **Step 2: Run tests, verify the new ones fail**

Run: `npx jest src/basketball/basketballEngine.test.js`
Expected: FAIL — `previewPath`/`rimCollision`/`backboardCollision`/`tickBall` not exported.

- [ ] **Step 3: Append implementation to `basketballEngine.js`**

```js
const RIM_RESTITUTION = 0.55;
const RIM_TUBE = 0.05;
const BOARD_RESTITUTION = 0.6;

export function previewPath(start, vel, court, steps = 28) {
  const pts = [];
  let x = start.x, y = start.y, z = start.z;
  let vy = vel.vy;
  const dt = 0.05;
  for (let i = 0; i < steps; i += 1) {
    pts.push({ x, y, z });
    x += vel.vx * dt;
    y += vy * dt;
    z += vel.vz * dt;
    vy -= GRAVITY * dt;
    if (y - BALL_RADIUS <= court.floorY || z < -court.bounds.z) break;
  }
  return pts;
}

function reflect(vx, vy, vz, nx, ny, nz, e) {
  const dot = vx * nx + vy * ny + vz * nz;
  return {
    vx: vx - (1 + e) * dot * nx,
    vy: vy - (1 + e) * dot * ny,
    vz: vz - (1 + e) * dot * nz,
  };
}

export function rimCollision(ball, court) {
  const { rim } = court;
  const dx = ball.x - rim.x;
  const dz = ball.z - rim.z;
  const horiz = Math.hypot(dx, dz) || 1e-6;
  // nearest point on the ring (same y as rim)
  const nearX = rim.x + (dx / horiz) * rim.radius;
  const nearZ = rim.z + (dz / horiz) * rim.radius;
  const ox = ball.x - nearX;
  const oy = ball.y - rim.y;
  const oz = ball.z - nearZ;
  const d = Math.hypot(ox, oy, oz) || 1e-6;
  if (d >= BALL_RADIUS + RIM_TUBE) return null;
  const nx = ox / d, ny = oy / d, nz = oz / d;
  // only reflect if moving into the ring
  if (ball.vx * nx + ball.vy * ny + ball.vz * nz >= 0) return null;
  return reflect(ball.vx, ball.vy, ball.vz, nx, ny, nz, RIM_RESTITUTION);
}

export function backboardCollision(ball, court) {
  const { backboard: bb } = court;
  if (ball.vz >= 0) return null;
  if (ball.z - BALL_RADIUS > bb.z) return null;
  if (ball.z < bb.z - 0.5) return null; // already well past, ignore
  if (Math.abs(ball.x - bb.cx) > bb.halfW) return null;
  if (Math.abs(ball.y - bb.cy) > bb.halfH) return null;
  return { vx: ball.vx, vy: ball.vy, vz: -ball.vz * BOARD_RESTITUTION };
}

export function tickBall(ball, dt, court) {
  if (ball.state !== "flying" && ball.state !== "scored") {
    return { ball, scored: false, reset: false };
  }
  const prevY = ball.y;
  let next = {
    ...ball,
    x: ball.x + ball.vx * dt,
    y: ball.y + ball.vy * dt,
    z: ball.z + ball.vz * dt,
    vy: ball.vy - GRAVITY * dt,
    spin: (ball.spin ?? 0) + dt * 9,
  };

  if (!ball.scored && prevY >= court.rim.y && next.y < court.rim.y && next.vy < 0) {
    const dx = next.x - court.rim.x;
    const dz = next.z - court.rim.z;
    if (Math.hypot(dx, dz) < court.rim.radius - BALL_RADIUS * 0.3) {
      return { ball: { ...next, state: "scored", scored: true }, scored: true, reset: false };
    }
  }

  const bb = backboardCollision(next, court);
  if (bb) next = { ...next, ...bb };
  const rc = rimCollision(next, court);
  if (rc) next = { ...next, ...rc };

  const oob =
    next.y - BALL_RADIUS <= court.floorY ||
    Math.abs(next.x) > court.bounds.x ||
    Math.abs(next.z) > court.bounds.z;
  if (oob) {
    return { ball: createBall(court), scored: false, reset: true };
  }
  return { ball: next, scored: false, reset: false };
}
```

- [ ] **Step 4: Run tests, verify all pass**

Run: `npx jest src/basketball/basketballEngine.test.js`
Expected: PASS (all Task 2 + Task 3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/basketball/basketballEngine.js src/basketball/basketballEngine.test.js && git commit -m "feat: 3D basketball physics — rim/backboard collisions, scoring, tick" || echo "no git repo - skip commit"
```

---

## Task 4: three.js renderer (`BasketballScene.js`)

**Files:**
- Create: `src/basketball/BasketballScene.js`

No unit test (GL/visual) — verified by running the app in Task 6.

- [ ] **Step 1: Create the scene component**

```jsx
import React, { useRef } from "react";
import { GLView } from "expo-gl";
import { Renderer } from "expo-three";
import * as THREE from "three";
import { BALL_RADIUS } from "./basketballEngine";

// Imperative renderer. Parent gets a ref to { setBall, setPreview, setPull, court }
// and pushes transforms every animation frame. No game logic lives here.
const BasketballScene = React.forwardRef(function BasketballScene({ court, onReady }, ref) {
  const api = useRef({});

  const onContextCreate = (gl) => {
    const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
    const renderer = new Renderer({ gl });
    renderer.setSize(w, h);
    renderer.setClearColor(0x101826, 1);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x101826, 14, 30);

    const camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 100);
    camera.position.set(0, 5, 11);
    camera.lookAt(0, 3, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 0.65));
    const key = new THREE.DirectionalLight(0xffffff, 1.0);
    key.position.set(4, 10, 8);
    scene.add(key);

    // Floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.MeshStandardMaterial({ color: 0xc26b2c })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = court.floorY;
    scene.add(floor);

    // Backboard
    const bb = court.backboard;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(bb.halfW * 2, bb.halfH * 2, 0.1),
      new THREE.MeshStandardMaterial({ color: 0xffffff })
    );
    board.position.set(bb.cx, bb.cy, bb.z - 0.05);
    scene.add(board);

    // Rim
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(court.rim.radius, 0.05, 12, 32),
      new THREE.MeshStandardMaterial({ color: 0xff5722 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(court.rim.x, court.rim.y, court.rim.z);
    scene.add(rim);

    // Net (open cone of line segments)
    const netMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 });
    const netGroup = new THREE.Group();
    const segs = 12;
    for (let i = 0; i < segs; i += 1) {
      const a = (i / segs) * Math.PI * 2;
      const top = new THREE.Vector3(Math.cos(a) * court.rim.radius, 0, Math.sin(a) * court.rim.radius);
      const bot = new THREE.Vector3(Math.cos(a) * court.rim.radius * 0.6, -0.7, Math.sin(a) * court.rim.radius * 0.6);
      netGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([top, bot]), netMat));
    }
    netGroup.position.set(court.rim.x, court.rim.y, court.rim.z);
    scene.add(netGroup);

    // Ball
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_RADIUS, 24, 24),
      new THREE.MeshStandardMaterial({ color: 0xf08020, roughness: 0.8 })
    );
    ballMesh.position.copy(court.ballRest);
    scene.add(ballMesh);

    // Preview arc dots
    const previewGroup = new THREE.Group();
    scene.add(previewGroup);

    // Imperative API used by the session
    api.current.setBall = (b) => {
      ballMesh.position.set(b.x, b.y, b.z);
      ballMesh.rotation.x = b.spin ?? 0;
    };
    api.current.setPreview = (points) => {
      previewGroup.clear();
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      points.forEach((p, i) => {
        const dot = new THREE.Mesh(new THREE.SphereGeometry(i % 3 === 0 ? 0.06 : 0.04, 6, 6), mat);
        dot.position.set(p.x, p.y, p.z);
        previewGroup.add(dot);
      });
    };

    onReady?.(api.current);

    const render = () => {
      api.current._raf = requestAnimationFrame(render);
      renderer.render(scene, camera);
      gl.endFrameEXP();
    };
    render();
  };

  React.useImperativeHandle(ref, () => api.current);

  return <GLView style={{ flex: 1 }} onContextCreate={onContextCreate} />;
});

export default BasketballScene;
```

- [ ] **Step 2: Sanity check it parses**

Run: `node -e "require('@babel/core').transformFileSync('src/basketball/BasketballScene.js',{presets:['babel-preset-expo']}); console.log('parsed ok')"`
Expected: prints `parsed ok` (no syntax error).

- [ ] **Step 3: Commit**

```bash
git add src/basketball/BasketballScene.js && git commit -m "feat: three.js basketball scene renderer" || echo "no git repo - skip commit"
```

---

## Task 5: Rewrite `BasketballSession.js` (state + HUD + gesture)

**Files:**
- Modify (full rewrite): `src/basketball/BasketballSession.js`

Keep the same component signature `BasketballSession({ challenge, onClose, onFinish })`, the 60s clock, score HUD, intro/complete modals, power meter, hint, and existing styles. Replace the Skia canvas with `<BasketballScene>` and map screen-drag → `computeShotVector`. Project the 3D preview/ball through the engine; the scene draws them.

- [ ] **Step 1: Replace the file contents**

```jsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import BasketballScene from "./BasketballScene";
import {
  GAME_DURATION_SEC,
  buildCourt,
  createBall,
  computeShotVector,
  previewPath,
  tickBall,
} from "./basketballEngine";

const FONT_EXTRA = "PlusJakartaSans_800ExtraBold";
const FONT_BOLD = "PlusJakartaSans_700Bold";
const FONT_MEDIUM = "PlusJakartaSans_500Medium";

function haptic(type = "light") {
  if (Platform.OS === "web") return;
  if (type === "score") {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    return;
  }
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export default function BasketballSession({ challenge, onClose, onFinish }) {
  const court = useMemo(() => buildCourt(), []);

  const [phase, setPhase] = useState("intro");
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION_SEC);
  const [aimVector, setAimVector] = useState(null);

  const sceneRef = useRef(null);
  const ballRef = useRef(createBall(court));
  const phaseRef = useRef(phase);
  const scoreRef = useRef(0);
  const dragStartRef = useRef(null);
  const rafRef = useRef(null);
  const lastRef = useRef(0);
  const submittedRef = useRef(false);

  useEffect(() => { phaseRef.current = phase; }, [phase]);
  useEffect(() => { scoreRef.current = score; }, [score]);

  // countdown
  useEffect(() => {
    if (phase !== "playing") return undefined;
    const timer = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) { clearInterval(timer); setPhase("complete"); return 0; }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [phase]);

  // physics loop
  useEffect(() => {
    if (phase !== "playing") return undefined;
    const step = (now) => {
      if (!lastRef.current) lastRef.current = now;
      const dt = Math.min((now - lastRef.current) / 1000, 0.033);
      lastRef.current = now;
      const cur = ballRef.current;
      if (cur.state === "flying" || cur.state === "scored") {
        const res = tickBall(cur, dt, court);
        ballRef.current = res.ball;
        if (res.scored) {
          haptic("score");
          setScore((s) => s + 1);
          setTimeout(() => { ballRef.current = createBall(court); }, 350);
        }
      }
      sceneRef.current?.setBall?.(ballRef.current);
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); lastRef.current = 0; };
  }, [phase, court]);

  // submit
  useEffect(() => {
    if (phase !== "complete" || submittedRef.current) return undefined;
    submittedRef.current = true;
    const t = setTimeout(() => onFinish?.(scoreRef.current), 1600);
    return () => clearTimeout(t);
  }, [phase, onFinish]);

  const startGame = () => {
    submittedRef.current = false;
    setScore(0);
    setTimeLeft(GAME_DURATION_SEC);
    ballRef.current = createBall(court);
    setAimVector(null);
    setPhase("playing");
    haptic();
  };

  const launchShot = (vector) => {
    if (!vector || ballRef.current.state !== "idle") return;
    ballRef.current = { ...ballRef.current, vx: vector.vx, vy: vector.vy, vz: vector.vz, state: "flying" };
    haptic();
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () =>
          phaseRef.current === "playing" && ballRef.current.state === "idle",
        onMoveShouldSetPanResponder: () =>
          phaseRef.current === "playing" && ballRef.current.state === "idle",
        onPanResponderGrant: (evt) => {
          dragStartRef.current = { x: evt.nativeEvent.locationX, y: evt.nativeEvent.locationY };
          setAimVector(null);
        },
        onPanResponderMove: (evt) => {
          const s = dragStartRef.current;
          if (!s) return;
          const pull = { x: s.x - evt.nativeEvent.locationX, y: evt.nativeEvent.locationY - s.y };
          const v = computeShotVector(pull);
          setAimVector(v);
          sceneRef.current?.setPreview?.(v ? previewPath(court.ballRest, v, court) : []);
        },
        onPanResponderRelease: (evt) => {
          const s = dragStartRef.current;
          dragStartRef.current = null;
          setAimVector(null);
          sceneRef.current?.setPreview?.([]);
          if (!s) return;
          const pull = { x: s.x - evt.nativeEvent.locationX, y: evt.nativeEvent.locationY - s.y };
          launchShot(computeShotVector(pull));
        },
        onPanResponderTerminate: () => {
          dragStartRef.current = null;
          setAimVector(null);
          sceneRef.current?.setPreview?.([]);
        },
      }),
    [court]
  );

  const powerSegments = aimVector ? Math.round(aimVector.power * 8) : 0;
  const displayTime = phase === "playing" ? timeLeft : GAME_DURATION_SEC;

  return (
    <View style={styles.fill}>
      <View style={styles.courtWrap} {...(phase === "playing" ? panResponder.panHandlers : {})}>
        <BasketballScene
          court={court}
          onReady={(api) => { sceneRef.current = api; api.setBall(ballRef.current); }}
        />
      </View>

      <View style={styles.topBar} pointerEvents="box-none">
        <Pressable onPress={() => { haptic(); onClose?.(); }} style={styles.iconBtn} hitSlop={12}>
          <Ionicons name="close" size={22} color="#FFFFFF" />
        </Pressable>
        <View style={styles.topSpacer} />
        {phase === "playing" ? (
          <View style={styles.shotClock}><Text style={styles.shotClockText}>{displayTime}</Text></View>
        ) : null}
      </View>

      <View style={styles.hud} pointerEvents="none">
        <Text style={styles.scoreShadow}>{score}</Text>
        <Text style={styles.scoreHud}>{score}</Text>
      </View>

      {phase === "playing" && aimVector ? (
        <View style={styles.powerMeter} pointerEvents="none">
          {Array.from({ length: 8 }, (_, i) => (
            <View key={`seg-${i}`} style={[styles.powerSegment, i < powerSegments ? styles.powerSegmentOn : styles.powerSegmentOff]} />
          ))}
        </View>
      ) : null}

      {phase === "intro" ? (
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.modalEyebrow}>60 SECOND SHOOTOUT</Text>
            <Text style={styles.modalTitle}>Drag back. Release. Swish.</Text>
            <Text style={styles.modalBody}>Pull back from the ball to aim — the dotted arc shows your shot. Most baskets in 60 seconds wins the pot.</Text>
            <Pressable style={styles.primaryBtn} onPress={startGame}><Text style={styles.primaryBtnText}>Start shootout</Text></Pressable>
          </View>
        </View>
      ) : null}

      {phase === "playing" && ballRef.current.state === "idle" && !aimVector ? (
        <View style={styles.hintWrap} pointerEvents="none">
          <Text style={styles.hint}>Drag back to shoot</Text>
        </View>
      ) : null}

      {phase === "complete" ? (
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.modalEyebrow}>TIME&apos;S UP</Text>
            <Text style={styles.finalScore}>{score}</Text>
            <Text style={styles.finalLabel}>baskets</Text>
            <Text style={styles.modalBody}>Submitting your score…</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: "#101826" },
  courtWrap: { flex: 1 },
  topBar: { position: "absolute", top: 58, left: 20, right: 20, flexDirection: "row", alignItems: "center" },
  topSpacer: { flex: 1 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.35)", alignItems: "center", justifyContent: "center" },
  hud: { position: "absolute", top: 72, left: 0, right: 0, alignItems: "center", height: 88, justifyContent: "center" },
  scoreShadow: { position: "absolute", fontFamily: FONT_EXTRA, fontSize: 78, letterSpacing: -2, color: "#C62828", transform: [{ translateX: 5 }, { translateY: 6 }] },
  scoreHud: { fontFamily: FONT_EXTRA, fontSize: 78, letterSpacing: -2, color: "#FFFFFF" },
  shotClock: { alignItems: "center", justifyContent: "center", paddingHorizontal: 14, height: 40, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.35)" },
  shotClockText: { fontFamily: FONT_EXTRA, fontSize: 20, letterSpacing: 1, color: "#FF1744" },
  powerMeter: { position: "absolute", left: 18, top: "38%", width: 28, gap: 5 },
  powerSegment: { height: 14, borderRadius: 3, borderWidth: 2, borderColor: "rgba(255,255,255,0.85)" },
  powerSegmentOn: { backgroundColor: "#FFFFFF" },
  powerSegmentOff: { backgroundColor: "rgba(255,255,255,0.25)" },
  hintWrap: { position: "absolute", bottom: 48, left: 24, right: 24, alignItems: "center" },
  hint: { fontFamily: FONT_MEDIUM, fontSize: 13, color: "rgba(255,255,255,0.95)", backgroundColor: "rgba(0,0,0,0.42)", paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center", paddingHorizontal: 24 },
  modal: { width: "100%", maxWidth: 340, backgroundColor: "#FFFFFF", borderRadius: 28, padding: 24 },
  modalEyebrow: { fontFamily: FONT_BOLD, fontSize: 10, letterSpacing: 1.3, color: "#9E9E9E", marginBottom: 8 },
  modalTitle: { fontFamily: FONT_EXTRA, fontSize: 28, letterSpacing: -1, color: "#000000", marginBottom: 10 },
  modalBody: { fontFamily: FONT_MEDIUM, fontSize: 14, lineHeight: 21, color: "#666666", marginBottom: 22 },
  primaryBtn: { height: 54, borderRadius: 22, backgroundColor: "#000000", alignItems: "center", justifyContent: "center" },
  primaryBtnText: { fontFamily: FONT_BOLD, fontSize: 14, color: "#FFFFFF" },
  finalScore: { fontFamily: FONT_EXTRA, fontSize: 72, letterSpacing: -3, color: "#000000", textAlign: "center" },
  finalLabel: { fontFamily: FONT_BOLD, fontSize: 14, color: "#9E9E9E", textAlign: "center", marginBottom: 12 },
});
```

- [ ] **Step 2: Run the engine tests again (no regressions)**

Run: `npx jest src/basketball/basketballEngine.test.js`
Expected: PASS.

- [ ] **Step 3: Parse check the session**

Run: `node -e "require('@babel/core').transformFileSync('src/basketball/BasketballSession.js',{presets:['babel-preset-expo']}); console.log('parsed ok')"`
Expected: prints `parsed ok`.

- [ ] **Step 4: Commit**

```bash
git add src/basketball/BasketballSession.js && git commit -m "feat: wire 3D basketball session to three.js scene + engine" || echo "no git repo - skip commit"
```

---

## Task 6: Manual verification in the app

**Files:** none (run app)

- [ ] **Step 1: Build web bundle to catch import/resolve errors**

Run: `npx expo export --platform web`
Expected: completes without bundling errors referencing `three`, `expo-gl`, `expo-three`, or basketball files.

- [ ] **Step 2: Launch and play**

Run: `npx expo start` (open iOS/Android/web). Open a Basketball challenge.
Verify: 3D court renders; drag-back shows the dotted 3D arc + power meter; release shoots a ball that arcs in depth; ball bounces off rim/backboard; clean swishes increment the score; misses fall and reset; 60s clock ends and submits the score (`onFinish`).

- [ ] **Step 3: Final commit (if anything was tuned)**

```bash
git add -A && git commit -m "chore: 3D basketball verified in app" || echo "nothing to commit"
```

---

## Self-review notes

- **Spec coverage:** rendering approach (Task 1, 4), pure engine (Task 2–3), scene renderer (Task 4), session glue + preserved contract (Task 5), controls w/ preview + power (Task 5), tests (Task 2–3), manual verify (Task 6). All spec sections covered.
- **No placeholders:** every code step contains full code; every run step has expected output.
- **Type consistency:** ball shape `{x,y,z,vx,vy,vz,spin,state,scored}`, court shape, and `computeShotVector` returning `{vx,vy,vz,power}` are used identically across engine, scene, and session. Scene API names `setBall`/`setPreview` match the session's `sceneRef.current?.setBall/setPreview` calls.
- **Note:** this directory is not a git repo, so commit steps fall back to a no-op echo; that is expected.
