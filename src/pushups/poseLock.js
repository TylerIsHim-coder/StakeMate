// Hysteresis lock — "in position" when rep counting would actually work.

import { isReadyToCount } from "./poseMapping";

export const LOCK_DEFAULTS = {
  minScore: 0.2,
  lockFrames: 8,
  unlockFrames: 12,
};

export function hasArmaturePose(keypoints, minScore = LOCK_DEFAULTS.minScore) {
  return isReadyToCount(keypoints, minScore);
}

/** @deprecated use hasArmaturePose */
export const hasFullBodyPose = hasArmaturePose;

export function createBodyLock(opts = {}) {
  const cfg = { ...LOCK_DEFAULTS, ...opts };
  let locked = false;
  let goodStreak = 0;
  let badStreak = 0;

  return {
    update(keypoints) {
      const ready = isReadyToCount(keypoints, cfg.minScore);
      if (ready) {
        goodStreak += 1;
        badStreak = 0;
        if (!locked && goodStreak >= cfg.lockFrames) {
          locked = true;
        }
      } else {
        badStreak += 1;
        goodStreak = 0;
        if (locked && badStreak >= cfg.unlockFrames) {
          locked = false;
        }
      }
      return locked;
    },
    reset() {
      locked = false;
      goodStreak = 0;
      badStreak = 0;
    },
    get locked() {
      return locked;
    },
  };
}
