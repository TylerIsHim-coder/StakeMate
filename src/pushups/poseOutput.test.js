import { parseKeypoints } from "./poseOutput";

// MoveNet SinglePose output is a flat [1,1,17,3] tensor: for each of 17 joints,
// three numbers in the order (y, x, score), all normalized to [0, 1].
test("maps the flat (y, x, score) tensor into 17 {x, y, score} keypoints", () => {
  const flat = new Array(51).fill(0);
  // joint 0
  flat[0] = 0.1; // y
  flat[1] = 0.2; // x
  flat[2] = 0.9; // score
  // joint 16 (last)
  flat[48] = 0.7; // y
  flat[49] = 0.8; // x
  flat[50] = 0.5; // score

  const kp = parseKeypoints(flat);

  expect(kp).toHaveLength(17);
  expect(kp[0]).toEqual({ x: 0.2, y: 0.1, score: 0.9 });
  expect(kp[16]).toEqual({ x: 0.8, y: 0.7, score: 0.5 });
});

test("accepts typed arrays (Float32Array) from the native model", () => {
  const flat = new Float32Array(51);
  flat[3] = 0.4; // joint 1 y
  flat[4] = 0.6; // joint 1 x
  flat[5] = 0.8; // joint 1 score
  const kp = parseKeypoints(flat);
  // Float32Array stores reduced-precision values, so compare with tolerance.
  expect(kp[1].x).toBeCloseTo(0.6);
  expect(kp[1].y).toBeCloseTo(0.4);
  expect(kp[1].score).toBeCloseTo(0.8);
});
