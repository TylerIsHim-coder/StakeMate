// Full-screen Flappy challenge: 3 attempts, most total points wins the pot.
import React, { useEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Canvas, Group, Image, LinearGradient, Rect, useImage, vec } from "@shopify/react-native-skia";
import * as Haptics from "expo-haptics";
import { createGame, flap, tick, DEFAULT_CONFIG, FLAPPY_MAX_ATTEMPTS, HARD_MODE_SCORE } from "./flappyEngine";
import { playFlapSound, preloadFlappySounds, unloadFlappySounds } from "./flappySounds";
import {
  BUSHES,
  CLOUDS,
  PARALLAX,
  TREES,
  visibleScenery,
} from "./flappyScenery";

const BIRD_SPRITE = require("../../assets/flappy-bird.png");
const CLOUD_SPRITE = require("../../assets/flappy-cloud.png");
const TREE_SPRITE = require("../../assets/flappy-tree.png");
const HILLS_SPRITE = require("../../assets/flappy-hills.png");

// Light tap feedback for UI buttons (no-op on web). Not used for flap taps.
function tapHaptic() {
  if (Platform.OS === "web") return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

const FONT_DISPLAY = "Anton_400Regular";
const FONT_BOLD = "PlusJakartaSans_700Bold";
const FONT_MEDIUM = "PlusJakartaSans_500Medium";

// Classic Flappy Bird palette.
const SKY = "#4EC0CA";
const SKY_TOP = "#6AD4E8";
const SKY_BOTTOM = "#3BA8B5";
const GROUND_SAND = "#DED895";
const GROUND_SAND_DARK = "#C9B978";
const GRASS = "#7ECE3F";
const GRASS_DARK = "#578A2E";
const PIPE = "#74BF2E";
const PIPE_LIGHT = "#A5DE5B";
const PIPE_DARK = "#578A2E";
const PIPE_OUTLINE = "#3B5E22";
const BEAK = "#F4761E";
const BEAK_DARK = "#D85B00";
// Retro scoreboard palette.
const PANEL_BG = "#DED895";
const PANEL_INNER = "#FBF4D0";
const PANEL_FRAME = "#5A3E2B";
const SCORE_BG = "#F2EAC4";
const SCORE_FRAME = "#B59B6A";
const BTN_GREEN = "#5EAF2E";
const BTN_GREEN_DARK = "#3E7A1E";

// One vertical pipe slab with highlight, shadow, and outline.
function PipeSlab({ x, y, w, h }) {
  if (h <= 0) return null;
  return (
    <Group>
      <Rect x={x} y={y} width={w} height={h} color={PIPE} />
      <Rect x={x + 4} y={y} width={7} height={h} color={PIPE_LIGHT} />
      <Rect x={x + w - 13} y={y} width={9} height={h} color={PIPE_DARK} />
      <Rect x={x} y={y} width={w} height={h} color={PIPE_OUTLINE} style="stroke" strokeWidth={3} />
    </Group>
  );
}

// A full pipe pair: top shaft + cap, bottom cap + shaft, meeting the ground.
function Pipe({ p, c, floor }) {
  const gap = p.gapSize ?? c.pipeGap;
  const gapTop = p.gapY - gap / 2;
  const gapBottom = p.gapY + gap / 2;
  const w = c.pipeWidth;
  const capH = 28;
  const capOver = 6;
  return (
    <Group>
      <PipeSlab x={p.x} y={0} w={w} h={gapTop - capH} />
      <PipeSlab x={p.x - capOver} y={gapTop - capH} w={w + capOver * 2} h={capH} />
      <PipeSlab x={p.x - capOver} y={gapBottom} w={w + capOver * 2} h={capH} />
      <PipeSlab x={p.x} y={gapBottom + capH} w={w} h={floor - (gapBottom + capH)} />
    </Group>
  );
}

// Tan ground strip with a green grass lip along the top.
function Ground({ width, top, height }) {
  return (
    <Group>
      <Rect x={0} y={top} width={width} height={height} color={GROUND_SAND} />
      <Rect x={0} y={top + 21} width={width} height={7} color={GROUND_SAND_DARK} />
      <Rect x={0} y={top} width={width} height={16} color={GRASS} />
      <Rect x={0} y={top + 16} width={width} height={5} color={GRASS_DARK} />
    </Group>
  );
}

function Sky({ width, height, floor }) {
  return (
    <Rect x={0} y={0} width={width} height={floor}>
      <LinearGradient
        start={vec(0, 0)}
        end={vec(0, floor)}
        colors={[SKY_TOP, SKY, SKY_BOTTOM]}
      />
    </Rect>
  );
}

function HillsLayer({ image, width, floor, scrollX }) {
  if (!image) return null;
  const hillH = Math.min(180, floor * 0.28);
  const hillW = hillH * (image.width() / image.height());
  const offset = scrollX * PARALLAX.hills;
  const tile = hillW;
  const start = Math.floor((offset - width) / tile) - 1;
  const end = Math.ceil((offset + width * 2) / tile) + 1;
  const items = [];
  for (let i = start; i <= end; i += 1) {
    items.push(
      <Image
        key={`hill-${i}`}
        image={image}
        x={i * tile - offset}
        y={floor - hillH + 8}
        width={tile}
        height={hillH}
        fit="fill"
        opacity={0.92}
      />
    );
  }
  return <Group>{items}</Group>;
}

function CloudLayer({ image, width, floor, scrollX }) {
  if (!image) return null;
  const baseW = 110;
  const aspect = image.height() / image.width();
  const clouds = visibleScenery(CLOUDS, scrollX, width, PARALLAX.clouds);
  return (
    <Group>
      {clouds.map((cloud) => {
        const w = baseW * cloud.scale;
        const h = w * aspect;
        return (
          <Image
            key={cloud.key}
            image={image}
            x={cloud.x}
            y={floor * cloud.y}
            width={w}
            height={h}
            fit="contain"
            opacity={cloud.opacity}
          />
        );
      })}
    </Group>
  );
}

function TreeSprite({ image, x, floor, scale, flip }) {
  if (!image) return null;
  const baseW = 90 * scale;
  const aspect = image.height() / image.width();
  const h = baseW * aspect;
  const y = floor - h + 6;
  if (flip) {
    return (
      <Group transform={[{ translateX: x + baseW }, { translateY: y }, { scaleX: -1 }]}>
        <Image image={image} x={0} y={0} width={baseW} height={h} fit="contain" />
      </Group>
    );
  }
  return <Image image={image} x={x} y={y} width={baseW} height={h} fit="contain" />;
}

function TreeLayer({ image, width, floor, scrollX }) {
  if (!image) return null;
  const trees = visibleScenery(TREES, scrollX, width, PARALLAX.trees);
  const bushes = visibleScenery(BUSHES, scrollX, width, PARALLAX.bushes);
  return (
    <Group>
      {trees.map((tree) => (
        <TreeSprite
          key={tree.key}
          image={image}
          x={tree.x}
          floor={floor}
          scale={tree.scale}
          flip={tree.flip}
        />
      ))}
      {bushes.map((bush) => (
        <TreeSprite
          key={bush.key}
          image={image}
          x={bush.x}
          floor={floor}
          scale={bush.scale}
          flip={bush.flip}
        />
      ))}
    </Group>
  );
}

// Single sprite asset — rotates with velocity for a natural flap arc.
function Bird({ image, x, y, r, velocity }) {
  if (!image) return null;
  const angle = Math.max(-0.35, Math.min(1.05, (velocity || 0) * 0.0014));
  const aspect = image.height() / image.width();
  const w = r * 4.2;
  const h = w * aspect;
  return (
    <Group transform={[{ translateX: x }, { translateY: y }, { rotate: angle }]}>
      <Image image={image} x={-w * 0.38} y={-h * 0.42} width={w} height={h} fit="contain" />
    </Group>
  );
}

export default function FlappySession({ challenge, onClose, onFinish }) {
  const { width, height } = useWindowDimensions();
  const birdImage = useImage(BIRD_SPRITE);
  const cloudImage = useImage(CLOUD_SPRITE);
  const treeImage = useImage(TREE_SPRITE);
  const hillsImage = useImage(HILLS_SPRITE);
  const makeGame = () => createGame({ ...DEFAULT_CONFIG, width, height });

  const [phase, setPhase] = useState("intro"); // intro | playing | gameover | complete
  const [game, setGame] = useState(makeGame);
  const [attemptScores, setAttemptScores] = useState([]);

  const gameRef = useRef(game);
  const rafRef = useRef(null);
  const lastRef = useRef(0);
  const submittedRef = useRef(false);

  const currentAttempt = attemptScores.length + (phase === "playing" ? 1 : 0);
  const totalPoints = attemptScores.reduce((sum, score) => sum + score, 0);
  const allAttemptsDone = attemptScores.length >= FLAPPY_MAX_ATTEMPTS;

  useEffect(() => {
    if (phase !== "complete" || submittedRef.current) return undefined;
    submittedRef.current = true;
    const timer = setTimeout(() => {
      onFinish?.(totalPoints);
    }, 1600);
    return () => clearTimeout(timer);
  }, [phase, totalPoints, onFinish]);

  useEffect(() => {
    preloadFlappySounds();
    return () => {
      unloadFlappySounds();
    };
  }, []);

  useEffect(() => {
    gameRef.current = game;
  }, [game]);

  useEffect(() => {
    if (phase !== "playing") return undefined;
    lastRef.current = 0;
    const step = (now) => {
      if (!lastRef.current) lastRef.current = now;
      const dt = Math.min((now - lastRef.current) / 1000, 0.05);
      lastRef.current = now;
      const next = tick(gameRef.current, dt);
      gameRef.current = next;
      setGame(next);
      if (!next.alive) {
        setAttemptScores((prev) => {
          const updated = [...prev, next.score];
          if (updated.length >= FLAPPY_MAX_ATTEMPTS) {
            setPhase("complete");
          } else {
            setPhase("gameover");
          }
          return updated;
        });
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [phase]);

  const startRun = () => {
    if (submittedRef.current || allAttemptsDone) return;
    const fresh = makeGame();
    gameRef.current = fresh;
    setGame(fresh);
    setPhase("playing");
  };

  const onTap = () => {
    if (phase === "intro") {
      startRun();
      return;
    }
    if (phase === "playing") {
      const next = flap(gameRef.current);
      gameRef.current = next;
      setGame(next);
      playFlapSound();
    }
  };

  const c = game.config;
  const floor = c.height - (c.groundHeight || 0);
  const lastRunScore = attemptScores[attemptScores.length - 1] ?? 0;

  return (
    <View style={styles.fill}>
      <Pressable style={StyleSheet.absoluteFill} onPressIn={onTap}>
        <Canvas style={StyleSheet.absoluteFill}>
          <Sky width={width} height={height} floor={floor} />
          <HillsLayer image={hillsImage} width={width} floor={floor} scrollX={game.scrollX || 0} />
          <CloudLayer image={cloudImage} width={width} floor={floor} scrollX={game.scrollX || 0} />
          <TreeLayer image={treeImage} width={width} floor={floor} scrollX={game.scrollX || 0} />
          {game.pipes.map((p, i) => (
            <Pipe key={i} p={p} c={c} floor={floor} />
          ))}
          <Ground width={width} top={floor} height={c.groundHeight || 0} />
          <Bird image={birdImage} x={c.birdX} y={game.birdY} r={c.birdRadius} velocity={game.velocity} />
        </Canvas>
      </Pressable>

      <View style={styles.topBar} pointerEvents="box-none">
        <Pressable onPress={() => { tapHaptic(); onClose?.(); }} style={styles.iconBtn} hitSlop={12}>
          <Ionicons name="close" size={24} color="#FFFFFF" />
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>
          {challenge?.type ?? "Flappy"}
        </Text>
        <View style={styles.attemptPill} pointerEvents="none">
          <Text style={styles.attemptPillText}>
            {allAttemptsDone ? "3/3" : `${Math.min(currentAttempt, FLAPPY_MAX_ATTEMPTS)}/${FLAPPY_MAX_ATTEMPTS}`}
          </Text>
        </View>
      </View>

      {phase === "playing" && (
        <View style={styles.scoreWrap} pointerEvents="none">
          <Text style={styles.scoreValue}>{game.score}</Text>
          {game.score >= HARD_MODE_SCORE ? (
            <Text style={styles.hardModeLabel}>HARD MODE</Text>
          ) : null}
        </View>
      )}

      {phase === "intro" && (
        <View style={styles.center} pointerEvents="none">
          <Text style={styles.bigHint}>TAP TO FLAP</Text>
          <Text style={styles.subHint}>
            Best of 3 runs. Most total points wins the pot.
          </Text>
        </View>
      )}

      {phase === "gameover" && (
        <View style={styles.doneCard}>
          <View style={styles.doneInner}>
            <Text style={styles.gameOverText}>RUN OVER</Text>
            <View style={styles.scorePanel}>
              <View style={styles.scoreRow}>
                <Text style={styles.scoreLabel}>THIS RUN</Text>
                <Text style={styles.scoreNum}>{lastRunScore}</Text>
              </View>
              <View style={styles.scorePanelDivider} />
              <View style={styles.scoreRow}>
                <Text style={styles.scoreLabel}>TOTAL</Text>
                <Text style={styles.scoreNum}>{totalPoints}</Text>
              </View>
              <View style={styles.scorePanelDivider} />
              <View style={styles.scoreRow}>
                <Text style={styles.scoreLabel}>ATTEMPTS</Text>
                <Text style={styles.scoreNum}>{attemptScores.length}/{FLAPPY_MAX_ATTEMPTS}</Text>
              </View>
            </View>
            <Pressable style={[styles.retroBtn, styles.retroBtnPrimary]} onPress={() => { tapHaptic(); startRun(); }}>
              <Text style={styles.retroBtnText}>NEXT ATTEMPT</Text>
            </Pressable>
          </View>
        </View>
      )}

      {phase === "complete" && (
        <View style={styles.doneCard}>
          <View style={styles.doneInner}>
            <Text style={styles.gameOverText}>ALL 3 DONE</Text>
            <View style={styles.scorePanel}>
              {attemptScores.map((score, i) => (
                <View key={i}>
                  {i > 0 ? <View style={styles.scorePanelDivider} /> : null}
                  <View style={styles.scoreRow}>
                    <Text style={styles.scoreLabel}>RUN {i + 1}</Text>
                    <Text style={styles.scoreNum}>{score}</Text>
                  </View>
                </View>
              ))}
              <View style={styles.scorePanelDivider} />
              <View style={styles.scoreRow}>
                <Text style={styles.scoreLabel}>TOTAL</Text>
                <Text style={styles.scoreNum}>{totalPoints}</Text>
              </View>
            </View>
            <Pressable style={[styles.retroBtn, styles.retroBtnPrimary]} disabled>
              <Text style={styles.retroBtnText}>SUBMITTING SCORE…</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: SKY },
  center: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", paddingHorizontal: 40 },
  topBar: {
    position: "absolute",
    top: 58,
    left: 20,
    right: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  attemptPill: {
    minWidth: 40,
    height: 40,
    borderRadius: 20,
    paddingHorizontal: 10,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  attemptPillText: {
    fontFamily: FONT_BOLD,
    fontSize: 13,
    color: "#FFFFFF",
    letterSpacing: 0.5,
  },
  title: {
    color: "#FFFFFF",
    fontFamily: FONT_BOLD,
    fontSize: 15,
    textShadowColor: "rgba(0,0,0,0.45)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 0,
  },
  scoreWrap: { position: "absolute", top: 130, left: 0, right: 0, alignItems: "center" },
  scoreValue: {
    fontFamily: FONT_DISPLAY,
    fontSize: 92,
    color: "#FFFFFF",
    textShadowColor: "#000000",
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 0,
  },
  hardModeLabel: {
    fontFamily: FONT_BOLD,
    fontSize: 12,
    color: "#FFE066",
    letterSpacing: 2,
    marginTop: 4,
    textShadowColor: "#000000",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 0,
  },
  bigHint: {
    fontFamily: FONT_DISPLAY,
    fontSize: 44,
    color: "#FFFFFF",
    letterSpacing: 1,
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 0,
  },
  subHint: {
    fontFamily: FONT_MEDIUM,
    fontSize: 14,
    color: "#FFFFFF",
    textAlign: "center",
    marginTop: 10,
    lineHeight: 22,
    textShadowColor: "rgba(0,0,0,0.35)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  doneCard: {
    position: "absolute",
    bottom: 48,
    left: 24,
    right: 24,
    backgroundColor: PANEL_BG,
    borderRadius: 16,
    borderWidth: 4,
    borderColor: PANEL_FRAME,
    padding: 6,
    shadowColor: "#000000",
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  doneInner: {
    borderWidth: 3,
    borderColor: PANEL_INNER,
    borderRadius: 11,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 20,
  },
  gameOverText: {
    fontFamily: FONT_DISPLAY,
    fontSize: 40,
    color: BEAK,
    textAlign: "center",
    letterSpacing: 1,
    textShadowColor: PANEL_FRAME,
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 0,
    marginBottom: 16,
  },
  scorePanel: {
    backgroundColor: SCORE_BG,
    borderRadius: 10,
    borderWidth: 3,
    borderColor: SCORE_FRAME,
    paddingVertical: 8,
    paddingHorizontal: 18,
    marginBottom: 18,
  },
  scoreRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 5 },
  scorePanelDivider: { height: 2, backgroundColor: SCORE_FRAME, opacity: 0.4 },
  scoreLabel: { fontFamily: FONT_BOLD, fontSize: 12, color: BEAK, letterSpacing: 1.5 },
  scoreNum: { fontFamily: FONT_DISPLAY, fontSize: 30, color: PANEL_FRAME },
  retroBtn: {
    height: 54,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    borderBottomWidth: 5,
    marginTop: 10,
  },
  retroBtnPrimary: { backgroundColor: BEAK, borderColor: BEAK_DARK },
  retroBtnSecondary: { backgroundColor: BTN_GREEN, borderColor: BTN_GREEN_DARK },
  retroBtnText: {
    fontFamily: FONT_BOLD,
    fontSize: 15,
    letterSpacing: 1,
    color: "#FFFFFF",
    textShadowColor: PANEL_FRAME,
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 0,
  },
});
