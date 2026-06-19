import { createBodyLock, hasArmaturePose } from "./poseLock";
import { KP } from "./repCounter";

function trackableArmKeypoints() {
  const kp = Array.from({ length: 17 }, () => ({ x: 0.5, y: 0.5, score: 0 }));
  kp[KP.rightShoulder] = { x: 0.6, y: 0.4, score: 0.9 };
  kp[KP.rightElbow] = { x: 0.65, y: 0.55, score: 0.85 };
  kp[KP.rightWrist] = { x: 0.7, y: 0.7, score: 0.8 };
  return kp;
}

test("hasArmaturePose requires a full shoulder-elbow-wrist chain", () => {
  expect(hasArmaturePose(trackableArmKeypoints())).toBe(true);

  const kp = trackableArmKeypoints();
  kp[KP.rightWrist].score = 0.1;
  expect(hasArmaturePose(kp)).toBe(false);
});

test("body lock waits for consecutive trackable frames", () => {
  const lock = createBodyLock({ lockFrames: 2, unlockFrames: 2 });
  const kp = trackableArmKeypoints();

  expect(lock.update(kp)).toBe(false);
  expect(lock.update(kp)).toBe(true);
  expect(lock.locked).toBe(true);
});

test("body lock hides again after consecutive bad frames", () => {
  const lock = createBodyLock({ lockFrames: 1, unlockFrames: 2 });
  const kp = trackableArmKeypoints();
  const bad = Array.from({ length: 17 }, () => ({ x: 0, y: 0, score: 0 }));

  lock.update(kp);
  expect(lock.locked).toBe(true);
  lock.update(bad);
  expect(lock.locked).toBe(true);
  lock.update(bad);
  expect(lock.locked).toBe(false);
});

test("reset clears lock state", () => {
  const lock = createBodyLock({ lockFrames: 1 });
  lock.update(trackableArmKeypoints());
  lock.reset();
  expect(lock.locked).toBe(false);
});
