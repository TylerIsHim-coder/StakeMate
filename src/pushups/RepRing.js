import React, { useMemo } from "react";
import { Canvas, Circle, Path, Skia } from "@shopify/react-native-skia";
import { StyleSheet, Text, View } from "react-native";
import { DEFAULTS } from "./repCounter";

const FONT_DISPLAY = "Anton_400Regular";

function repProgress(angle) {
  if (Number.isNaN(angle)) return 0;
  const range = DEFAULTS.upThreshold - DEFAULTS.downThreshold;
  const raw = (DEFAULTS.upThreshold - angle) / range;
  return Math.max(0, Math.min(1, raw));
}

export function RepRing({ size = 168, angle, repCount, visible }) {
  const stroke = 7;
  const radius = (size - stroke) / 2;
  const center = size / 2;
  const progress = repProgress(angle);

  const arcPath = useMemo(() => {
    const path = Skia.Path.Make();
    const start = -Math.PI / 2;
    const sweep = progress * Math.PI * 2;
    path.addArc(
      { x: center - radius, y: center - radius, width: radius * 2, height: radius * 2 },
      (start * 180) / Math.PI,
      (sweep * 180) / Math.PI
    );
    return path;
  }, [center, radius, progress]);

  if (!visible) return null;

  return (
    <View style={[styles.wrap, { width: size, height: size }]} pointerEvents="none">
      <Canvas style={{ width: size, height: size }}>
        <Circle
          cx={center}
          cy={center}
          r={radius}
          color="rgba(255,255,255,0.18)"
          style="stroke"
          strokeWidth={stroke}
        />
        {progress > 0.02 ? (
          <Path
            path={arcPath}
            color="rgba(255,255,255,0.92)"
            style="stroke"
            strokeWidth={stroke}
            strokeCap="round"
          />
        ) : null}
      </Canvas>
      <Text style={styles.count}>{repCount}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  count: {
    position: "absolute",
    fontFamily: FONT_DISPLAY,
    fontSize: 52,
    color: "#FFFFFF",
    letterSpacing: 1,
  },
});
