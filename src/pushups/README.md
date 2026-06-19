# Push-up camera tracker

Camera-based push-up counter. A MoveNet pose model finds your joints, a cyan
skeleton is drawn over the live camera, and a state machine counts a rep on each
down→up elbow cycle. Finishing a session adds the reps to the active
"Most push-ups in 12 hours" challenge.

## Files

| File | Runs where | Tested |
|------|-----------|--------|
| `angles.js` | pure JS | ✅ unit |
| `repCounter.js` | pure JS (counting brain) | ✅ unit |
| `poseOutput.js` | pure JS (tensor decode) | ✅ unit |
| `poseModel.js` | native (loads MoveNet) | manual |
| `skeleton.js` | native (Skia overlay) | manual |
| `PushupSession.js` | native (camera screen) | manual on device |
| `PushupSession.web.js` | web stub (no camera) | — |
| `assets/movenet-lightning.tflite` | bundled model (~2.9 MB) | — |

## Running it (real iPhone — required)

This feature uses native modules, so **Expo Go will not work**. Build a dev client:

```bash
# 1. generate native projects
npx expo prebuild --clean

# 2a. build + run on a connected iPhone via Xcode toolchain
npx expo run:ios --device

#    ...or 2b. cloud build a dev client
#    npx eas build --profile development --platform ios
```

Then launch the dev client and Metro:

```bash
npx expo start --dev-client
```

Open a **Push-ups** challenge → **Start push-up session** → prop the phone on the
floor → Start. The iOS Simulator has no camera, so test on a physical device.

## Tuning

Counting thresholds live at the top of `repCounter.js` (`DEFAULTS`):

- `downThreshold` / `upThreshold` — elbow angles for the bottom / top of a rep.
- `minConfidence` — per-joint score required to trust an arm.
- `minRepIntervalMs` — rejects reps faster than this (anti-jitter / anti-cheat).

If counting is jumpy on-device, adjust these and re-run `npx jest src/pushups`.

## Tests

```bash
npx jest src/pushups
```
