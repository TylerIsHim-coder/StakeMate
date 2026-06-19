// Block Blast session — Tetris-themed drag & drop, single-attempt challenge.
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  PanResponder,
  Platform,
  Pressable,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import {
  GRID_SIZE,
  canPlace,
  createGame,
  ghostCells,
  pieceBounds,
  placePiece,
  previewPlacementClears,
  snapAnchor,
} from "./blockEngine";

const FONT_DISPLAY = "Anton_400Regular";
const FONT_BOLD = "PlusJakartaSans_700Bold";
const FONT_MEDIUM = "PlusJakartaSans_500Medium";

const GAP = 3;
const DRAG_LIFT = 72;
const RAINBOW = ["#FF1744", "#FF9100", "#FFEA00", "#00E676", "#00B0FF", "#651FFF", "#D500F9"];

const TETRIS = {
  bg: "#0A1240",
  board: "#101C52",
  cellEmpty: "#162560",
  cellBorder: "#2A3F8F",
  text: "#E8EEFF",
  textMuted: "#7B8EC8",
  accent: "#00F0F0",
  flash: "#FFFFFF",
};

function hapticLight() {
  if (Platform.OS === "web") return;
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

function hapticSuccess() {
  if (Platform.OS === "web") return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

function hapticError() {
  if (Platform.OS === "web") return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}

function lighten(hex, amount = 0.35) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 255 * amount);
  const g = Math.min(255, ((n >> 8) & 255) + 255 * amount);
  const b = Math.min(255, (n & 255) + 255 * amount);
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

function darken(hex, amount = 0.35) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, ((n >> 16) & 255) * (1 - amount));
  const g = Math.max(0, ((n >> 8) & 255) * (1 - amount));
  const b = Math.max(0, (n & 255) * (1 - amount));
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

function rainbowColorForCell(r, c, clearRows, clearCols) {
  if (clearRows.has(r)) return RAINBOW[c % RAINBOW.length];
  if (clearCols.has(c)) return RAINBOW[r % RAINBOW.length];
  return null;
}

function TetrisCell({ color, size, ghost, invalid, preview }) {
  const inset = Math.max(2, Math.floor(size * 0.16));
  if (!color) {
    return (
      <View
        style={[
          styles.cellEmpty,
          { width: size, height: size, backgroundColor: TETRIS.cellEmpty, borderColor: TETRIS.cellBorder },
        ]}
      />
    );
  }
  const fill = invalid ? "#FF6B6B" : color;
  const opacity = preview ? 0.92 : ghost ? (invalid ? 0.55 : 0.5) : 1;
  return (
    <View
      style={[
        styles.cellOuter,
        {
          width: size,
          height: size,
          opacity,
          backgroundColor: darken(fill, 0.45),
          borderColor: lighten(fill, 0.15),
        },
      ]}
    >
      <View
        style={[
          styles.cellInner,
          {
            margin: inset,
            backgroundColor: fill,
            borderColor: lighten(fill, 0.35),
          },
        ]}
      />
    </View>
  );
}

function PieceShape({ piece, cellSize, gap = GAP, ghost, invalid }) {
  if (!piece) return null;
  const { rows, cols } = pieceBounds(piece.cells);
  const width = cols * cellSize + (cols - 1) * gap;
  const height = rows * cellSize + (rows - 1) * gap;
  const step = cellSize + gap;
  return (
    <View style={{ width, height }}>
      {piece.cells.map(([r, c]) => (
        <View
          key={`${r}-${c}`}
          style={{ position: "absolute", left: c * step, top: r * step }}
        >
          <TetrisCell size={cellSize} color={piece.color} ghost={ghost} invalid={invalid} />
        </View>
      ))}
    </View>
  );
}

function piecePixelSize(piece, cellSize, gap = GAP) {
  const { rows, cols } = pieceBounds(piece.cells);
  return {
    width: cols * cellSize + (cols - 1) * gap,
    height: rows * cellSize + (rows - 1) * gap,
  };
}

function DraggableTrayPiece({ piece, index, cellSize, disabled, isDragging, onDragStart, onDragMove, onDragEnd }) {
  const pieceRef = useRef(piece);
  const indexRef = useRef(index);
  const disabledRef = useRef(disabled);
  const callbacksRef = useRef({ onDragStart, onDragMove, onDragEnd });

  pieceRef.current = piece;
  indexRef.current = index;
  disabledRef.current = disabled;
  callbacksRef.current = { onDragStart, onDragMove, onDragEnd };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !disabledRef.current && pieceRef.current != null,
      onMoveShouldSetPanResponder: () => !disabledRef.current && pieceRef.current != null,
      onPanResponderGrant: (_, gesture) => {
        const p = pieceRef.current;
        if (!p) return;
        callbacksRef.current.onDragStart(indexRef.current, p, gesture.moveX, gesture.moveY);
        hapticLight();
      },
      onPanResponderMove: (_, gesture) => {
        callbacksRef.current.onDragMove(gesture.moveX, gesture.moveY, pieceRef.current);
      },
      onPanResponderRelease: (_, gesture) => {
        callbacksRef.current.onDragEnd(
          gesture.moveX,
          gesture.moveY,
          indexRef.current,
          pieceRef.current
        );
      },
      onPanResponderTerminate: () => {
        callbacksRef.current.onDragEnd(null, null, indexRef.current, pieceRef.current);
      },
    })
  ).current;

  if (!piece) {
    return <View style={[styles.traySlot, { minWidth: cellSize * 4, minHeight: cellSize * 3 }]} />;
  }

  return (
    <View
      style={[
        styles.traySlot,
        disabled && styles.trayDisabled,
        isDragging && styles.trayDragging,
      ]}
      {...panResponder.panHandlers}
    >
      <PieceShape piece={piece} cellSize={cellSize} />
    </View>
  );
}

export default function BlockSession({ challenge, onClose, onFinish }) {
  const { width, height } = useWindowDimensions();
  const boardWidth = Math.min(width - 24, 400);
  const cellSize = Math.floor((boardWidth - GAP * (GRID_SIZE - 1)) / GRID_SIZE);
  const trayCell = Math.max(18, Math.floor(cellSize * 0.5));

  const boardRef = useRef(null);
  const boardOrigin = useRef({ x: 0, y: 0 });
  const sessionHigh = useRef(0);
  const gameRef = useRef(createGame());
  const animatingRef = useRef(false);

  const [phase, setPhase] = useState("intro");
  const [game, setGame] = useState(() => createGame());
  const [displayGrid, setDisplayGrid] = useState(() => createGame().grid);
  const [finalScore, setFinalScore] = useState(0);
  const [dragPiece, setDragPiece] = useState(null);
  const [dragPos, setDragPos] = useState(null);
  const [hover, setHover] = useState(null);
  const [flashCells, setFlashCells] = useState([]);
  const flashAnim = useRef(new Animated.Value(0)).current;
  const floatScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    gameRef.current = game;
  }, [game]);

  const runHigh = Math.max(sessionHigh.current, game.highScore);
  const inputLocked = phase !== "playing" || game.gameOver || animatingRef.current;

  const measureBoard = useCallback(() => {
    boardRef.current?.measureInWindow((x, y) => {
      boardOrigin.current = { x, y };
    });
  }, []);

  const boardLocalFromPage = useCallback((pageX, pageY) => ({
    x: pageX - boardOrigin.current.x,
    y: pageY - boardOrigin.current.y - DRAG_LIFT,
  }), []);

  const startRun = () => {
    animatingRef.current = false;
    const fresh = createGame({ highScore: sessionHigh.current });
    gameRef.current = fresh;
    setGame(fresh);
    setDisplayGrid(fresh.grid);
    setHover(null);
    setDragPiece(null);
    setDragPos(null);
    setFlashCells([]);
    setFinalScore(0);
    setPhase("playing");
  };

  const endRun = (score) => {
    sessionHigh.current = Math.max(sessionHigh.current, score);
    setFinalScore(score);
    setHover(null);
    setDragPiece(null);
    setDragPos(null);
    setPhase("complete");
  };

  const runClearAnimation = (clearedCells, placedGrid, finalState, onDone) => {
    animatingRef.current = true;
    setDisplayGrid(placedGrid);
    setFlashCells(clearedCells);
    flashAnim.setValue(0);
    Animated.sequence([
      Animated.timing(flashAnim, { toValue: 1, duration: 120, useNativeDriver: true }),
      Animated.timing(flashAnim, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start(() => {
      animatingRef.current = false;
      setFlashCells([]);
      setDisplayGrid(finalState.grid);
      gameRef.current = finalState;
      setGame(finalState);
      hapticSuccess();
      onDone(finalState);
    });
  };

  const tryPlace = (trayIndex, row, col) => {
    if (animatingRef.current) return;

    const current = gameRef.current;
    const result = placePiece(current, trayIndex, row, col);
    if (!result.placed) {
      hapticError();
      return;
    }

    const finish = (finalState) => {
      if (finalState.gameOver) endRun(finalState.score);
    };

    if (result.clearedCells.length > 0) {
      const duringClear = { ...result.state, grid: result.placedGrid };
      gameRef.current = duringClear;
      setGame(duringClear);
      setDisplayGrid(result.placedGrid);
      runClearAnimation(result.clearedCells, result.placedGrid, result.state, finish);
    } else {
      gameRef.current = result.state;
      setGame(result.state);
      setDisplayGrid(result.state.grid);
      hapticLight();
      finish(result.state);
    }
  };

  const updateHover = (pageX, pageY, piece) => {
    if (pageX == null || pageY == null || !piece || animatingRef.current) {
      setHover(null);
      return;
    }
    const { x: localX, y: localY } = boardLocalFromPage(pageX, pageY);
    const anchor = snapAnchor(piece, localX, localY, cellSize, GAP);
    if (!anchor) {
      setHover(null);
      return;
    }
    const valid = canPlace(gameRef.current.grid, piece, anchor.row, anchor.col);
    const clearPreview = valid
      ? previewPlacementClears(gameRef.current.grid, piece, anchor.row, anchor.col)
      : { rows: [], cols: [], cells: [] };
    setHover({
      ...anchor,
      valid,
      cells: ghostCells(piece, anchor.row, anchor.col),
      clearRows: clearPreview.rows,
      clearCols: clearPreview.cols,
    });
  };

  const handleDragStart = (index, piece, pageX, pageY) => {
    setDragPiece({ index, piece });
    setDragPos({ x: pageX, y: pageY });
    floatScale.setValue(1);
    Animated.spring(floatScale, { toValue: 1.06, useNativeDriver: true, friction: 7 }).start();
    updateHover(pageX, pageY, piece);
  };

  const handleDragMove = (pageX, pageY, piece) => {
    setDragPos({ x: pageX, y: pageY });
    updateHover(pageX, pageY, piece);
  };

  const handleDragEnd = (pageX, pageY, index, piece) => {
    setDragPiece(null);
    setDragPos(null);
    setHover(null);
    floatScale.setValue(1);

    if (pageX == null || animatingRef.current || !piece) return;

    measureBoard();
    const { x: localX, y: localY } = boardLocalFromPage(pageX, pageY);
    const anchor = snapAnchor(piece, localX, localY, cellSize, GAP);
    if (anchor && canPlace(gameRef.current.grid, piece, anchor.row, anchor.col)) {
      tryPlace(index, anchor.row, anchor.col);
    } else {
      hapticError();
    }
  };

  const ghostKeys = new Set(hover?.cells?.map(([r, c]) => `${r},${c}`) ?? []);
  const flashSet = new Set(flashCells);
  const clearRows = new Set(hover?.valid ? hover.clearRows ?? [] : []);
  const clearCols = new Set(hover?.valid ? hover.clearCols ?? [] : []);

  const floatingPiece = dragPiece?.piece ?? null;
  const floatSize = floatingPiece ? piecePixelSize(floatingPiece, cellSize) : null;

  return (
    <SafeAreaView style={styles.fill}>
      <StatusBar barStyle="light-content" backgroundColor={TETRIS.bg} />
      <View style={styles.topBar}>
        <Pressable onPress={() => { hapticLight(); onClose?.(); }} hitSlop={12} style={styles.iconBtn}>
          <Ionicons name="close" size={22} color={TETRIS.text} />
        </Pressable>
        <View style={styles.topBest}>
          <Text style={styles.scoreLabel}>BEST</Text>
          <Text style={styles.highValue}>{runHigh}</Text>
        </View>
      </View>
      <View style={styles.scoreBlock} pointerEvents="none">
        <Text style={styles.scoreLabel}>SCORE</Text>
        <View style={styles.scoreValueWrap}>
          <Text style={styles.scoreValue}>{phase === "playing" ? game.score : finalScore}</Text>
        </View>
      </View>

      <View style={[styles.body, { minHeight: height * 0.62 }]}>
        <View style={styles.boardSection}>
          <View
            ref={boardRef}
            onLayout={measureBoard}
            style={[styles.board, { width: boardWidth + 16, gap: GAP }]}
          >
            <View style={[styles.boardInner, { width: boardWidth, gap: GAP }]}>
              {displayGrid.map((row, r) => (
                <View key={`row-${r}`} style={[styles.boardRow, { gap: GAP }]}>
                  {row.map((color, c) => {
                    const key = `${r},${c}`;
                    const isGhost = ghostKeys.has(key);
                    const isFlash = flashSet.has(key);
                    const rainbow = rainbowColorForCell(r, c, clearRows, clearCols);
                    return (
                      <View key={`cell-${r}-${c}`} style={{ width: cellSize, height: cellSize }}>
                        <TetrisCell size={cellSize} color={color} />
                        {rainbow ? (
                          <View style={StyleSheet.absoluteFill} pointerEvents="none">
                            <TetrisCell size={cellSize} color={rainbow} preview />
                          </View>
                        ) : null}
                        {isGhost && !rainbow ? (
                          <View style={StyleSheet.absoluteFill} pointerEvents="none">
                            <TetrisCell
                              size={cellSize}
                              color={dragPiece?.piece?.color ?? "#888"}
                              ghost
                              invalid={!hover?.valid}
                            />
                          </View>
                        ) : null}
                        {isGhost && rainbow ? (
                          <View style={StyleSheet.absoluteFill} pointerEvents="none">
                            <TetrisCell size={cellSize} color={rainbow} preview />
                          </View>
                        ) : null}
                        {isFlash ? (
                          <Animated.View
                            pointerEvents="none"
                            style={[
                              styles.flashOverlay,
                              {
                                width: cellSize,
                                height: cellSize,
                                opacity: flashAnim.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.95] }),
                                transform: [{
                                  scale: flashAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }),
                                }],
                              },
                            ]}
                          />
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              ))}
            </View>
          </View>
        </View>

        <View style={styles.tray}>
          {game.tray.map((piece, i) => (
            <DraggableTrayPiece
              key={`tray-${i}-${piece?.uid ?? "empty"}`}
              piece={piece}
              index={i}
              cellSize={trayCell}
              disabled={inputLocked || (dragPiece != null && dragPiece.index !== i)}
              isDragging={dragPiece?.index === i}
              onDragStart={handleDragStart}
              onDragMove={handleDragMove}
              onDragEnd={handleDragEnd}
            />
          ))}
        </View>
      </View>

      {floatingPiece && dragPos && floatSize ? (
        <View style={styles.floatLayer} pointerEvents="none">
          <Animated.View
            style={{
              position: "absolute",
              left: dragPos.x - floatSize.width / 2,
              top: dragPos.y - floatSize.height / 2 - DRAG_LIFT,
              transform: [{ scale: floatScale }],
              shadowColor: "#000",
              shadowOpacity: 0.45,
              shadowRadius: 12,
              shadowOffset: { width: 0, height: 6 },
              elevation: 12,
            }}
          >
            <PieceShape piece={floatingPiece} cellSize={cellSize} />
          </Animated.View>
        </View>
      ) : null}

      {phase === "intro" && (
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Block Blast</Text>
            <Text style={styles.modalBody}>
              Drag pieces onto the board. Clear rows and columns to score. Place all 3 pieces to get a fresh set. Game over when nothing fits.
            </Text>
            <Pressable style={styles.primaryBtn} onPress={() => { hapticLight(); startRun(); }}>
              <Text style={styles.primaryBtnText}>Play</Text>
            </Pressable>
          </View>
        </View>
      )}

      {phase === "complete" && (
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Game Over</Text>
            <View style={styles.modalScoreWrap}>
              <Text style={styles.modalScore}>{finalScore}</Text>
            </View>
            <Text style={styles.modalSub}>Final score</Text>
            <Pressable style={styles.primaryBtn} onPress={() => { hapticLight(); onFinish?.(finalScore); }}>
              <Text style={styles.primaryBtnText}>Submit score</Text>
            </Pressable>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: TETRIS.bg },
  topBar: {
    width: "100%",
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "android" ? 8 : 4,
  },
  topBest: { alignItems: "flex-end" },
  scoreBlock: {
    alignItems: "center",
    paddingTop: 6,
    paddingBottom: 8,
    overflow: "visible",
  },
  scoreValueWrap: {
    overflow: "visible",
    paddingTop: 6,
    paddingBottom: 4,
  },
  iconBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  scoreLabel: { fontFamily: FONT_BOLD, fontSize: 10, color: TETRIS.textMuted, letterSpacing: 1.4, marginBottom: 4 },
  scoreValue: {
    fontFamily: FONT_DISPLAY,
    fontSize: 52,
    color: TETRIS.text,
    lineHeight: 72,
    includeFontPadding: false,
  },
  highValue: { fontFamily: FONT_BOLD, fontSize: 18, color: TETRIS.text, marginTop: 2 },
  body: {
    flex: 1,
    width: "100%",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 12,
    paddingBottom: 40,
  },
  boardSection: {
    alignItems: "center",
    width: "100%",
    marginTop: 8,
  },
  board: {
    padding: 8,
    borderRadius: 12,
    backgroundColor: TETRIS.board,
    borderWidth: 2,
    borderColor: "#243878",
  },
  boardInner: {},
  boardRow: { flexDirection: "row" },
  cellEmpty: { borderRadius: 4, borderWidth: 1 },
  cellOuter: { borderRadius: 4, borderWidth: 1, overflow: "hidden" },
  cellInner: { flex: 1, borderRadius: 2, borderWidth: 1 },
  flashOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    backgroundColor: TETRIS.flash,
    borderRadius: 4,
  },
  tray: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    width: "100%",
    paddingHorizontal: 8,
    paddingTop: 20,
    minHeight: 130,
  },
  traySlot: { alignItems: "center", justifyContent: "center", padding: 10 },
  trayDisabled: { opacity: 0.35 },
  trayDragging: { opacity: 0.15 },
  floatLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 200,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(10,18,64,0.92)",
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
  },
  modal: {
    width: "100%",
    maxWidth: 320,
    backgroundColor: "#121E58",
    borderRadius: 20,
    borderWidth: 2,
    borderColor: "#2A3F8F",
    padding: 24,
    alignItems: "center",
    overflow: "visible",
  },
  modalTitle: {
    fontFamily: FONT_DISPLAY,
    fontSize: 32,
    color: TETRIS.accent,
    lineHeight: 44,
    includeFontPadding: false,
    marginBottom: 8,
  },
  modalBody: { fontFamily: FONT_MEDIUM, fontSize: 14, color: TETRIS.textMuted, textAlign: "center", lineHeight: 22, marginBottom: 20 },
  modalScoreWrap: {
    overflow: "visible",
    paddingTop: 10,
    paddingBottom: 6,
    marginBottom: 2,
  },
  modalScore: {
    fontFamily: FONT_DISPLAY,
    fontSize: 56,
    color: TETRIS.text,
    lineHeight: 76,
    includeFontPadding: false,
  },
  modalSub: { fontFamily: FONT_MEDIUM, fontSize: 13, color: TETRIS.textMuted, marginBottom: 16, marginTop: 4 },
  primaryBtn: {
    marginTop: 12,
    backgroundColor: TETRIS.accent,
    paddingHorizontal: 24,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
  },
  primaryBtnText: { fontFamily: FONT_BOLD, fontSize: 14, color: TETRIS.bg },
});
