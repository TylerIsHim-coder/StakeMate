// Pure decoding of the MoveNet SinglePose output tensor. No native imports so it
// stays unit-testable.
//
// The model emits a flat [1, 1, 17, 3] tensor: 17 joints, each as (y, x, score)
// normalized to [0, 1]. We convert it to an array of { x, y, score } in the same
// COCO joint order the rest of the pipeline expects.

export const NUM_KEYPOINTS = 17;

export function parseKeypoints(flat) {
  const keypoints = new Array(NUM_KEYPOINTS);
  for (let i = 0; i < NUM_KEYPOINTS; i += 1) {
    const base = i * 3;
    keypoints[i] = {
      x: flat[base + 1],
      y: flat[base],
      score: flat[base + 2],
    };
  }
  return keypoints;
}
