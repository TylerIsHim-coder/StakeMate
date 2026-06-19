// Push-up rep counting. Pure logic, no React Native imports, fully unit-testable.
//
// Input is a MoveNet SinglePose keypoint array (17 joints in COCO order, each
// `{ x, y, score }`). We derive the elbow angle and run a small hysteresis state
// machine: a rep is counted on each DOWN -> UP transition.

import { angleAtJoint } from "./angles";

// MoveNet / COCO keypoint indices.
export const KP = {
  nose: 0,
  leftEye: 1,
  rightEye: 2,
  leftEar: 3,
  rightEar: 4,
  leftShoulder: 5,
  rightShoulder: 6,
  leftElbow: 7,
  rightElbow: 8,
  leftWrist: 9,
  rightWrist: 10,
  leftHip: 11,
  rightHip: 12,
  leftKnee: 13,
  rightKnee: 14,
  leftAnkle: 15,
  rightAnkle: 16,
};

export const DEFAULTS = {
  downThreshold: 95, // elbow angle (deg) below this = bottom of a push-up
  upThreshold: 155, // elbow angle (deg) above this = arms extended
  minConfidence: 0.3, // per-joint score required to trust an arm
  minRepIntervalMs: 300, // reject reps faster than this (jitter / cheating)
};

const ARMS = [
  [KP.leftShoulder, KP.leftElbow, KP.leftWrist],
  [KP.rightShoulder, KP.rightElbow, KP.rightWrist],
];

// Average elbow angle across whichever arms clear the confidence threshold.
// Returns { angle: NaN, confidence: 0 } when no arm is usable.
export function elbowAngleFromKeypoints(keypoints, minConfidence = DEFAULTS.minConfidence) {
  const angles = [];
  const scores = [];

  for (const [s, e, w] of ARMS) {
    const shoulder = keypoints[s];
    const elbow = keypoints[e];
    const wrist = keypoints[w];
    if (!shoulder || !elbow || !wrist) continue;

    const armConfidence = Math.min(shoulder.score, elbow.score, wrist.score);
    if (armConfidence < minConfidence) continue;

    const angle = angleAtJoint(shoulder, elbow, wrist);
    if (Number.isNaN(angle)) continue;

    angles.push(angle);
    scores.push(armConfidence);
  }

  if (angles.length === 0) return { angle: NaN, confidence: 0 };

  const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
  return { angle: mean(angles), confidence: mean(scores) };
}

export function createRepCounter(opts = {}) {
  const cfg = { ...DEFAULTS, ...opts };

  let count = 0;
  let phase = "UP"; // "UP" (arms extended) or "DOWN" (at the bottom)
  let lastRepTime = -Infinity;

  function snapshot(angle) {
    return { count, phase, angle };
  }

  // Drive the state machine from a single angle reading.
  function feed(angle, confidence, t) {
    if (Number.isNaN(angle) || confidence < cfg.minConfidence) {
      return snapshot(angle);
    }

    if (phase === "UP" && angle < cfg.downThreshold) {
      phase = "DOWN";
    } else if (phase === "DOWN" && angle > cfg.upThreshold) {
      if (t - lastRepTime >= cfg.minRepIntervalMs) {
        count += 1;
        lastRepTime = t;
      }
      phase = "UP";
    }

    return snapshot(angle);
  }

  // Drive the state machine directly from a keypoint frame.
  function update(keypoints, t) {
    const { angle, confidence } = elbowAngleFromKeypoints(keypoints, cfg.minConfidence);
    return feed(angle, confidence, t);
  }

  function reset() {
    count = 0;
    phase = "UP";
    lastRepTime = -Infinity;
  }

  return {
    feed,
    update,
    reset,
    get count() {
      return count;
    },
    get phase() {
      return phase;
    },
  };
}
