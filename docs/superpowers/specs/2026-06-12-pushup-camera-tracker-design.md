# Push-up Camera Tracker — Design Spec

**Date:** 2026-06-12
**Status:** Approved (design)
**Project:** notch (Expo SDK 53 / React Native 0.79, managed → dev build)

## Summary

Add a camera-based push-up counter to the app. The user props their phone on the
floor, a live camera feed shows a cyan skeleton ("armature") tracking their body,
and the app counts each push-up in real time. The counted reps feed into the
existing **"Most push-ups in 12 hours"** challenge, adding to the user's score
(`mine`) for that challenge.

## Decisions (locked)

- **Target platform:** Real iPhone via an Expo **dev build** (not Expo Go).
- **Scope:** Wired into the push-up challenge — finishing a session adds reps to
  the challenge's `mine` value. (Not standalone-only; not full history log in v1.)
- **Pose engine:** MoveNet SinglePose Lightning (TensorFlow Lite) via
  `react-native-fast-tflite`. All counting logic stays in JS/TS; no custom native
  Swift.
- **Camera:** Front camera by default (user can see themselves), with a flip toggle.
- **Entry point:** Only from an existing push-up challenge's detail screen
  (shown when `type === "Push-ups"`). No standalone practice button in v1.

## User Flow

1. From an active **Push-ups** challenge detail screen, tap **"Start push-up session"**.
2. Full-screen camera opens (front camera). A hint prompts the user to get their
   whole body in frame.
3. 3-2-1 countdown, then tracking begins.
4. As the user does push-ups, a cyan skeleton overlays their body and a large rep
   counter increments once per valid rep.
5. Tap **Finish** → a short summary shows reps this session → confirm.
6. Reps are added to that challenge's `mine` score; user returns to the challenge.

## Build / Dependency Changes

This feature converts the project from an Expo Go app into a **dev build**.

New dependencies:
- `react-native-vision-camera` — camera feed + frame processor.
- `react-native-worklets-core` — frame processor worklets.
- `react-native-fast-tflite` — runs the MoveNet `.tflite` model.
- `vision-camera-resize-plugin` — converts each camera frame to the model's input
  (192×192 RGB tensor).
- `@shopify/react-native-skia` — draws the skeleton overlay at high framerate.
- `react-native-reanimated` — shared values to sync keypoints to the overlay.
- `expo-dev-client` — dev build runtime.

Assets:
- Bundle **MoveNet SinglePose Lightning** `.tflite` (~3 MB) as a Metro/expo asset.

Config:
- `app.json`: add VisionCamera config plugin + camera permission text
  (`NSCameraUsageDescription`).

Build steps:
- `npx expo prebuild` to generate the native `ios/` project, then build to the
  iPhone via Xcode (free Apple ID provisioning works) **or**
  `eas build --profile development`. First build is slow; subsequent JS changes
  hot-reload normally.

## Architecture

New, isolated module so `App.js` does not grow further:

```
src/pushups/
  PushupSession.js   – camera screen: camera + overlay + counter UI + controls
  poseModel.js       – loads MoveNet, runs inference on a frame → 17 keypoints
  skeleton.js        – Skia overlay component: draws joints + bones from keypoints
  angles.js          – pure geometry helpers (joint angle math)        [unit-tested]
  repCounter.js      – pure state machine: keypoints → rep count        [unit-tested]
```

`App.js` changes (minimal):
- Add a **"Start push-up session"** button on the push-up challenge detail screen.
- Add an `onFinish(challengeId, reps)` handler that maps over `challenges` and adds
  `reps` to the matching challenge's `mine` (and updates trend/progress).

### Data flow

1. VisionCamera frame processor (worklet thread) receives each frame.
2. `vision-camera-resize-plugin` resizes/converts the frame to a 192×192 RGB tensor.
3. `poseModel` runs MoveNet → 17 keypoints `{x, y, score}`.
4. Keypoints are written to a Reanimated **shared value** → `skeleton.js` draws the
   overlay on the worklet thread (smooth, ~30fps).
5. Keypoints are also passed to the JS thread (`runOnJS`) and fed to `repCounter`,
   which can run at a lower rate (10–15fps is plenty) and holds the count state.

## Rep-Counting Logic (testable core)

Input: per-frame array of 17 MoveNet keypoints `{x, y, score}` (COCO order).

Algorithm:
- Compute **elbow angle** for each arm = angle at the elbow between
  (shoulder→elbow) and (wrist→elbow) vectors. Use only arms whose shoulder, elbow,
  and wrist confidence each exceed `MIN_JOINT_CONFIDENCE` (~0.3). Average the
  available arms.
- Apply light smoothing (small moving average) on the angle to reduce jitter.
- State machine, starting in **UP**:
  - `UP` and `angle < DOWN_THRESHOLD` (~95°) → transition to **DOWN**.
  - `DOWN` and `angle > UP_THRESHOLD` (~155°) → increment count, transition to **UP**.
- Guards:
  - Ignore frames with no confidently-detected arm.
  - Enforce a minimum time between counted reps (~300 ms) to prevent double counts.
  - Require a person to be in frame (enough total keypoints above confidence).

Output per update: `{ count, phase: "UP" | "DOWN", angle, confidence }`.

Tunable constants live at the top of `repCounter.js` so thresholds can be adjusted
after on-device testing.

## Challenge Integration

- Entry button appears only when viewing a challenge with `type === "Push-ups"`.
- On **Finish**, `setChallenges` maps by `id` and adds the session's rep count to
  that challenge's `mine`. Trend/progress fields update accordingly.
- Navigation returns to the challenge detail showing the updated score.

## Screen Design (`PushupSession.js`)

- Full-screen **front camera**, with a flip toggle (front/back).
- **Cyan skeleton** overlay: dots at joints, lines for bones (matches reference).
- Large rep counter rendered in the **Anton display font** (`font.display`) for a
  video-game feel, consistent with the "VS" badge.
- Subtle down/up **phase ring** that fills as the user descends.
- "Get your full body in frame" positioning hint until a confident pose is detected.
- Top bar: **X** (close) + camera flip + challenge name.
- Bottom controls: **Start** (triggers 3-2-1 countdown) → **Pause** → **Finish**.
- Finish summary: reps this session + **Add to challenge** confirm.

## Testing Strategy

- **Unit tests** (add `jest-expo` preset + jest):
  - `angles.js`: angle math correctness (known triangles, edge cases, degenerate
    vectors).
  - `repCounter.js`: feed synthetic/recorded keypoint sequences — clean reps,
    half-reps (should not count), jitter around thresholds, confidence dropout,
    rapid reps (timing guard) — and assert exact counts and phase transitions.
- **Manual on-device**: camera feed, overlay alignment to the body, counting
  accuracy, and performance. Throttle inference to every Nth frame if needed.

## Risks / Notes

- Requires a real device + Xcode build (user is on macOS — feasible). First dev
  build is a real setup step; Expo Go no longer used for this feature.
- Accuracy depends on lighting and the whole body being in frame; positioning hint
  mitigates this.
- Performance may need tuning (skip frames for inference while keeping the overlay
  smooth).
- The feature is quarantined in `src/pushups/` plus a few `app.json` lines, so the
  rest of the single-file app is unaffected.

## Out of Scope (v1)

- Session history / log across the 12-hour window.
- Standalone practice mode unconnected to a challenge.
- Android (design is cross-platform-friendly but only iPhone is targeted now).
- Anti-cheat / form validation beyond basic elbow-angle + confidence gating.
