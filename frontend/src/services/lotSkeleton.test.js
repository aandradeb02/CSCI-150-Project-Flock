import { describe, it, expect } from 'vitest';
import { parseLotSkeleton, fitSkeletonToLot, hasLotSkeleton, loadLotSkeleton, SKELETON_LOT_CODES } from './lotSkeleton';
import { INITIAL_LOTS } from '../mocks/mockData';

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" data-lot="PX">
  <style>.stall { fill: red; }</style>
  <g id="outline"><polygon class="lot-outline" points="0,0 200,0 200,100 0,100"/></g>
  <g id="islands">
    <polygon class="island" points="0,0 10,0 10,50 0,50"/>
    <polygon class="no-parking" points="100,0 120,0 120,20"/>
  </g>
  <g id="aisles">
    <polyline class="aisle" points="0,75 200,75"/>
    <polygon class="aisle-arrow" points="100,70 110,75 100,80"/>
  </g>
  <g id="rows">
    <g class="stall-row" id="zone1" data-spots="2" data-direction="horizontal">
      <polygon class="stall" data-row="zone1" data-spot="0" points="20,0 60,0 60,50 20,50"/>
      <polygon class="stall skip ada" data-row="zone1" data-spot="1" points="60,0 100,0 100,50 60,50"/>
    </g>
    <g class="stall-row" id="zone2" data-spots="1" data-direction="horizontal">
      <polygon class="stall loading" data-row="zone2" data-spot="0" points="100,0 140,0 140,50 100,50"/>
    </g>
  </g>
  <g id="entrances"><circle class="entrance" cx="0" cy="75" r="5" data-label="edge-w"/></g>
</svg>`;

describe('parseLotSkeleton', () => {
  it('reads every layer into points in image pixels', () => {
    const skeleton = parseLotSkeleton(SVG);
    expect(skeleton.lot).toBe('PX');
    expect(skeleton.outline).toEqual([[0, 0], [200, 0], [200, 100], [0, 100]]);
    expect(skeleton.islands).toEqual([[[0, 0], [10, 0], [10, 50], [0, 50]]]);
    expect(skeleton.noParking).toEqual([[[100, 0], [120, 0], [120, 20]]]);
    expect(skeleton.aisles).toEqual([[[0, 75], [200, 75]]]);
    expect(skeleton.arrows).toHaveLength(1);
    expect(skeleton.entrances).toEqual([{ x: 0, y: 75, label: 'edge-w' }]);
  });

  it('keeps each stall with its row, spot number, and skip/ADA/loading flags', () => {
    const [row, loadingRow] = parseLotSkeleton(SVG).rows;
    expect(row).toMatchObject({ id: 'zone1', spots: 2 });
    expect(row.stalls.map(({ spot, skip, ada, loading }) => ({ spot, skip, ada, loading }))).toEqual([
      { spot: 0, skip: false, ada: false, loading: false },
      { spot: 1, skip: true, ada: true, loading: false }
    ]);
    expect(loadingRow.stalls[0]).toMatchObject({ spot: 0, skip: false, ada: false, loading: true });
  });

  it('reads painted stall lines per row, or none when the layer is missing', () => {
    const withLines = SVG.replace(
      '<g id="entrances">',
      '<g id="markings"><path class="stall-lines" data-row="zone1" d="M20 0L20 50M60 0L60 50M20 50L100 50"/></g><g id="entrances">'
    );
    expect(parseLotSkeleton(withLines).markings).toEqual([{
      row: 'zone1',
      steps: [['M', 20, 0], ['L', 20, 50], ['M', 60, 0], ['L', 60, 50], ['M', 20, 50], ['L', 100, 50]]
    }]);
    expect(parseLotSkeleton(SVG).markings).toEqual([]);
  });

  it('rejects broken XML and SVGs without a lot outline', () => {
    expect(() => parseLotSkeleton('<svg><g>')).toThrow('not valid SVG');
    expect(() => parseLotSkeleton('<svg xmlns="http://www.w3.org/2000/svg"><g id="rows"/></svg>')).toThrow('outline');
  });
});

describe('fitSkeletonToLot', () => {
  it("stretches the outline's box onto the lot's box, each axis on its own", () => {
    const fitted = fitSkeletonToLot(parseLotSkeleton(SVG), [[300, 50], [400, 50], [400, 75], [300, 75]]);
    expect(fitted.outline).toEqual([[300, 50], [400, 50], [400, 75], [300, 75]]);
    expect(fitted.rows[0].stalls[0].points[2]).toEqual([330, 62.5]);
    expect(fitted.entrances[0]).toMatchObject({ x: 300, y: 68.75 });
  });

  it('moves stall lines with everything else', () => {
    const skeleton = { ...parseLotSkeleton(SVG), markings: [{ row: 'zone1', steps: [['M', 200, 100], ['L', 0, 0]]}] };
    const fitted = fitSkeletonToLot(skeleton, [[300, 50], [400, 50], [400, 75], [300, 75]]);
    expect(fitted.markings[0].steps).toEqual([['M', 400, 75], ['L', 300, 50]]);
  });
});

describe('skeleton registry', () => {
  it('finds lots by their file name and ignores the rest', () => {
    expect(hasLotSkeleton('P20')).toBe(true);
    expect(hasLotSkeleton('NOPE')).toBe(false);
    expect(hasLotSkeleton(undefined)).toBe(false);
  });

  it('loads and parses a skeleton, or resolves null for a lot without one', async () => {
    expect((await loadLotSkeleton('P20')).lot).toBe('P20');
    expect(await loadLotSkeleton('NOPE')).toBeNull();
  });
});

// Every SVG dropped into src/assets/lot-skeletons/ must pass these before it reaches the map.
const FILES = import.meta.glob('../assets/lot-skeletons/*.svg', { query: '?raw', import: 'default', eager: true });
const LOT_CODES = INITIAL_LOTS.map((lot) => lot.code);

describe.each(SKELETON_LOT_CODES)('lot skeleton file %s.svg', (code) => {
  const skeleton = parseLotSkeleton(FILES[`../assets/lot-skeletons/${code}.svg`]);

  it('is named after a lot on the map and says so in data-lot', () => {
    expect(LOT_CODES).toContain(code);
    expect(skeleton.lot).toBe(code);
  });

  it('has an outline and at least one row', () => {
    expect(skeleton.outline.length).toBeGreaterThanOrEqual(3);
    expect(skeleton.rows.length).toBeGreaterThan(0);
  });

  it('has unique row ids, each with stalls numbered 0 to data-spots - 1', () => {
    const ids = skeleton.rows.map((row) => row.id);
    expect(new Set(ids).size).toBe(ids.length);
    skeleton.rows.forEach((row) => {
      expect(row.stalls.map((stall) => stall.spot), row.id).toEqual([...Array(row.spots).keys()]);
      row.stalls.forEach((stall) => expect(stall.points, `${row.id} spot ${stall.spot}`).toHaveLength(4));
    });
  });
});
