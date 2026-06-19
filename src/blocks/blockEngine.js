// Block Blast puzzle logic — pure JS, fully testable.

export const GRID_SIZE = 8;
export const BLOCK_MAX_ATTEMPTS = 1;

/** Classic Tetris palette keyed by shape id. */
export const SHAPE_COLORS = {
  "1x1": "#F0F000",
  "1x2": "#00F0F0",
  "1x3": "#00F0F0",
  "2x1": "#00F0F0",
  "3x1": "#00F0F0",
  "2x2": "#F0F000",
  "2x3": "#F0F000",
  "3x2": "#F0F000",
  L3: "#F0A000",
  L3m: "#0000F0",
  L4: "#F0A000",
  L4m: "#0000F0",
  T4: "#A000F0",
  S4: "#00F000",
  Z4: "#F00000",
  plus: "#A000F0",
};

export const SHAPES = [
  { id: "1x1", cells: [[0, 0]] },
  { id: "1x2", cells: [[0, 0], [0, 1]] },
  { id: "1x3", cells: [[0, 0], [0, 1], [0, 2]] },
  { id: "2x1", cells: [[0, 0], [1, 0]] },
  { id: "3x1", cells: [[0, 0], [1, 0], [2, 0]] },
  { id: "2x2", cells: [[0, 0], [0, 1], [1, 0], [1, 1]] },
  { id: "2x3", cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]] },
  { id: "3x2", cells: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]] },
  { id: "L3", cells: [[0, 0], [1, 0], [2, 0], [2, 1]] },
  { id: "L3m", cells: [[0, 0], [1, 0], [2, 0], [0, 1]] },
  { id: "L4", cells: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]] },
  { id: "L4m", cells: [[0, 2], [1, 0], [1, 1], [1, 2]] },
  { id: "T4", cells: [[0, 0], [0, 1], [0, 2], [1, 1]] },
  { id: "S4", cells: [[0, 1], [0, 2], [1, 0], [1, 1]] },
  { id: "Z4", cells: [[0, 0], [0, 1], [1, 1], [1, 2]] },
  { id: "plus", cells: [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]] },
];

let pieceIdCounter = 0;

export function colorForShape(shapeId) {
  return SHAPE_COLORS[shapeId] ?? "#00F0F0";
}

export function createEmptyGrid() {
  return Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
}

export function randomPiece(rng = Math.random) {
  const shape = SHAPES[Math.floor(rng() * SHAPES.length)];
  return pieceFromShape(shape);
}

export function pieceFromShape(shape) {
  pieceIdCounter += 1;
  return {
    uid: pieceIdCounter,
    id: shape.id,
    cells: shape.cells.map(([r, c]) => [r, c]),
    color: colorForShape(shape.id),
  };
}

export function boardFillRatio(grid) {
  let filled = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c] !== null) filled += 1;
    }
  }
  return filled / (GRID_SIZE * GRID_SIZE);
}

export function countFittableShapes(grid) {
  let count = 0;
  for (const shape of SHAPES) {
    const piece = { cells: shape.cells.map(([r, c]) => [r, c]) };
    if (shapeHasPlacement(grid, piece)) count += 1;
  }
  return count;
}

/** 0 = comfortable, 3 = critical — player is close to getting stuck. */
export function computeDanger(grid) {
  const fill = boardFillRatio(grid);
  const fittable = countFittableShapes(grid);
  const emptyCells = GRID_SIZE * GRID_SIZE * (1 - fill);

  if (emptyCells <= 6 || fittable <= 3) return 3;
  if (fill >= 0.68 || fittable <= 6) return 2;
  if (fill >= 0.48 || fittable <= 10) return 1;
  return 0;
}

function shapeHasPlacement(grid, piece) {
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (canPlace(grid, piece, r, c)) return true;
    }
  }
  return false;
}

function countEmptyCells(grid) {
  let n = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c] === null) n += 1;
    }
  }
  return n;
}

/** Score how helpful a placement is — line clears and board relief. */
function scoreRescuePlacement(grid, piece, row, col) {
  if (!canPlace(grid, piece, row, col)) return -1;

  const placed = placePieceOnGrid(grid, piece, row, col);
  const { grid: cleared, rowsCleared, colsCleared } = clearCompletedLines(placed);

  let score = (rowsCleared + colsCleared) * 120;
  if (rowsCleared + colsCleared > 1) score += 80;
  score += countEmptyCells(cleared) * 2;
  score += countFittableShapes(cleared) * 6;
  score -= piece.cells.length;
  return score;
}

function viableShapesForGrid(grid) {
  return SHAPES.filter((shape) => {
    const piece = { cells: shape.cells.map(([r, c]) => [r, c]) };
    return shapeHasPlacement(grid, piece);
  });
}

function pickRescuePiece(grid, rng) {
  const viable = viableShapesForGrid(grid);
  if (viable.length === 0) return randomPiece(rng);

  let bestScore = -1;
  let bestShapes = [];

  for (const shape of viable) {
    const piece = { cells: shape.cells.map(([r, c]) => [r, c]) };
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const s = scoreRescuePlacement(grid, piece, r, c);
        if (s > bestScore) {
          bestScore = s;
          bestShapes = [shape];
        } else if (s === bestScore) {
          bestShapes.push(shape);
        }
      }
    }
  }

  const pool = bestScore >= 0 ? bestShapes : viable;
  const danger = computeDanger(grid);
  const sorted = [...pool].sort((a, b) => a.cells.length - b.cells.length);
  const smallPool = sorted.slice(0, Math.max(1, Math.ceil(sorted.length / 2)));
  const pickFrom = danger >= 2 ? smallPool : pool;
  return pieceFromShape(pickFrom[Math.floor(rng() * pickFrom.length)]);
}

function buildGuaranteedTray(grid, rng) {
  const tray = [pickRescuePiece(grid, rng), pickRescuePiece(grid, rng), pickRescuePiece(grid, rng)];
  if (hasAnyValidMove(grid, tray)) return tray;

  const viable = viableShapesForGrid(grid);
  if (viable.length === 0) {
    return [randomPiece(rng), randomPiece(rng), randomPiece(rng)];
  }

  const smallest = [...viable].sort((a, b) => a.cells.length - b.cells.length);
  return [
    pieceFromShape(smallest[0]),
    pieceFromShape(smallest[Math.min(1, smallest.length - 1)]),
    pieceFromShape(smallest[Math.min(2, smallest.length - 1)]),
  ];
}

/** Fill tray — random early on; rescue pieces when the board gets tight. */
export function fillTray(grid, rng = Math.random) {
  const danger = computeDanger(grid);
  const rescueSlots = danger === 3 ? 3 : danger === 2 ? 2 : danger === 1 ? 1 : 0;

  const tray = [];
  for (let i = 0; i < 3; i++) {
    const useRescue = i < rescueSlots || (danger === 0 && rng() < 0.12);
    tray.push(useRescue ? pickRescuePiece(grid, rng) : randomPiece(rng));
  }

  if (!hasAnyValidMove(grid, tray)) {
    return buildGuaranteedTray(grid, rng);
  }
  return tray;
}

export function createGame(opts = {}) {
  const rng = opts.rng || Math.random;
  const grid = createEmptyGrid();
  return {
    rng,
    grid,
    tray: fillTray(grid, rng),
    score: 0,
    highScore: opts.highScore ?? 0,
    gameOver: false,
  };
}

export function pieceBounds(cells) {
  let maxR = 0;
  let maxC = 0;
  for (const [r, c] of cells) {
    if (r > maxR) maxR = r;
    if (c > maxC) maxC = c;
  }
  return { rows: maxR + 1, cols: maxC + 1 };
}

export function canPlace(grid, piece, row, col) {
  if (!piece) return false;
  for (const [dr, dc] of piece.cells) {
    const r = row + dr;
    const c = col + dc;
    if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) return false;
    if (grid[r][c] !== null) return false;
  }
  return true;
}

/** Snap drag position to nearest grid anchor (top-left of piece). */
export function snapAnchor(piece, localX, localY, cellSize, gap) {
  if (!piece) return null;
  const step = cellSize + gap;
  const { rows, cols } = pieceBounds(piece.cells);
  const col = Math.round((localX - (cols * cellSize + (cols - 1) * gap) / 2) / step);
  const row = Math.round((localY - (rows * cellSize + (rows - 1) * gap) / 2) / step);
  return { row, col };
}

export function clearCompletedLines(grid) {
  const rowsToClear = new Set();
  const colsToClear = new Set();

  for (let r = 0; r < GRID_SIZE; r++) {
    if (grid[r].every((cell) => cell !== null)) rowsToClear.add(r);
  }
  for (let c = 0; c < GRID_SIZE; c++) {
    let full = true;
    for (let r = 0; r < GRID_SIZE; r++) {
      if (grid[r][c] === null) {
        full = false;
        break;
      }
    }
    if (full) colsToClear.add(c);
  }

  const clearedCells = [];
  if (rowsToClear.size === 0 && colsToClear.size === 0) {
    return { grid, rowsCleared: 0, colsCleared: 0, clearedCells };
  }

  const next = grid.map((row) => [...row]);
  for (const r of rowsToClear) {
    for (let c = 0; c < GRID_SIZE; c++) {
      clearedCells.push(`${r},${c}`);
      next[r][c] = null;
    }
  }
  for (const c of colsToClear) {
    for (let r = 0; r < GRID_SIZE; r++) {
      const key = `${r},${c}`;
      if (next[r][c] !== null) clearedCells.push(key);
      next[r][c] = null;
    }
  }

  return {
    grid: next,
    rowsCleared: rowsToClear.size,
    colsCleared: colsToClear.size,
    clearedCells: [...new Set(clearedCells)],
  };
}

/** +1/cell, +10/row, +10/col, +50 combo if 2+ lines cleared at once. */
export function computePlacementScore(cellsPlaced, rowsCleared, colsCleared) {
  let score = cellsPlaced;
  score += rowsCleared * 10;
  score += colsCleared * 10;
  if (rowsCleared + colsCleared > 1) score += 50;
  return score;
}

export function hasAnyValidMove(grid, tray) {
  for (const piece of tray) {
    if (!piece) continue;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (canPlace(grid, piece, r, c)) return true;
      }
    }
  }
  return false;
}

export function placePieceOnGrid(grid, piece, row, col) {
  const next = grid.map((r) => [...r]);
  for (const [dr, dc] of piece.cells) {
    next[row + dr][col + dc] = piece.color;
  }
  return next;
}

export function placePiece(state, trayIndex, row, col) {
  if (state.gameOver) return { placed: false, state };
  const piece = state.tray[trayIndex];
  if (!piece || !canPlace(state.grid, piece, row, col)) {
    return { placed: false, state };
  }

  const placedGrid = placePieceOnGrid(state.grid, piece, row, col);
  const clearResult = clearCompletedLines(placedGrid);
  const { grid: clearedGrid, rowsCleared, colsCleared, clearedCells } = clearResult;

  const points = computePlacementScore(piece.cells.length, rowsCleared, colsCleared);
  const score = state.score + points;
  const highScore = Math.max(state.highScore, score);

  const tray = [...state.tray];
  tray[trayIndex] = null;
  const nextTray = tray.every((slot) => slot === null) ? fillTray(clearedGrid, state.rng) : tray;

  const gameOver = !hasAnyValidMove(clearedGrid, nextTray);

  return {
    placed: true,
    placedGrid,
    rowsCleared,
    colsCleared,
    clearedCells,
    points,
    trayRefilled: nextTray !== tray,
    state: {
      ...state,
      grid: clearedGrid,
      tray: nextTray,
      score,
      highScore,
      gameOver,
    },
  };
}

export function findLinesToClear(grid) {
  const rows = [];
  const cols = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    if (grid[r].every((cell) => cell !== null)) rows.push(r);
  }
  for (let c = 0; c < GRID_SIZE; c++) {
    let full = true;
    for (let r = 0; r < GRID_SIZE; r++) {
      if (grid[r][c] === null) {
        full = false;
        break;
      }
    }
    if (full) cols.push(c);
  }
  return { rows, cols };
}

/** Rows/columns/cells that would clear if piece were placed at anchor. */
export function previewPlacementClears(grid, piece, row, col) {
  if (!canPlace(grid, piece, row, col)) {
    return { rows: [], cols: [], cells: [] };
  }
  const placedGrid = placePieceOnGrid(grid, piece, row, col);
  const { rows, cols } = findLinesToClear(placedGrid);
  const { clearedCells } = clearCompletedLines(placedGrid);
  return { rows, cols, cells: clearedCells };
}

export function ghostCells(piece, row, col) {
  if (!piece || row == null || col == null) return [];
  return piece.cells.map(([dr, dc]) => [row + dr, col + dc]);
}
