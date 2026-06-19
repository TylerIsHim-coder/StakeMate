// Display-only pose pipeline: torso enrichment + Base44-style stability buffer.

import { KP } from "./repCounter";
import { ARMATURE_JOINTS } from "./poseSmooth";

const HIP_DRAW_MIN = 0.15;

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Fill in hips/head when MoveNet loses them during push-ups (profile view). */
export function enrichTorsoForDisplay(keypoints) {
  const out = keypoints.map((k) => ({ ...k }));
  const ls = out[KP.leftShoulder];
  const rs = out[KP.rightShoulder];
  if ((ls?.score ?? 0) < 0.15 || (rs?.score ?? 0) < 0.15) return out;

  const span = Math.hypot(rs.x - ls.x, rs.y - ls.y) || 0.12;
  const drop = span * 0.9;

  const fillJoint = (idx, anchor, dx, dy) => {
    const cur = out[idx];
    if ((cur?.score ?? 0) >= HIP_DRAW_MIN) return;
    out[idx] = {
      x: anchor.x + dx,
      y: anchor.y + dy,
      score: Math.min(anchor.score * 0.85, 0.42),
    };
  };

  fillJoint(KP.leftHip, ls, 0, drop);
  fillJoint(KP.rightHip, rs, 0, drop);

  const nose = out[KP.nose];
  if ((nose?.score ?? 0) < 0.15) {
    out[KP.nose] = {
      x: (ls.x + rs.x) / 2,
      y: Math.min(ls.y, rs.y) - span * 0.4,
      score: Math.min(ls.score, rs.score, 0.38),
    };
  }

  return out;
}

function maxJointDelta(a, b, indices) {
  let max = 0;
  for (const i of indices) {
    max = Math.max(max, dist(a[i], b[i]));
  }
  return max;
}

export const STABLE_ARMATURE_DEFAULTS = {
  alpha: 0.1,
  maxJump: 0.028,
  holdDecay: 0.92,
  consensusFrames: 6,
  consensusThreshold: 0.032,
};

const DISPLAY_JOINTS = [...ARMATURE_JOINTS, KP.nose];

/** Heavy smoother with N-frame consensus gate (like Base44 gesture buffer). */
export function createStableArmature(opts = {}) {
  const cfg = { ...STABLE_ARMATURE_DEFAULTS, ...opts };
  let smoothed = null;
  let lastRaw = null;
  let rawStreak = 0;

  return {
    update(keypoints) {
      if (!keypoints) {
        smoothed = null;
        lastRaw = null;
        rawStreak = 0;
        return null;
      }

      const enriched = enrichTorsoForDisplay(keypoints);

      if (!lastRaw) {
        lastRaw = enriched;
        rawStreak = 1;
      } else {
        const delta = maxJointDelta(enriched, lastRaw, ARMATURE_JOINTS);
        rawStreak = delta <= cfg.consensusThreshold ? rawStreak + 1 : 1;
        lastRaw = enriched;
      }

      if (!smoothed) {
        smoothed = enriched.map((k) => ({ ...k }));
        return smoothed;
      }

      if (rawStreak < cfg.consensusFrames) {
        return smoothed;
      }

      smoothed = enriched.map((kp, i) => {
        const prev = smoothed[i];
        if (!DISPLAY_JOINTS.includes(i)) {
          return { x: kp.x, y: kp.y, score: kp.score };
        }

        if ((kp.score ?? 0) < 0.12) {
          return {
            x: prev.x,
            y: prev.y,
            score: Math.max(0, prev.score * cfg.holdDecay),
          };
        }

        if (dist(kp, prev) > cfg.maxJump) {
          return {
            x: prev.x,
            y: prev.y,
            score: Math.max(0, prev.score * cfg.holdDecay),
          };
        }

        return {
          x: cfg.alpha * kp.x + (1 - cfg.alpha) * prev.x,
          y: cfg.alpha * kp.y + (1 - cfg.alpha) * prev.y,
          score: Math.max(kp.score, prev.score * cfg.holdDecay),
        };
      });

      return smoothed;
    },
    reset() {
      smoothed = null;
      lastRaw = null;
      rawStreak = 0;
    },
  };
}
