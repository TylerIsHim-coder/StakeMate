import { enrichTorsoForDisplay, createStableArmature } from "./poseDisplay";
import { KP } from "./repCounter";

function emptyKeypoints() {
  return Array.from({ length: 17 }, () => ({ x: 0.5, y: 0.5, score: 0 }));
}

test("enrichTorsoForDisplay fills hips below shoulders", () => {
  const kp = emptyKeypoints();
  kp[KP.leftShoulder] = { x: 0.35, y: 0.4, score: 0.9 };
  kp[KP.rightShoulder] = { x: 0.65, y: 0.4, score: 0.9 };

  const out = enrichTorsoForDisplay(kp);
  expect(out[KP.leftHip].score).toBeGreaterThan(0);
  expect(out[KP.leftHip].y).toBeGreaterThan(out[KP.leftShoulder].y);
  expect(out[KP.nose].score).toBeGreaterThan(0);
});

test("stable armature ignores sudden jumps until consensus", () => {
  const stable = createStableArmature({ consensusFrames: 3, consensusThreshold: 0.05 });
  const a = emptyKeypoints();
  a[KP.leftShoulder] = { x: 0.4, y: 0.4, score: 1 };
  a[KP.rightShoulder] = { x: 0.6, y: 0.4, score: 1 };
  a[KP.leftElbow] = { x: 0.35, y: 0.55, score: 1 };
  a[KP.rightElbow] = { x: 0.65, y: 0.55, score: 1 };
  a[KP.leftWrist] = { x: 0.3, y: 0.7, score: 1 };
  a[KP.rightWrist] = { x: 0.7, y: 0.7, score: 1 };

  stable.update(a);
  stable.update(a);
  const held = stable.update(a);

  const spike = JSON.parse(JSON.stringify(a));
  spike[KP.leftShoulder] = { x: 0.9, y: 0.9, score: 1 };
  const afterSpike = stable.update(spike);
  expect(afterSpike[KP.leftShoulder].x).toBeCloseTo(held[KP.leftShoulder].x, 5);
});
