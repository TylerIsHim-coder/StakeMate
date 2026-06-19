// Full-screen push-up session: live camera + rep counter (tracking runs invisibly).
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  Camera,
  useCameraDevice,
  useCameraPermission,
  useFrameProcessor,
} from "react-native-vision-camera";
import { useResizePlugin } from "vision-camera-resize-plugin";
import { useRunOnJS, useSharedValue } from "react-native-worklets-core";

import { MOVENET_INPUT_SIZE, usePoseModel } from "./poseModel";
import { parseKeypoints } from "./poseOutput";
import {
  mapModelKeypointsToFrame,
  orientKeypointsForView,
  hasTrackableArms,
  getPoseGuidance,
} from "./poseMapping";
import { createBodyLock } from "./poseLock";
import { createRepCounter } from "./repCounter";
import {
  playPushupStartSound,
  preloadPushupSounds,
  stopPushupStartSound,
  unloadPushupSounds,
} from "./pushupSounds";

const FONT_EXTRA = "Anton_400Regular";
const FONT_BOLD = "PlusJakartaSans_700Bold";
const FONT_MEDIUM = "PlusJakartaSans_500Medium";

function formatElapsed(totalSec) {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function PushupSession({ challenge, onClose, onFinish }) {
  const { hasPermission, requestPermission } = useCameraPermission();
  const [facing, setFacing] = useState("back");
  const device = useCameraDevice(facing);
  const poseModel = usePoseModel();
  const { resize } = useResizePlugin();

  const loadedModel = poseModel.state === "loaded" ? poseModel.model : undefined;

  const [phase, setPhase] = useState("intro");
  const [countdown, setCountdown] = useState(3);
  const [reps, setReps] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [bodyVisible, setBodyVisible] = useState(false);
  const [poseHint, setPoseHint] = useState("");

  const modelRef = useRef(undefined);
  const counterRef = useRef(createRepCounter({ minConfidence: 0.2 }));
  const bodyLockRef = useRef(createBodyLock());
  const countingRef = useRef(false);
  const inferBusyRef = useRef(false);
  const frameTick = useSharedValue(0);
  const prevPhaseRef = useRef(phase);

  useEffect(() => {
    preloadPushupSounds();
    return () => {
      unloadPushupSounds();
    };
  }, []);

  useEffect(() => {
    if (phase === "active" && prevPhaseRef.current === "countdown") {
      playPushupStartSound();
    } else if (phase === "done" || phase === "intro" || phase === "countdown") {
      stopPushupStartSound();
    }
    prevPhaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    modelRef.current = loadedModel;
  }, [loadedModel]);

  useEffect(() => {
    countingRef.current = phase === "active";
  }, [phase]);

  useEffect(() => {
    if (!hasPermission) requestPermission();
  }, [hasPermission, requestPermission]);

  const processFrame = useRunOnJS(
    (bytes, frameWidth, frameHeight, rotation, mirrored) => {
      if (inferBusyRef.current) return;
      const model = modelRef.current;
      if (model == null) return;

      inferBusyRef.current = true;
      try {
        const input = new Uint8Array(bytes);
        const outputs = model.runSync([input.buffer]);
        const flat = Array.from(new Float32Array(outputs[0]));
        const raw = parseKeypoints(flat);
        const mapped = mapModelKeypointsToFrame(raw, frameWidth, frameHeight, rotation, mirrored);
        const oriented = orientKeypointsForView(mapped, rotation);

        const guidance = getPoseGuidance(oriented, 0.2);
        setPoseHint(guidance.hint ?? "");

        const locked = bodyLockRef.current.update(oriented);
        setBodyVisible(locked);

        if (countingRef.current) {
          if (hasTrackableArms(oriented, 0.2)) {
            const result = counterRef.current.update(oriented, Date.now());
            setReps(result.count);
          }
          return;
        }

        if (!locked) return;
      } catch (error) {
        console.warn("Pose inference failed:", error);
      } finally {
        inferBusyRef.current = false;
      }
    },
    []
  );

  const modelReady = loadedModel != null;

  const frameProcessor = useFrameProcessor(
    (frame) => {
      "worklet";
      if (!modelReady) return;

      frameTick.value = (frameTick.value + 1) % 2;
      if (frameTick.value !== 0) return;

      let rotation = "0deg";
      switch (frame.orientation) {
        case "landscape-left":
          rotation = "90deg";
          break;
        case "landscape-right":
          rotation = "270deg";
          break;
        case "portrait-upside-down":
          rotation = "180deg";
          break;
        default:
          break;
      }

      const resized = resize(frame, {
        scale: { width: MOVENET_INPUT_SIZE, height: MOVENET_INPUT_SIZE },
        pixelFormat: "rgb",
        dataType: "uint8",
        rotation,
        mirror: frame.isMirrored,
      });

      const len = resized.byteLength;
      const bytes = new Array(len);
      for (let i = 0; i < len; i++) bytes[i] = resized[i];
      processFrame(bytes, frame.width, frame.height, rotation, frame.isMirrored);
    },
    [modelReady, processFrame, resize]
  );

  useEffect(() => {
    if (phase !== "countdown" || !bodyVisible) return undefined;
    if (countdown <= 0) {
      setPhase("active");
      setElapsedSec(0);
      return undefined;
    }
    const id = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [phase, countdown, bodyVisible]);

  useEffect(() => {
    if (phase !== "active") return undefined;
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [phase]);

  const start = () => {
    counterRef.current.reset();
    bodyLockRef.current.reset();
    setBodyVisible(false);
    setReps(0);
    setElapsedSec(0);
    setCountdown(3);
    setPhase("countdown");
  };

  const pause = () => setPhase("paused");
  const resume = () => setPhase("active");
  const finish = () => setPhase("done");
  const confirmFinish = () => onFinish?.(reps);
  const flip = () => setFacing((f) => (f === "front" ? "back" : "front"));

  if (!hasPermission) {
    return (
      <View style={styles.fillCenter}>
        <Text style={styles.gateTitle}>Camera access needed</Text>
        <Text style={styles.gateBody}>Notch counts your push-ups using the camera.</Text>
        <Pressable style={styles.gateBtn} onPress={() => Linking.openSettings()}>
          <Text style={styles.gateBtnText}>Open settings</Text>
        </Pressable>
        <Pressable onPress={onClose} style={styles.gateClose}>
          <Text style={styles.gateCloseText}>Cancel</Text>
        </Pressable>
      </View>
    );
  }

  if (device == null) {
    return (
      <View style={styles.fillCenter}>
        <ActivityIndicator color="#fff" />
        <Text style={styles.gateBody}>Starting camera…</Text>
      </View>
    );
  }

  if (poseModel.state === "loading") {
    return (
      <View style={styles.fillCenter}>
        <ActivityIndicator color="#fff" />
        <Text style={styles.gateBody}>Loading pose model…</Text>
      </View>
    );
  }

  if (poseModel.state === "error") {
    return (
      <View style={styles.fillCenter}>
        <Text style={styles.gateTitle}>Could not load pose model</Text>
        <Text style={styles.gateBody}>
          {poseModel.error?.message ?? "The MoveNet model failed to initialize."}
        </Text>
        <Pressable onPress={onClose} style={styles.gateClose}>
          <Text style={styles.gateCloseText}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  const positioning = !bodyVisible && phase === "countdown";
  const showCounter = phase === "active" || phase === "paused";
  const showCountdown = phase === "countdown" && bodyVisible;
  const showVolumeHint = phase === "intro" || (phase === "countdown" && !bodyVisible);

  return (
    <View style={styles.fill}>
      <Camera
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={phase !== "done"}
        frameProcessor={frameProcessor}
        pixelFormat="yuv"
      />

      <View style={styles.topBar}>
        <Pressable onPress={onClose} style={styles.iconBtn} hitSlop={12}>
          <Ionicons name="close" size={24} color="#fff" />
        </Pressable>
        {phase === "active" || phase === "paused" ? (
          <View style={styles.timerPill} pointerEvents="none">
            <Ionicons name="stopwatch-outline" size={18} color="#fff" />
            <Text style={styles.timerText}>{formatElapsed(elapsedSec)}</Text>
          </View>
        ) : (
          <View style={styles.topSpacer} />
        )}
        <Pressable onPress={flip} style={styles.iconBtn} hitSlop={12}>
          <Ionicons name="camera-reverse-outline" size={24} color="#fff" />
        </Pressable>
      </View>

      {showVolumeHint ? (
        <View style={styles.volumeBanner} pointerEvents="none">
          <Ionicons name="volume-high" size={18} color="#FDE047" />
          <Text style={styles.volumeText}>Play at max volume for best results</Text>
        </View>
      ) : null}

      {showCounter ? (
        <View style={styles.counterWrap} pointerEvents="none">
          <Text style={styles.counterValue}>{reps}</Text>
          {phase === "paused" ? (
            <Text style={styles.pausedLabel}>PAUSED</Text>
          ) : (
            <Text style={styles.counterLabel}>REPS</Text>
          )}
        </View>
      ) : null}

      {positioning ? (
        <View style={styles.positionBanner} pointerEvents="none">
          <Text style={styles.positionTitle}>Keep moving back</Text>
          <Text style={styles.positionBody}>
            {poseHint ||
              "Step back until your shoulders and arms are fully in frame."}
          </Text>
        </View>
      ) : null}

      {showCountdown ? (
        <View style={styles.center} pointerEvents="none">
          <Text style={styles.lockedIn}>You&apos;re in position</Text>
          <Text style={styles.countdownText}>{countdown === 0 ? "GO" : countdown}</Text>
        </View>
      ) : null}

      {phase === "countdown" && !bodyVisible ? (
        <View style={styles.center} pointerEvents="none">
          <Text style={styles.waitingText}>Find your spot to begin</Text>
        </View>
      ) : null}

      {phase === "intro" && (
        <View style={styles.center} pointerEvents="none">
          <Text style={styles.hint}>
            Prop your phone on the floor to your side. When you start, move back until the app locks onto your body — then reps count automatically.
          </Text>
        </View>
      )}

      {phase === "done" && (
        <View style={styles.doneCard}>
          <Text style={styles.doneLabel}>SESSION COMPLETE</Text>
          <Text style={styles.doneValue}>{reps}</Text>
          <Text style={styles.doneUnit}>push-ups</Text>
          <Pressable style={styles.primaryBtn} onPress={confirmFinish}>
            <Text style={styles.primaryBtnText}>Add to challenge</Text>
          </Pressable>
          <Pressable onPress={start} style={styles.secondaryBtn}>
            <Text style={styles.secondaryBtnText}>Redo session</Text>
          </Pressable>
        </View>
      )}

      {phase !== "done" && (
        <View style={styles.controls}>
          {phase === "intro" && (
            <Pressable style={styles.primaryBtn} onPress={start}>
              <Text style={styles.primaryBtnText}>Start</Text>
            </Pressable>
          )}
          {phase === "active" && (
            <View style={styles.controlRow}>
              <Pressable style={styles.secondaryBtn} onPress={pause}>
                <Text style={styles.secondaryBtnText}>Pause</Text>
              </Pressable>
              <Pressable style={styles.primaryBtn} onPress={finish}>
                <Text style={styles.primaryBtnText}>Finish</Text>
              </Pressable>
            </View>
          )}
          {phase === "paused" && (
            <View style={styles.controlRow}>
              <Pressable style={styles.secondaryBtn} onPress={resume}>
                <Text style={styles.secondaryBtnText}>Resume</Text>
              </Pressable>
              <Pressable style={styles.primaryBtn} onPress={finish}>
                <Text style={styles.primaryBtnText}>Finish</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: "#000" },
  fillCenter: { flex: 1, backgroundColor: "#000", alignItems: "center", justifyContent: "center", padding: 32 },
  center: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  topBar: {
    position: "absolute",
    top: 58,
    left: 20,
    right: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  topSpacer: { flex: 1 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  timerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  timerText: {
    fontFamily: FONT_BOLD,
    fontSize: 16,
    color: "#FFFFFF",
    letterSpacing: 0.5,
  },
  volumeBanner: {
    position: "absolute",
    top: 108,
    left: 24,
    right: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  volumeText: {
    fontFamily: FONT_MEDIUM,
    fontSize: 14,
    color: "#FDE047",
    textAlign: "center",
  },
  counterWrap: {
    position: "absolute",
    top: 120,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  counterValue: {
    fontFamily: FONT_EXTRA,
    fontSize: 132,
    color: "#FFFFFF",
    letterSpacing: 2,
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  counterLabel: {
    fontFamily: FONT_BOLD,
    fontSize: 13,
    color: "rgba(255,255,255,0.85)",
    letterSpacing: 3,
    marginTop: -4,
  },
  pausedLabel: {
    marginTop: 8,
    fontFamily: FONT_BOLD,
    fontSize: 12,
    letterSpacing: 2,
    color: "rgba(255,255,255,0.85)",
  },
  positionBanner: {
    position: "absolute",
    top: "32%",
    left: 28,
    right: 28,
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 22,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  positionTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 26,
    color: "#FFFFFF",
    textAlign: "center",
    marginBottom: 8,
  },
  positionBody: {
    fontFamily: FONT_MEDIUM,
    fontSize: 15,
    lineHeight: 22,
    color: "rgba(255,255,255,0.88)",
    textAlign: "center",
  },
  lockedIn: {
    fontFamily: FONT_BOLD,
    fontSize: 16,
    color: "#4ADE80",
    letterSpacing: 0.5,
    marginBottom: 8,
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  waitingText: {
    fontFamily: FONT_MEDIUM,
    fontSize: 18,
    color: "rgba(255,255,255,0.85)",
    textAlign: "center",
  },
  countdownText: {
    fontFamily: FONT_BOLD,
    fontSize: 120,
    color: "#fff",
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
  hint: {
    color: "#fff",
    fontFamily: FONT_MEDIUM,
    fontSize: 16,
    textAlign: "center",
    maxWidth: 300,
    lineHeight: 24,
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  controls: { position: "absolute", bottom: 48, left: 24, right: 24 },
  controlRow: { flexDirection: "row", gap: 12 },
  primaryBtn: {
    flex: 1,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { fontFamily: FONT_BOLD, fontSize: 16, color: "#000" },
  secondaryBtn: {
    flex: 1,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: { fontFamily: FONT_BOLD, fontSize: 16, color: "#fff" },
  doneCard: {
    position: "absolute",
    bottom: 48,
    left: 24,
    right: 24,
    backgroundColor: "rgba(10,10,12,0.92)",
    borderRadius: 28,
    padding: 28,
    alignItems: "center",
  },
  doneLabel: { fontFamily: FONT_BOLD, fontSize: 11, color: "rgba(255,255,255,0.7)", letterSpacing: 2 },
  doneValue: { fontFamily: FONT_BOLD, fontSize: 72, color: "#fff", marginTop: 4 },
  doneUnit: { fontFamily: FONT_MEDIUM, fontSize: 13, color: "rgba(255,255,255,0.6)", marginBottom: 18 },
  gateTitle: { color: "#fff", fontFamily: FONT_BOLD, fontSize: 20, marginBottom: 8 },
  gateBody: { color: "rgba(255,255,255,0.7)", fontFamily: FONT_MEDIUM, fontSize: 14, textAlign: "center", marginTop: 8 },
  gateBtn: { marginTop: 24, backgroundColor: "#fff", paddingHorizontal: 28, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center" },
  gateBtnText: { fontFamily: FONT_BOLD, color: "#000", fontSize: 15 },
  gateClose: { marginTop: 14 },
  gateCloseText: { fontFamily: FONT_MEDIUM, color: "rgba(255,255,255,0.6)", fontSize: 14 },
});
