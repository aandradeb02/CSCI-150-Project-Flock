// Campus map dimensions in SVG units, and view boxes that zoom in on a lot.
export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 612;
export const FULL_VIEW_BOX = `0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`;

// Tighter crop for the desktop map's zoom into a lot's skeleton, so the stalls are big enough to see.
export const LOT_ZOOM = { padding: 1.3, minWidth: 120 };

// Crops the map to a box around one lot, keeping the given width:height aspect and staying on the map.
// padding is how many times the lot's size the box spans; minWidth keeps tiny lots from over-zooming.
export function getFocusViewBox(lot, aspect = 2, { padding = 2.4, minWidth = 260 } = {}) {
  const xs = lot.coordinates.points.map(([x]) => x);
  const ys = lot.coordinates.points.map(([, y]) => y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const lotW = Math.max(...xs) - minX;
  const lotH = Math.max(...ys) - minY;

  const width = Math.min(MAP_WIDTH, Math.max(minWidth, lotW * padding, lotH * padding * aspect));
  const height = Math.min(MAP_HEIGHT, width / aspect);
  const clamp = (v, max) => Math.min(Math.max(v, 0), max);
  const x = clamp(minX + lotW / 2 - width / 2, MAP_WIDTH - width);
  const y = clamp(minY + lotH / 2 - height / 2, MAP_HEIGHT - height);

  return [x, y, width, height].map((v) => Math.round(v * 10) / 10).join(' ');
}
