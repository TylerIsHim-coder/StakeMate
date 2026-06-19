// Pure 2D geometry helpers for pose analysis. No React Native imports so this
// module is unit-testable in plain Node.

// Angle (in degrees) at `vertex`, formed by the rays vertex->a and vertex->b.
// Returns NaN if either ray has zero length (degenerate / overlapping points).
export function angleAtJoint(a, vertex, b) {
  const v1x = a.x - vertex.x;
  const v1y = a.y - vertex.y;
  const v2x = b.x - vertex.x;
  const v2y = b.y - vertex.y;

  const mag1 = Math.hypot(v1x, v1y);
  const mag2 = Math.hypot(v2x, v2y);
  if (mag1 === 0 || mag2 === 0) return NaN;

  const dot = v1x * v2x + v1y * v2y;
  // Clamp to [-1, 1] to guard against floating point drift before acos.
  const cos = Math.min(1, Math.max(-1, dot / (mag1 * mag2)));
  return (Math.acos(cos) * 180) / Math.PI;
}
