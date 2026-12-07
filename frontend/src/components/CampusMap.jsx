import { useMemo } from 'react';
import { Flame } from 'lucide-react';
import CampusMapBase from './CampusMapBase';
import LotSkeleton from './LotSkeleton';
import { getLotLabelLayout } from '../services/lotLabelLayout';
import { isLotUpdating, isLotUnavailable, getMapPolygonColor, MAP_UNAVAILABLE_COLOR } from '../services/lotStatus';
import { MAP_WIDTH, MAP_HEIGHT, FULL_VIEW_BOX, LOT_ZOOM, getFocusViewBox } from '../services/mapView';
import { getLotHeatZone } from '../services/lotHeatZone';
import { hasLotSkeleton, fitSkeletonToLot } from '../services/lotSkeleton';
import useLotSkeleton from '../hooks/useLotSkeleton';
import useAnimatedViewBox from '../hooks/useAnimatedViewBox';

// Interactive lot polygon with its code and status labels.
// Heat zones fill the lot, leaving the permit color on the outline.
// With a skeleton (selected lot that has one), draws the stall layout instead.
function MapLot({ lot, onSelectLot, selected, showHeatZones, skeleton }) {
  const polyColor = getMapPolygonColor(lot);
  const heatColor = showHeatZones ? getLotHeatZone(lot).color : null;

  if (skeleton) {
    return (
      <g className={`map-lot-group ${selected ? 'selected' : ''}`} onClick={() => onSelectLot(lot)}>
        <LotSkeleton skeleton={skeleton} outlineColor={polyColor} stallColor={heatColor ?? polyColor} />
      </g>
    );
  }

  const isUpdating = isLotUpdating(lot);
  const { points, label } = lot.coordinates;
  const layout = getLotLabelLayout(lot.coordinates);
  const statusText = isUpdating || isLotUnavailable(lot) ? 'Unavailable' : `${lot.percentFull}% Full`;
  const codeLength = layout.fitLength(lot.code, layout.codeSize, layout.codeDy);
  const statusLength = layout.fitLength(statusText, layout.statusSize, layout.statusDy);

  return (
    <g className={`map-lot-group ${selected ? 'selected' : ''}`} onClick={() => onSelectLot(lot)}>
      <polygon
        className="lot-shape"
        points={points.map(([px, py]) => `${px},${py}`).join(' ')}
        fill={heatColor ?? polyColor}
        fillOpacity="0.42"
        stroke={polyColor}
        strokeWidth={selected ? 4 : 2.4}
        strokeLinejoin="round"
      />
      <g transform={layout.transform}>
        <text
          x={label.x + layout.codeDx}
          y={label.y + layout.codeDy}
          textAnchor={layout.codeAnchor}
          fontSize={layout.codeSize}
          fontWeight="800"
          fill="#f8fafc"
          textLength={codeLength}
          lengthAdjust={codeLength ? 'spacingAndGlyphs' : undefined}
        >
          {lot.code}
        </text>
        <text
          x={label.x + layout.statusDx}
          y={label.y + layout.statusDy}
          textAnchor={layout.statusAnchor}
          fontSize={layout.statusSize}
          fontWeight="600"
          fill="#e2e8f0"
          textLength={statusLength}
          lengthAdjust={statusLength ? 'spacingAndGlyphs' : undefined}
        >
          {statusText}
        </text>
      </g>
    </g>
  );
}

// Campus SVG with the interactive lot polygons; selectedLotId outlines one lot and dims the rest.
// With showSkeletons, the selected lot shows its skeleton once loaded, if it has one (desktop map only for now).
export function CampusMapSvg({ lots, onSelectLot, selectedLotId = null, showHeatZones = false, showSkeletons = false, viewBox = FULL_VIEW_BOX }) {
  const selectedLot = lots.find((lot) => lot.id === selectedLotId);
  const skeleton = useLotSkeleton(showSkeletons ? selectedLot?.code : undefined);
  const selectedPoints = selectedLot?.coordinates?.points;
  const fittedSkeleton = useMemo(
    () => (skeleton && selectedPoints ? fitSkeletonToLot(skeleton, selectedPoints) : null),
    [skeleton, selectedPoints]
  );

  return (
    <svg
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid meet"
      className={`campus-svg ${selectedLotId ? 'has-selection' : ''}`}
    >
      <rect x="0" y="0" width={MAP_WIDTH} height={MAP_HEIGHT} fill="#0b1120" />

      <CampusMapBase />

      {/* Interactive Fresno State Demo Parking Lot Polygons */}
      {lots.map((lot) => {
        if (!lot.coordinates) return null;
        return (
          <MapLot
            key={lot.id}
            lot={lot}
            onSelectLot={onSelectLot}
            selected={lot.id === selectedLotId}
            showHeatZones={showHeatZones}
            skeleton={lot.id === selectedLotId ? fittedSkeleton : null}
          />
        );
      })}
    </svg>
  );
}

// Right Column: Customized Fresno State Static Parking Map
// Selecting a lot that has a skeleton zooms the map in on it; deselecting zooms back out.
export default function CampusMap({ lots, onSelectLot, selectedLotId, showHeatZones = false, onToggleHeatZones }) {
  const selectedLot = lots.find((lot) => lot.id === selectedLotId);
  const zoomLot = selectedLot?.coordinates && hasLotSkeleton(selectedLot.code) ? selectedLot : null;
  const viewBox = useAnimatedViewBox(
    zoomLot ? getFocusViewBox(zoomLot, MAP_WIDTH / MAP_HEIGHT, LOT_ZOOM) : FULL_VIEW_BOX
  );

  return (
    <section className="panel map-panel compact-map">
      <div className="panel-header">
        <div>
          <h2>Fresno State Campus Parking Map</h2>
          <p className="muted">
            {zoomLot
              ? `Showing the ${zoomLot.code} layout. Close its forecast to see the whole campus.`
              : 'Click any highlighted lot on the map to view its occupancy forecast'}
          </p>
        </div>

        {onToggleHeatZones && (
          <button
            type="button"
            className={`icon-btn heat-toggle ${showHeatZones ? 'active' : ''}`}
            aria-label={showHeatZones ? 'Hide heat zones' : 'Show heat zones'}
            title={showHeatZones ? 'Hide heat zones' : 'Show heat zones'}
            aria-pressed={showHeatZones}
            onClick={onToggleHeatZones}
          >
            <Flame size={20} />
          </button>
        )}
      </div>

      {/* Map Legend */}
      <div className="map-legend">
        <span><strong>Permit Legend:</strong></span>
        <span className="legend-item">
          <i className="dot" style={{ background: '#16a34a' }} /> Green Student Permit
        </span>
        <span className="legend-item">
          <i className="dot" style={{ background: '#eab308' }} /> Yellow Staff Permit
        </span>
        <span className="legend-item">
          <i className="dot" style={{ background: MAP_UNAVAILABLE_COLOR }} /> Unavailable
        </span>
      </div>

      {/* Customized Fresno State Campus SVG Map */}
      <div className="static-map-canvas">
        <CampusMapSvg
          lots={lots}
          onSelectLot={onSelectLot}
          selectedLotId={selectedLotId}
          showHeatZones={showHeatZones}
          showSkeletons
          viewBox={viewBox}
        />
      </div>
    </section>
  );
}
