import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";

import {
  BLOCKABLE_APPS,
  createScreenTimeTracker,
  formatMinutes,
} from "./screenTimeEngine";

const FONT_EXTRA = "Anton_400Regular";
const FONT_BOLD = "PlusJakartaSans_700Bold";
const FONT_MEDIUM = "PlusJakartaSans_500Medium";
const FONT_SEMI = "PlusJakartaSans_600SemiBold";

const GRADIENT = ["#0B1D2E", "#123B52", "#1A5C6B"];

function formatElapsed(totalSec) {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function ScreenTimeSession({ challenge, onClose, onFinish }) {
  const [phase, setPhase] = useState("setup");
  const [selectedIds, setSelectedIds] = useState(() => new Set(["instagram", "tiktok", "youtube"]));
  const [minutes, setMinutes] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [slipFlash, setSlipFlash] = useState(false);

  const trackerRef = useRef(createScreenTimeTracker());
  const appStateRef = useRef(AppState.currentState);

  const blockedApps = BLOCKABLE_APPS.filter((app) => selectedIds.has(app.id));
  const canStart = selectedIds.size > 0;

  useEffect(() => {
    if (phase !== "active") return undefined;

    const tick = setInterval(() => {
      const now = Date.now();
      setMinutes(trackerRef.current.getTotalMinutes(now));
      setElapsedSec(Math.floor(trackerRef.current.elapsedMs / 1000));
    }, 1000);

    const sub = AppState.addEventListener("change", (next) => {
      const prev = appStateRef.current;
      appStateRef.current = next;
      const now = Date.now();

      if (prev === "active" && next.match(/inactive|background/)) {
        trackerRef.current.onBackground(now);
      }
      if (prev.match(/inactive|background/) && next === "active") {
        trackerRef.current.onForeground(now);
        const leaked = trackerRef.current.getTotalMinutes(now);
        setMinutes(leaked);
        if (leaked > 0) {
          setSlipFlash(true);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
          setTimeout(() => setSlipFlash(false), 2800);
        }
      }
    });

    return () => {
      clearInterval(tick);
      sub.remove();
    };
  }, [phase]);

  const toggleApp = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        if (next.size > 1) next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const startBlock = () => {
    trackerRef.current.start();
    setMinutes(0);
    setElapsedSec(0);
    setPhase("active");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  };

  const finishBlock = () => {
    const total = trackerRef.current.getTotalMinutes();
    setMinutes(total);
    setPhase("done");
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  const handleClose = () => {
    if (phase === "active") {
      Alert.alert(
        "End blocking session?",
        "Your screen time so far will be lost unless you finish and submit.",
        [
          { text: "Keep blocking", style: "cancel" },
          { text: "Leave", style: "destructive", onPress: onClose },
        ]
      );
      return;
    }
    onClose();
  };

  const submitScore = () => {
    onFinish(minutes);
  };

  return (
    <View style={styles.root}>
      <LinearGradient colors={GRADIENT} style={StyleSheet.absoluteFill} />

      <View style={styles.header}>
        <Pressable onPress={handleClose} style={styles.iconBtn} hitSlop={12}>
          <Ionicons name="close" size={22} color="#fff" />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.eyebrow}>SCREEN TIME CHALLENGE</Text>
          <Text style={styles.headerTitle} numberOfLines={1}>
            vs {challenge?.opponent ?? "opponent"}
          </Text>
        </View>
        {phase === "active" ? (
          <View style={styles.timerPill}>
            <Ionicons name="time-outline" size={15} color="#fff" />
            <Text style={styles.timerText}>{formatElapsed(elapsedSec)}</Text>
          </View>
        ) : (
          <View style={styles.iconBtnPlaceholder} />
        )}
      </View>

      {phase === "setup" ? (
        <ScrollView contentContainerStyle={styles.setupScroll} showsVerticalScrollIndicator={false}>
          <View style={styles.shieldBadge}>
            <Ionicons name="shield-checkmark" size={28} color="#7EE8D8" />
          </View>
          <Text style={styles.setupTitle}>Choose apps to block</Text>
          <Text style={styles.setupCopy}>
            Lowest screen time wins. We track minutes spent away from Notch during your block — keep this app open and stay off your phone.
          </Text>

          <View style={styles.appGrid}>
            {BLOCKABLE_APPS.map((app) => {
              const on = selectedIds.has(app.id);
              return (
                <Pressable
                  key={app.id}
                  onPress={() => toggleApp(app.id)}
                  style={[styles.appChip, on && styles.appChipOn]}
                >
                  <View style={[styles.appIconWrap, { backgroundColor: app.color }]}>
                    <Ionicons name={app.icon} size={18} color={app.id === "snapchat" ? "#111" : "#fff"} />
                  </View>
                  <Text style={[styles.appChipLabel, on && styles.appChipLabelOn]}>{app.name}</Text>
                  {on ? <Ionicons name="checkmark-circle" size={18} color="#7EE8D8" /> : null}
                </Pressable>
              );
            })}
          </View>

          <View style={styles.tipCard}>
            <Ionicons name="information-circle-outline" size={18} color="#9BD4E8" />
            <Text style={styles.tipText}>
              Tip: enable Do Not Disturb and keep Notch in the foreground. Time in other apps counts toward your score.
            </Text>
          </View>
        </ScrollView>
      ) : null}

      {phase === "active" ? (
        <View style={styles.activeBody}>
          <View style={styles.blockBadge}>
            <View style={styles.blockDot} />
            <Text style={styles.blockBadgeText}>BLOCK ACTIVE</Text>
          </View>

          <Text style={styles.minutesValue}>{minutes}</Text>
          <Text style={styles.minutesLabel}>MINUTES ON PHONE</Text>
          <Text style={styles.goalHint}>Lower is better · {challenge?.goal ?? "lowest wins"}</Text>

          {slipFlash ? (
            <View style={styles.slipBanner}>
              <Ionicons name="warning" size={18} color="#FDE68A" />
              <Text style={styles.slipText}>Screen time added — get back to blocking</Text>
            </View>
          ) : null}

          <View style={styles.blockedList}>
            <Text style={styles.blockedHeading}>Blocking {blockedApps.length} apps</Text>
            <View style={styles.blockedRow}>
              {blockedApps.map((app) => (
                <View key={app.id} style={styles.blockedItem}>
                  <View style={[styles.blockedIcon, { backgroundColor: app.color }]}>
                    <Ionicons name={app.icon} size={16} color={app.id === "snapchat" ? "#111" : "#fff"} />
                  </View>
                  <Text style={styles.blockedName}>{app.name}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      ) : null}

      {phase === "done" ? (
        <View style={styles.doneBody}>
          <View style={styles.doneBadge}>
            <Ionicons name="checkmark-circle" size={42} color="#7EE8D8" />
          </View>
          <Text style={styles.doneTitle}>Session complete</Text>
          <Text style={styles.doneMinutes}>{formatMinutes(minutes)}</Text>
          <Text style={styles.doneCopy}>
            {minutes === 0
              ? "Perfect block — zero minutes logged."
              : `${minutes} minute${minutes === 1 ? "" : "s"} counted toward your challenge score.`}
          </Text>
          <Text style={styles.doneSub}>
            Lowest total screen time wins the pot.
          </Text>
        </View>
      ) : null}

      <View style={styles.footer}>
        {phase === "setup" ? (
          <Pressable
            onPress={startBlock}
            disabled={!canStart}
            style={[styles.primaryBtn, !canStart && styles.primaryBtnDisabled]}
          >
            <Ionicons name="shield" size={18} color="#0B1D2E" />
            <Text style={styles.primaryBtnText}>Start blocking</Text>
          </Pressable>
        ) : null}
        {phase === "active" ? (
          <Pressable onPress={finishBlock} style={styles.primaryBtn}>
            <Ionicons name="flag" size={18} color="#0B1D2E" />
            <Text style={styles.primaryBtnText}>Finish & log time</Text>
          </Pressable>
        ) : null}
        {phase === "done" ? (
          <View style={styles.doneActions}>
            <Pressable onPress={() => setPhase("setup")} style={styles.secondaryBtn}>
              <Text style={styles.secondaryBtnText}>Block again</Text>
            </Pressable>
            <Pressable onPress={submitScore} style={styles.primaryBtn}>
              <Ionicons name="cloud-upload-outline" size={18} color="#0B1D2E" />
              <Text style={styles.primaryBtnText}>Submit to challenge</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0B1D2E" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 56,
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 12,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtnPlaceholder: { width: 40 },
  headerCenter: { flex: 1, alignItems: "center" },
  eyebrow: {
    fontFamily: FONT_SEMI,
    fontSize: 10,
    letterSpacing: 2,
    color: "rgba(255,255,255,0.55)",
  },
  headerTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 16,
    color: "#fff",
    marginTop: 2,
  },
  timerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  timerText: {
    fontFamily: FONT_BOLD,
    fontSize: 15,
    color: "#fff",
  },
  setupScroll: {
    paddingHorizontal: 24,
    paddingBottom: 120,
  },
  shieldBadge: {
    alignSelf: "center",
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "rgba(126,232,216,0.15)",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
    marginBottom: 18,
  },
  setupTitle: {
    fontFamily: FONT_EXTRA,
    fontSize: 32,
    color: "#fff",
    textAlign: "center",
    letterSpacing: 0.5,
  },
  setupCopy: {
    fontFamily: FONT_MEDIUM,
    fontSize: 15,
    lineHeight: 22,
    color: "rgba(255,255,255,0.78)",
    textAlign: "center",
    marginTop: 10,
    marginBottom: 24,
  },
  appGrid: { gap: 10 },
  appChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  appChipOn: {
    backgroundColor: "rgba(126,232,216,0.12)",
    borderColor: "rgba(126,232,216,0.35)",
  },
  appIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  appChipLabel: {
    flex: 1,
    fontFamily: FONT_MEDIUM,
    fontSize: 15,
    color: "rgba(255,255,255,0.65)",
  },
  appChipLabelOn: { color: "#fff" },
  tipCard: {
    flexDirection: "row",
    gap: 10,
    marginTop: 20,
    padding: 14,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  tipText: {
    flex: 1,
    fontFamily: FONT_MEDIUM,
    fontSize: 13,
    lineHeight: 19,
    color: "rgba(255,255,255,0.7)",
  },
  activeBody: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 24,
  },
  blockBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "rgba(126,232,216,0.15)",
    marginBottom: 28,
  },
  blockDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#7EE8D8",
  },
  blockBadgeText: {
    fontFamily: FONT_BOLD,
    fontSize: 12,
    letterSpacing: 2,
    color: "#7EE8D8",
  },
  minutesValue: {
    fontFamily: FONT_EXTRA,
    fontSize: 120,
    color: "#fff",
    lineHeight: 128,
    letterSpacing: 2,
  },
  minutesLabel: {
    fontFamily: FONT_BOLD,
    fontSize: 12,
    letterSpacing: 3,
    color: "rgba(255,255,255,0.7)",
    marginTop: -6,
  },
  goalHint: {
    fontFamily: FONT_MEDIUM,
    fontSize: 14,
    color: "rgba(255,255,255,0.55)",
    marginTop: 8,
    textAlign: "center",
  },
  slipBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 20,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "rgba(253,230,138,0.15)",
    borderWidth: 1,
    borderColor: "rgba(253,230,138,0.35)",
  },
  slipText: {
    fontFamily: FONT_SEMI,
    fontSize: 14,
    color: "#FDE68A",
  },
  blockedList: {
    width: "100%",
    marginTop: 32,
    padding: 16,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  blockedHeading: {
    fontFamily: FONT_BOLD,
    fontSize: 13,
    letterSpacing: 1,
    color: "rgba(255,255,255,0.55)",
    marginBottom: 12,
  },
  blockedRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  blockedItem: { alignItems: "center", width: 64 },
  blockedIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  blockedName: {
    fontFamily: FONT_MEDIUM,
    fontSize: 11,
    color: "rgba(255,255,255,0.75)",
    textAlign: "center",
  },
  doneBody: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  doneBadge: { marginBottom: 16 },
  doneTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 22,
    color: "#fff",
    marginBottom: 8,
  },
  doneMinutes: {
    fontFamily: FONT_EXTRA,
    fontSize: 64,
    color: "#7EE8D8",
    letterSpacing: 1,
  },
  doneCopy: {
    fontFamily: FONT_MEDIUM,
    fontSize: 15,
    lineHeight: 22,
    color: "rgba(255,255,255,0.8)",
    textAlign: "center",
    marginTop: 12,
  },
  doneSub: {
    fontFamily: FONT_MEDIUM,
    fontSize: 13,
    color: "rgba(255,255,255,0.5)",
    textAlign: "center",
    marginTop: 8,
  },
  footer: {
    position: "absolute",
    left: 24,
    right: 24,
    bottom: 48,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#7EE8D8",
  },
  primaryBtnDisabled: { opacity: 0.45 },
  primaryBtnText: {
    fontFamily: FONT_BOLD,
    fontSize: 16,
    color: "#0B1D2E",
  },
  doneActions: { flexDirection: "row", gap: 12 },
  secondaryBtn: {
    flex: 1,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: {
    fontFamily: FONT_BOLD,
    fontSize: 15,
    color: "#fff",
  },
});
