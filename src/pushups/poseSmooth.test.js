import { createArmatureStabilizer, ARMATURE_JOINTS } from "./poseSmooth";
import { KP } from "./repCounter";

function emptyKeypoints() {
  return Array.from({ length: 17 }, () => ({ x: 0.5, y: 0.5, score: 0 }));
}

test("stabilizer heavily smooths arm joints", () => {
  const stabilizer = createArmatureStabilizer({ alpha: 0.5, maxJump: 0.5 });
  const a = emptyKeypoints();
  a[KP.leftShoulder] = { x: 0.4, y: 0.4, score: 1 };
  const b = emptyKeypoints();
  b[KP.leftShoulder] = { x: 0.6, y: 0.6, score: 1 };

  stabilizer.update(a);
  const mid = stabilizer.update(b);
  expect(mid[KP.leftShoulder].x).toBeCloseTo(0.5);
});

test("stabilizer rejects outlier jumps on arm joints", () => {
  const stabilizer = createArmatureStabilizer({ alpha: 0.5, maxJump: 0.05 });
  const a = emptyKeypoints();
  a[KP.rightElbow] = { x: 0.4, y: 0.5, score: 1 };
  const b = emptyKeypoints();
  b[KP.rightElbow] = { x: 0.9, y: 0.9, score: 1 };

  stabilizer.update(a);
  const held = stabilizer.update(b);
  expect(held[KP.rightElbow].x).toBe(0.4);
  expect(held[KP.rightElbow].y).toBe(0.5);
});

test("reset clears stabilizer state", () => {
  const stabilizer = createArmatureStabilizer();
  stabilizer.update(emptyKeypoints());
  stabilizer.reset();
  const next = stabilizer.update(emptyKeypoints());
  expect(next).not.toBeNull();
});

test("ARMATURE_JOINTS covers both arms and hips", () => {
  expect(ARMATURE_JOINTS).toEqual([5, 6, 7, 8, 9, 10, 11, 12]);
});
