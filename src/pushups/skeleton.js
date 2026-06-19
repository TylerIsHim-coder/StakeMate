// White pose armature — head, torso, arms (Rork / Base44-style overlay).
import React from "react";
import { Canvas, Circle, Group, Line, vec } from "@shopify/react-native-skia";
import { KP } from "./repCounter";
import { mapFrameNormToViewNorm } from "./poseMapping";

const BONE = "#FFFFFF";
const JOINT = "#FFFFFF";
export const MIN_DRAW_SCORE = 0.12;

export const ARMATURE_EDGES = [
  [KP.leftShoulder, KP.rightShoulder],
  [KP.leftShoulder, KP.leftElbow],
  [KP.leftElbow, KP.leftWrist],
  [KP.rightShoulder, KP.rightElbow],
  [KP.rightElbow, KP.rightWrist],
  [KP.leftShoulder, KP.leftHip],
  [KP.rightShoulder, KP.rightHip],
  [KP.leftHip, KP.rightHip],
];

export const ARMATURE_DRAW_JOINTS = [
  KP.nose,
  KP.leftShoulder,
  KP.rightShoulder,
  KP.leftElbow,
  KP.rightElbow,
  KP.leftWrist,
  KP.rightWrist,
  KP.leftHip,
  KP.rightHip,
];

function visible(kp, minScore) {
  return (kp?.score ?? 0) >= minScore;
}

function midpoint(a, b) {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    score: Math.min(a.score ?? 0, b.score ?? 0),
  };
}

export function SkeletonOverlay({
  keypoints,
  width,
  height,
  frameWidth,
  frameHeight,
  minScore = MIN_DRAW_SCORE,
}) {
  if (!keypoints || !width || !height) return null;

  const fw = frameWidth || width;
  const fh = frameHeight || height;

  const toPx = (kp) => {
    const mapped = mapFrameNormToViewNorm(kp.x, kp.y, width, height, fw, fh);
    return { x: mapped.x * width, y: mapped.y * height };
  };

  const ls = keypoints[KP.leftShoulder];
  const rs = keypoints[KP.rightShoulder];
  const lh = keypoints[KP.leftHip];
  const rh = keypoints[KP.rightHip];
  const nose = keypoints[KP.nose];

  const spineLines = [];
  if (visible(ls, minScore) && visible(rs, minScore)) {
    const shoulderMid = midpoint(ls, rs);
    const sm = toPx(shoulderMid);

    if (visible(nose, minScore)) {
      spineLines.push({ a: toPx(nose), b: sm });
    }

    if (visible(lh, minScore) && visible(rh, minScore)) {
      const hipMid = midpoint(lh, rh);
      spineLines.push({ a: sm, b: toPx(hipMid) });
    }
  }

  return (
    <Canvas
      style={{ position: "absolute", left: 0, top: 0, width, height }}
      pointerEvents="none"
    >
      <Group>
        {ARMATURE_EDGES.map(([a, b], i) => {
          const ka = keypoints[a];
          const kb = keypoints[b];
          if (!visible(ka, minScore) || !visible(kb, minScore)) return null;
          const pa = toPx(ka);
          const pb = toPx(kb);
          return (
            <Line
              key={`edge-${i}`}
              p1={vec(pa.x, pa.y)}
              p2={vec(pb.x, pb.y)}
              color={BONE}
              style="stroke"
              strokeWidth={3}
              strokeCap="round"
            />
          );
        })}

        {spineLines.map((seg, i) => (
          <Line
            key={`spine-${i}`}
            p1={vec(seg.a.x, seg.a.y)}
            p2={vec(seg.b.x, seg.b.y)}
            color={BONE}
            style="stroke"
            strokeWidth={3}
            strokeCap="round"
          />
        ))}

        {ARMATURE_DRAW_JOINTS.map((i) => {
          const kp = keypoints[i];
          if (!visible(kp, minScore)) return null;
          const p = toPx(kp);
          return (
            <Circle
              key={`joint-${i}`}
              cx={p.x}
              cy={p.y}
              r={i === KP.nose ? 6 : 7}
              color={JOINT}
            />
          );
        })}
      </Group>
    </Canvas>
  );
}
