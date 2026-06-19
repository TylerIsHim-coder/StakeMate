import {
  createGame,
  canPlace,
  placePiece,
  clearCompletedLines,
  computePlacementScore,
  hasAnyValidMove,
  createEmptyGrid,
  GRID_SIZE,
  fillTray,
  colorForShape,
  previewPlacementClears,
  computeDanger,
  pieceFromShape,
  SHAPES,
} from "./blockEngine";

function pieceFits(grid, piece) {
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (canPlace(grid, piece, r, c)) return true;
    }
  }
  return false;
}

describe("computePlacementScore", () => {
  test("awards cell, row, column, and combo bonuses", () => {
    expect(computePlacementScore(4, 0, 0)).toBe(4);
    expect(computePlacementScore(4, 1, 0)).toBe(14);
    expect(computePlacementScore(4, 1, 1)).toBe(74);
    expect(computePlacementScore(2, 2, 0)).toBe(72);
  });
});

describe("canPlace", () => {
  test("rejects out of bounds", () => {
    const grid = createEmptyGrid();
    const piece = { cells: [[0, 0], [0, 1]], color: "#fff" };
    expect(canPlace(grid, piece, 0, GRID_SIZE - 1)).toBe(false);
  });
});

describe("clearCompletedLines", () => {
  test("clears full row and column separately", () => {
    const grid = createEmptyGrid();
    for (let c = 0; c < GRID_SIZE; c++) grid[3][c] = "#a";
    const result = clearCompletedLines(grid);
    expect(result.rowsCleared).toBe(1);
    expect(result.colsCleared).toBe(0);
  });
});

describe("colorForShape", () => {
  test("uses tetris palette", () => {
    expect(colorForShape("Z4")).toBe("#F00000");
    expect(colorForShape("2x2")).toBe("#F0F000");
  });
});

describe("placePiece", () => {
  test("clears used tray slot without refilling until all three are placed", () => {
    const game = createGame({ rng: () => 0.1 });
    const usedUid = game.tray[0].uid;
    let placed = false;
    for (let r = 0; r < GRID_SIZE && !placed; r++) {
      for (let c = 0; c < GRID_SIZE && !placed; c++) {
        const result = placePiece(game, 0, r, c);
        if (result.placed) {
          placed = true;
          expect(result.state.tray[0]).toBeNull();
          expect(result.state.tray[1]).not.toBeNull();
          expect(result.state.tray[2]).not.toBeNull();
          expect(result.trayRefilled).toBe(false);
          expect(result.state.tray.some((p) => p?.uid === usedUid)).toBe(false);
        }
      }
    }
    expect(placed).toBe(true);
  });

  test("refills tray after all three pieces are placed", () => {
    let game = createGame({ rng: () => 0.1 });
    for (let i = 0; i < 3; i++) {
      const piece = game.tray.find(Boolean);
      const trayIndex = game.tray.indexOf(piece);
      let placed = false;
      for (let r = 0; r < GRID_SIZE && !placed; r++) {
        for (let c = 0; c < GRID_SIZE && !placed; c++) {
          const result = placePiece(game, trayIndex, r, c);
          if (result.placed) {
            placed = true;
            game = result.state;
            if (i === 2) expect(result.trayRefilled).toBe(true);
          }
        }
      }
      expect(placed).toBe(true);
    }
    expect(game.tray.filter(Boolean).length).toBe(3);
  });

  test("updates high score", () => {
    let game = createGame({ rng: () => 0.05 });
    for (let c = 0; c < GRID_SIZE; c++) {
      game.grid[0][c] = "#x";
    }
    const piece = { uid: 99, id: "1x1", cells: [[0, 0]], color: "#f00" };
    game = { ...game, tray: [piece, ...game.tray.slice(1)] };
    const result = placePiece(game, 0, 1, 0);
    expect(result.placed).toBe(true);
    expect(result.state.highScore).toBeGreaterThanOrEqual(result.state.score);
  });

  test("ends game when no valid moves remain", () => {
    const grid = createEmptyGrid().map((row) => row.map(() => "#x"));
    grid[7][7] = null;
    const piece = { uid: 1, id: "2x2", cells: [[0, 0], [0, 1], [1, 0], [1, 1]], color: "#f00" };
    const game = {
      ...createGame(),
      grid,
      tray: [piece, null, null],
      score: 10,
    };
    const result = placePiece(game, 0, 6, 6);
    expect(result.placed).toBe(false);

    const game2 = { ...game, grid: createEmptyGrid().map((row) => row.map(() => "#x")) };
    const big = { uid: 2, id: "1x1", cells: [[0, 0]], color: "#f00" };
    const blocked = { ...game2, tray: [big, null, null] };
    expect(hasAnyValidMove(blocked.grid, blocked.tray)).toBe(false);
  });
});

describe("previewPlacementClears", () => {
  test("predicts row and column clears before placement", () => {
    const grid = createEmptyGrid();
    for (let c = 0; c < GRID_SIZE - 1; c++) grid[3][c] = "#a";
    for (let r = 0; r < GRID_SIZE - 1; r++) grid[r][5] = "#b";
    const rowPiece = { uid: 1, id: "1x1", cells: [[0, 0]], color: "#f00" };
    const rowPreview = previewPlacementClears(grid, rowPiece, 3, GRID_SIZE - 1);
    expect(rowPreview.rows).toContain(3);

    const colPiece = { uid: 2, id: "1x1", cells: [[0, 0]], color: "#0f0" };
    const colPreview = previewPlacementClears(grid, colPiece, GRID_SIZE - 1, 5);
    expect(colPreview.cols).toContain(5);
  });

  test("returns empty preview for invalid placement", () => {
    const grid = createEmptyGrid().map((row) => row.map(() => "#x"));
    const piece = { uid: 1, id: "1x1", cells: [[0, 0]], color: "#f00" };
    const preview = previewPlacementClears(grid, piece, 0, 0);
    expect(preview.rows).toEqual([]);
    expect(preview.cols).toEqual([]);
  });
});

describe("fillTray smart generation", () => {
  test("returns three pieces on an empty board", () => {
    const grid = createEmptyGrid();
    const tray = fillTray(grid, () => 0.2);
    expect(tray).toHaveLength(3);
    expect(tray.every(Boolean)).toBe(true);
  });

  test("gives placeable rescue pieces on a crowded board", () => {
    const grid = createEmptyGrid().map((row) => row.map(() => "#x"));
    grid[3][3] = null;
    grid[3][4] = null;
    expect(computeDanger(grid)).toBeGreaterThanOrEqual(2);

    const tray = fillTray(grid, () => 0.5);
    expect(hasAnyValidMove(grid, tray)).toBe(true);
    expect(tray.every((piece) => pieceFits(grid, piece))).toBe(true);
  });

  test("rescue tray can include line-clearing pieces when board is tight", () => {
    const grid = createEmptyGrid();
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < 6; c++) grid[r][c] = "#a";
    }
    for (let c = 0; c < GRID_SIZE - 1; c++) grid[7][c] = "#a";

    expect(computeDanger(grid)).toBeGreaterThanOrEqual(1);
    const tray = fillTray(grid, () => 0.05);
    expect(hasAnyValidMove(grid, tray)).toBe(true);
    expect(tray.some((piece) => pieceFits(grid, piece))).toBe(true);
  });

  test("guarantees at least one valid move after refill", () => {
    const grid = createEmptyGrid();
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if ((r + c) % 2 === 0) grid[r][c] = "#a";
      }
    }
    const tray = fillTray(grid, () => 0.99);
    expect(hasAnyValidMove(grid, tray)).toBe(true);
  });
});

describe("hasAnyValidMove", () => {
  test("returns false on full board", () => {
    const grid = createEmptyGrid().map((row) => row.map(() => "#x"));
    expect(hasAnyValidMove(grid, fillTray(grid, () => 0))).toBe(false);
  });

  test("ignores empty tray slots", () => {
    const grid = createEmptyGrid();
    const piece = { uid: 1, id: "1x1", cells: [[0, 0]], color: "#f00" };
    expect(hasAnyValidMove(grid, [piece, null, null])).toBe(true);
  });
});
