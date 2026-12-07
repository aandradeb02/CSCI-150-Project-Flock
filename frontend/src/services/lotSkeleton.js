// Lot skeletons: SVG layouts of a lot's stalls, islands, aisles and entrances,
// traced from a satellite image (see docs/lot-skeleton-svg-guide.md).
// Drop <LOT_CODE>.svg into src/assets/lot-skeletons/ and that lot zooms to its skeleton when selected.

// Each file is its own chunk, loaded the first time its lot is selected.
const SKELETON_FILES = import.meta.glob('../assets/lot-skeletons/*.svg', { query: '?raw', import: 'default' });

const loaders = new Map(
  Object.entries(SKELETON_FILES).map(([path, load]) => [path.split('/').pop().replace(/\.svg$/i, ''), load])
);

export const SKELETON_LOT_CODES = [...loaders.keys()];

export function hasLotSkeleton(code) {
  return loaders.has(code);
}

const cache = new Map();

// Resolves to the parsed skeleton, or null if the lot has none or its file is broken.
export function loadLotSkeleton(code) {
  if (!hasLotSkeleton(code)) return Promise.resolve(null);
  if (!cache.has(code)) {
    cache.set(code, loaders.get(code)()
      .then(parseLotSkeleton)
      .catch((err) => {
        console.error(`Lot skeleton ${code}.svg could not be loaded:`, err);
        return null;
      }));
  }
  return cache.get(code);
}

// "1,2 3,4" -> [[1, 2], [3, 4]]
function toPoints(attr) {
  const nums = (attr || '').trim().split(/[\s,]+/).filter(Boolean).map(Number);
  const points = [];
  for (let i = 0; i + 1 < nums.length; i += 2) points.push([nums[i], nums[i + 1]]);
  return points;
}

// "M1 2L3 4" -> [['M', 1, 2], ['L', 3, 4]]. Stall-line paths only use absolute M and L.
function toPathSteps(d) {
  const steps = [];
  for (const [, cmd, args] of (d || '').matchAll(/([ML])([^ML]*)/g)) {
    const nums = args.trim().split(/[\s,]+/).filter(Boolean).map(Number);
    for (let i = 0; i + 1 < nums.length; i += 2) steps.push([i === 0 ? cmd : 'L', nums[i], nums[i + 1]]);
  }
  return steps;
}

// Reads the skeleton SVG into plain data in the source image's pixel coordinates.
export function parseLotSkeleton(svgText) {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  if (doc.querySelector('parsererror')) throw new Error('not valid SVG');

  const outline = doc.querySelector('#outline .lot-outline');
  if (!outline) throw new Error('missing the lot outline');

  const all = (selector) => [...doc.querySelectorAll(selector)];
  const pointsOf = (selector) => all(selector).map((el) => toPoints(el.getAttribute('points')));

  return {
    lot: doc.documentElement.getAttribute('data-lot'),
    outline: toPoints(outline.getAttribute('points')),
    islands: pointsOf('#islands .island'),
    noParking: pointsOf('#islands .no-parking'),
    aisles: pointsOf('#aisles .aisle'),
    arrows: pointsOf('#aisles .aisle-arrow'),
    rows: all('#rows .stall-row').map((row) => ({
      id: row.getAttribute('id'),
      spots: Number(row.getAttribute('data-spots')),
      stalls: [...row.querySelectorAll('.stall')].map((stall) => ({
        spot: Number(stall.getAttribute('data-spot')),
        points: toPoints(stall.getAttribute('points')),
        skip: stall.classList.contains('skip'),
        ada: stall.classList.contains('ada'),
        loading: stall.classList.contains('loading')
      }))
    })),
    // Optional painted stall lines, one path per row (open on the aisle side).
    markings: all('#markings .stall-lines').map((el) => ({
      row: el.getAttribute('data-row'),
      steps: toPathSteps(el.getAttribute('d'))
    })),
    entrances: all('#entrances .entrance').map((el) => ({
      x: Number(el.getAttribute('cx')),
      y: Number(el.getAttribute('cy')),
      label: el.getAttribute('data-label')
    }))
  };
}

function boundsOf(points) {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

// Moves a skeleton into map units by stretching its outline's bounding box onto the lot polygon's.
// The axes scale separately because the campus map is not to scale (P20 is drawn ~40% shorter than the photo).
export function fitSkeletonToLot(skeleton, lotPoints) {
  const from = boundsOf(skeleton.outline);
  const to = boundsOf(lotPoints);
  const sx = (to.maxX - to.minX) / (from.maxX - from.minX || 1);
  const sy = (to.maxY - to.minY) / (from.maxY - from.minY || 1);
  const round = (v) => Math.round(v * 100) / 100;
  const toMap = ([x, y]) => [round(to.minX + (x - from.minX) * sx), round(to.minY + (y - from.minY) * sy)];
  const mapEach = (shapes) => shapes.map((points) => points.map(toMap));

  return {
    ...skeleton,
    outline: skeleton.outline.map(toMap),
    islands: mapEach(skeleton.islands),
    noParking: mapEach(skeleton.noParking ?? []),
    aisles: mapEach(skeleton.aisles),
    arrows: mapEach(skeleton.arrows),
    rows: skeleton.rows.map((row) => ({
      ...row,
      stalls: row.stalls.map((stall) => ({ ...stall, points: stall.points.map(toMap) }))
    })),
    markings: (skeleton.markings ?? []).map((marking) => ({
      ...marking,
      steps: marking.steps.map(([cmd, x, y]) => [cmd, ...toMap([x, y])])
    })),
    entrances: skeleton.entrances.map((entrance) => {
      const [x, y] = toMap([entrance.x, entrance.y]);
      return { ...entrance, x, y };
    })
  };
}
