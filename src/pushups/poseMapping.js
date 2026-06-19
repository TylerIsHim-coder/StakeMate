// Map MoveNet keypoints from model space back onto the camera preview.

import { KP } from "./repCounter";

// Match vision-camera-resize-plugin default center crop before scale.
export function centerCropRect(frameWidth, frameHeight, targetAspect = 1) {
  const aspectRatio = frameWidth / frameHeight;
  let cropWidth;
  let cropHeight;
  if (aspectRatio > targetAspect) {
    cropWidth = frameHeight * targetAspect;
    cropHeight = frameHeight;
  } else {
    cropWidth = frameWidth;
    cropHeight = frameWidth / targetAspect;
  }
  return {
    x: (frameWidth - cropWidth) / 2,
    y: (frameHeight - cropHeight) / 2,
    width: cropWidth,
    height: cropHeight,
  };
}

function unmirrorKeypoint(x, y, mirrored) {
  return mirrored ? { x: 1 - x, y } : { x, y };
}

// Inverse of resize-plugin's post-scale rotation (applied before mirror).
function unrotateKeypoint(x, y, rotation) {
  switch (rotation) {
    case "90deg":
      return { x: 1 - y, y: x };
    case "180deg":
      return { x: 1 - x, y: 1 - y };
    case "270deg":
      return { x: y, y: 1 - x };
    default:
      return { x, y };
  }
}

export function mapModelKeypointsToFrame(
  keypoints,
  frameWidth,
  frameHeight,
  rotation = "0deg",
  mirrored = false
) {
  const crop = centerCropRect(frameWidth, frameHeight, 1);
  return keypoints.map((kp) => {
    let { x, y } = { x: kp.x, y: kp.y };
    ({ x, y } = unmirrorKeypoint(x, y, mirrored));
    ({ x, y } = unrotateKeypoint(x, y, rotation));
    return {
      x: (crop.x + x * crop.width) / frameWidth,
      y: (crop.y + y * crop.height) / frameHeight,
      score: kp.score,
    };
  });
}

const LEFT_ARM = [KP.leftShoulder, KP.leftElbow, KP.leftWrist];
const RIGHT_ARM = [KP.rightShoulder, KP.rightElbow, KP.rightWrist];
const UPPER_BODY = [
  KP.leftShoulder,
  KP.rightShoulder,
  KP.leftElbow,
  KP.rightElbow,
  KP.leftWrist,
  KP.rightWrist,
  KP.leftHip,
  KP.rightHip,
];

function chainConfident(keypoints, indices, minScore) {
  return indices.every((i) => (keypoints[i]?.score ?? 0) >= minScore);
}

export function hasTrackableArms(keypoints, minScore = 0.3) {
  return (
    chainConfident(keypoints, LEFT_ARM, minScore) ||
    chainConfident(keypoints, RIGHT_ARM, minScore)
  );
}

/** Same gate used for positioning lock and rep counting. */
export function isReadyToCount(keypoints, minScore = 0.2) {
  return hasTrackableArms(keypoints, minScore);
}

/** Pushscroll-style armature: both shoulders, elbows, and wrists. */
export function hasFullArmature(keypoints, minScore = 0.2, minJoints = 6) {
  const joints = [
    KP.leftShoulder,
    KP.rightShoulder,
    KP.leftElbow,
    KP.rightElbow,
    KP.leftWrist,
    KP.rightWrist,
  ];
  const hits = joints.filter((i) => (keypoints[i]?.score ?? 0) >= minScore).length;
  return hits >= minJoints;
}

export function clampKeypoints(keypoints) {
  return keypoints.map((kp) => ({
    x: Math.max(0, Math.min(1, kp.x)),
    y: Math.max(0, Math.min(1, kp.y)),
    score: kp.score,
  }));
}

/** Map frame-normalized keypoints onto the on-screen preview (resizeAspectFill). */
export function mapFrameNormToViewNorm(
  nx,
  ny,
  viewWidth,
  viewHeight,
  frameWidth,
  frameHeight
) {
  const scale = Math.max(viewWidth / frameWidth, viewHeight / frameHeight);
  const displayW = frameWidth * scale;
  const displayH = frameHeight * scale;
  const offsetX = (viewWidth - displayW) / 2;
  const offsetY = (viewHeight - displayH) / 2;
  return {
    x: (nx * frameWidth * scale + offsetX) / viewWidth,
    y: (ny * frameHeight * scale + offsetY) / viewHeight,
  };
}

/** Rotate keypoints from camera-buffer space into portrait view space. */
export function orientKeypointsForView(keypoints, rotation) {
  return keypoints.map((kp) => {
    let { x, y } = kp;
    switch (rotation) {
      case "90deg":
        return { x: y, y: 1 - x, score: kp.score };
      case "270deg":
        return { x: 1 - y, y: x, score: kp.score };
      case "180deg":
        return { x: 1 - x, y: 1 - y, score: kp.score };
      default:
        return { x, y, score: kp.score };
    }
  });
}

/** Swap frame dimensions when the preview is rotated 90/270. */
export function viewFrameDimensions(frameWidth, frameHeight, rotation) {
  if (rotation === "90deg" || rotation === "270deg") {
    return { width: frameHeight, height: frameWidth };
  }
  return { width: frameWidth, height: frameHeight };
}

const FACE = [KP.nose, KP.leftEye, KP.rightEye];
const SHOULDERS = [KP.leftShoulder, KP.rightShoulder];

function maxScore(keypoints, indices) {
  return indices.reduce((m, i) => Math.max(m, keypoints[i]?.score ?? 0), 0);
}

function countAbove(keypoints, indices, minScore) {
  return indices.filter((i) => (keypoints[i]?.score ?? 0) >= minScore).length;
}

/** User-facing guidance while searching for a lockable push-up pose. */
export function getPoseGuidance(keypoints, minScore = 0.2) {
  if (isReadyToCount(keypoints, minScore)) {
    return { state: "ready", hint: null };
  }

  const faceScore = maxScore(keypoints, FACE);
  const shoulders = countAbove(keypoints, SHOULDERS, minScore);

  if (faceScore >= minScore && shoulders === 0) {
    return {
      state: "too_close",
      hint: "You're too close. Prop the phone on the floor to your side and step back until your full upper body is in frame.",
    };
  }

  if (shoulders >= 1) {
    return {
      state: "almost",
      hint: "Almost there — rotate slightly so we see your profile and both arms are visible.",
    };
  }

  return {
    state: "searching",
    hint: "Keep moving back until your shoulders and arms are fully in frame.",
  };
}

export function getArmConfidence(keypoints) {
  const armJoints = [...LEFT_ARM, ...RIGHT_ARM, ...SHOULDERS];
  return armJoints.reduce((m, i) => Math.max(m, keypoints[i]?.score ?? 0), 0);
}

export function hasVisibleUpperBody(keypoints, minScore = 0.25) {
  const hits = UPPER_BODY.filter((i) => (keypoints[i]?.score ?? 0) >= minScore).length;
  return hits >= 3;
}

export function sanitizeKeypoints(keypoints, minScore = 0.3) {
  return keypoints.map((kp) => ({
    x: Math.max(0, Math.min(1, kp.x)),
    y: Math.max(0, Math.min(1, kp.y)),
    score: kp.score >= minScore ? kp.score : 0,
  }));
}

export function preparePoseForDisplay(
  rawKeypoints,
  frameWidth,
  frameHeight,
  rotation = "0deg",
  mirrored = false,
  minScore = 0.4
) {
  const mapped = mapModelKeypointsToFrame(
    rawKeypoints,
    frameWidth,
    frameHeight,
    rotation,
    mirrored
  );
  return sanitizeKeypoints(mapped, minScore);
}
