// Parallax background layout for Flappy — positions are in a repeating tile.

export const SCENERY_TILE = 920;

/** Clouds drift slowly high in the sky. y is a fraction of playable height. */
export const CLOUDS = [
  { x: 30, y: 0.08, scale: 1.15, opacity: 0.95 },
  { x: 210, y: 0.16, scale: 0.75, opacity: 0.85 },
  { x: 420, y: 0.06, scale: 0.95, opacity: 0.9 },
  { x: 580, y: 0.2, scale: 0.65, opacity: 0.8 },
  { x: 760, y: 0.11, scale: 1.05, opacity: 0.88 },
];

/** Trees sit on the ground line; scale varies for depth. */
export const TREES = [
  { x: 20, scale: 0.55, flip: false },
  { x: 160, scale: 0.72, flip: true },
  { x: 340, scale: 0.48, flip: false },
  { x: 500, scale: 0.85, flip: false },
  { x: 680, scale: 0.6, flip: true },
  { x: 820, scale: 0.78, flip: false },
];

/** Bushes / small trees between the big trees. */
export const BUSHES = [
  { x: 110, scale: 0.38, flip: true },
  { x: 280, scale: 0.32, flip: false },
  { x: 450, scale: 0.36, flip: true },
  { x: 620, scale: 0.34, flip: false },
  { x: 790, scale: 0.4, flip: true },
];

export const PARALLAX = {
  hills: 0.06,
  clouds: 0.14,
  trees: 0.38,
  bushes: 0.48,
};

/** Return on-screen copies of tiled scenery items for one parallax layer. */
export function visibleScenery(items, scrollX, screenWidth, speed, margin = 120) {
  const offset = scrollX * speed;
  const tile = SCENERY_TILE;
  const start = Math.floor((offset - margin) / tile) - 1;
  const end = Math.ceil((offset + screenWidth + margin) / tile) + 1;
  const visible = [];

  for (let tileIndex = start; tileIndex <= end; tileIndex += 1) {
    for (const item of items) {
      const x = item.x + tileIndex * tile - offset;
      if (x < -margin || x > screenWidth + margin) continue;
      visible.push({ ...item, x, key: `${item.x}-${tileIndex}` });
    }
  }

  return visible;
}
