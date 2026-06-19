// Stabilize the push-up armature — both arms, outlier rejection, heavy smoothing.

import { KP } from "./repCounter";

export const ARMATURE_JOINTS = [
  KP.leftShoulder,
  KP.rightShoulder,
  KP.leftElbow,
  KP.rightElbow,
  KP.leftWrist,
  KP.rightWrist,
  KP.leftHip,
  KP.rightHip,
];

export const STABILIZER_DEFAULTS = {
  alpha: 0.16,
  maxJump: 0.06,
  holdDecay: 0.97,
};

function dist(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function createArmatureStabilizer(opts = {}) {
  const cfg = { ...STABILIZER_DEFAULTS, ...opts };
  let prev = null;

  return {
    update(keypoints) {
      if (!keypoints) {
        prev = null;
        return null;
      }

      if (!prev) {
        prev = keypoints.map((kp) => ({ x: kp.x, y: kp.y, score: kp.score }));
        return prev;
      }

      prev = keypoints.map((kp, i) => {
        const p = prev[i];
        if (!ARMATURE_JOINTS.includes(i)) {
          return { x: kp.x, y: kp.y, score: kp.score };
        }

        if ((kp.score ?? 0) < 0.25) {
          return {
            x: p.x,
            y: p.y,
            score: Math.max(0, p.score * cfg.holdDecay),
          };
        }

        const jump = dist(kp, p);
        if (jump > cfg.maxJump) {
          return { x: p.x, y: p.y, score: Math.max(p.score * cfg.holdDecay, kp.score) };
        }

        return {
          x: cfg.alpha * kp.x + (1 - cfg.alpha) * p.x,
          y: cfg.alpha * kp.y + (1 - cfg.alpha) * p.y,
          score: Math.max(kp.score, p.score * cfg.holdDecay),
        };
      });

      return prev;
    },
    reset() {
      prev = null;
    },
  };
}

/** @deprecated use createArmatureStabilizer */
export const createPoseSmoother = createArmatureStabilizer;
