// Worklet-safe helpers for MoveNet inference inside VisionCamera frame processors.

/**
 * Copy a TFLite output ArrayBuffer into a plain number[] that can cross runOnJS.
 */
export function copyFloat32Output(buffer) {
  "worklet";
  const view = new Float32Array(buffer);
  const flat = new Array(view.length);
  for (let i = 0; i < view.length; i++) flat[i] = view[i];
  return flat;
}

/**
 * Copy resize-plugin output into a Nitro native ArrayBuffer for runSync input.
 * JS ArrayBuffers from buffer.slice() crash worklets as shared values.
 */
export function copyToNativeBuffer(nitro, resized) {
  "worklet";
  const byteLen = resized.byteLength;
  const inputBuffer = nitro.createNativeArrayBuffer(byteLen);
  const target = new Uint8Array(inputBuffer);
  if (resized instanceof Uint8Array) {
    target.set(resized);
  } else {
    target.set(new Uint8Array(resized.buffer, resized.byteOffset, byteLen));
  }
  return inputBuffer;
}
