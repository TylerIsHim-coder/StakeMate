import {
  centerCropRect,
  hasTrackableArms,
  hasFullArmature,
  mapModelKeypointsToFrame,
  mapFrameNormToViewNorm,
  orientKeypointsForView,
  viewFrameDimensions,
  getPoseGuidance,
  preparePoseForDisplay,
} from "./poseMapping";
import { KP } from "./repCounter";

function emptyKeypoints() {
  return Array.from({ length: 17 }, () => ({ x: 0.5, y: 0.5, score: 0 }));
}

test("centerCropRect matches resize-plugin portrait crop", () => {
  expect(centerCropRect(1080, 1920)).toEqual({
    x: 0,
    y: 420,
    width: 1080,
    height: 1080,
  });
});

test("mapModelKeypointsToFrame applies crop and 90deg unrotate", () => {
  const kp = emptyKeypoints();
  kp[0] = { x: 0, y: 0, score: 1 };
  const mapped = mapModelKeypointsToFrame(kp, 1080, 1920, "90deg", false);
  expect(mapped[0].score).toBe(1);
  expect(mapped[0].x).toBeGreaterThanOrEqual(0);
  expect(mapped[0].x).toBeLessThanOrEqual(1);
});

test("hasTrackableArms needs shoulder, elbow, and wrist", () => {
  const kp = emptyKeypoints();
  kp[KP.rightShoulder] = { x: 0.6, y: 0.4, score: 0.9 };
  kp[KP.rightElbow] = { x: 0.65, y: 0.55, score: 0.85 };
  kp[KP.rightWrist] = { x: 0.7, y: 0.7, score: 0.8 };
  expect(hasTrackableArms(kp, 0.3)).toBe(true);
});

test("mapFrameNormToViewNorm is identity when frame matches view aspect", () => {
  const mapped = mapFrameNormToViewNorm(0.5, 0.5, 390, 844, 390, 844);
  expect(mapped.x).toBeCloseTo(0.5, 5);
  expect(mapped.y).toBeCloseTo(0.5, 5);
});

test("orientKeypointsForView rotates 90deg into portrait space", () => {
  const kp = emptyKeypoints();
  kp[0] = { x: 0, y: 0, score: 1 };
  const out = orientKeypointsForView(kp, "90deg");
  expect(out[0].x).toBeCloseTo(0, 5);
  expect(out[0].y).toBeCloseTo(1, 5);
});

test("viewFrameDimensions swaps on 90deg rotation", () => {
  expect(viewFrameDimensions(1920, 1080, "90deg")).toEqual({ width: 1080, height: 1920 });
});

test("getPoseGuidance detects too-close face-only framing", () => {
  const kp = emptyKeypoints();
  kp[KP.nose] = { x: 0.5, y: 0.5, score: 0.9 };
  expect(getPoseGuidance(kp, 0.2).state).toBe("too_close");
});

test("hasFullArmature needs 5 of 6 arm joints by default", () => {
  const kp = emptyKeypoints();
  kp[KP.rightShoulder] = { x: 0.6, y: 0.4, score: 0.9 };
  kp[KP.rightElbow] = { x: 0.65, y: 0.55, score: 0.85 };
  kp[KP.rightWrist] = { x: 0.7, y: 0.7, score: 0.8 };
  kp[KP.leftShoulder] = { x: 0.4, y: 0.4, score: 0.9 };
  kp[KP.leftElbow] = { x: 0.35, y: 0.55, score: 0.85 };
  expect(hasFullArmature(kp, 0.2, 5)).toBe(true);
  expect(hasFullArmature(kp, 0.2, 6)).toBe(false);

  kp[KP.leftWrist] = { x: 0.3, y: 0.7, score: 0.8 };
  expect(hasFullArmature(kp, 0.2, 6)).toBe(true);
});

test("getPoseGuidance is ready when a full arm chain is trackable", () => {
  const kp = emptyKeypoints();
  kp[KP.rightShoulder] = { x: 0.6, y: 0.4, score: 0.9 };
  kp[KP.rightElbow] = { x: 0.65, y: 0.55, score: 0.85 };
  kp[KP.rightWrist] = { x: 0.7, y: 0.7, score: 0.8 };
  expect(getPoseGuidance(kp, 0.2).state).toBe("ready");
});

test("preparePoseForDisplay zeroes low-confidence joints", () => {
  const kp = emptyKeypoints();
  kp[KP.leftShoulder] = { x: 0.3, y: 0.4, score: 0.9 };
  const result = preparePoseForDisplay(kp, 1080, 1920, "0deg", false, 0.3);
  expect(result[KP.leftShoulder].score).toBeGreaterThan(0);
  expect(result[0].score).toBe(0);
});
