// Draws a lot's skeleton (already fitted to map units) in place of its plain polygon.
// Colors come from App.css; outlineColor is the permit color, stallColor the permit or heat zone color.
const toAttr = (points) => points.map(([x, y]) => `${x},${y}`).join(' ');

const ENTRANCE_RADIUS = 1.6;

export default function LotSkeleton({ skeleton, outlineColor, stallColor }) {
  return (
    <g className={`lot-skeleton${skeleton.markings?.length ? ' has-markings' : ''}`} style={{ '--permit-color': outlineColor, '--stall-color': stallColor }}>
      <polygon className="lot-outline" points={toAttr(skeleton.outline)} />
      {skeleton.islands.map((points, i) => (
        <polygon key={`island-${i}`} className="island" points={toAttr(points)} />
      ))}
      {skeleton.noParking?.map((points, i) => (
        <polygon key={`no-parking-${i}`} className="no-parking" points={toAttr(points)} />
      ))}
      {skeleton.aisles.map((points, i) => (
        <polyline key={`aisle-${i}`} className="aisle" points={toAttr(points)} />
      ))}
      {skeleton.arrows.map((points, i) => (
        <polygon key={`arrow-${i}`} className="aisle-arrow" points={toAttr(points)} />
      ))}
      {skeleton.rows.map((row) => (
        <g key={row.id} className="stall-row" data-row={row.id}>
          {row.stalls.map((stall) => (
            <polygon
              key={stall.spot}
              className={`stall${stall.skip ? ' skip' : ''}${stall.ada ? ' ada' : ''}${stall.loading ? ' loading' : ''}`}
              data-spot={stall.spot}
              points={toAttr(stall.points)}
            />
          ))}
        </g>
      ))}
      {skeleton.markings?.length > 0 && (
        <g className="markings">
          {skeleton.markings.map((marking, i) => (
            <path
              key={`marking-${i}`}
              className="stall-lines"
              data-row={marking.row}
              d={marking.steps.map(([cmd, x, y]) => `${cmd}${x} ${y}`).join('')}
            />
          ))}
        </g>
      )}
      {skeleton.entrances.map((entrance, i) => (
        <circle key={`entrance-${i}`} className="entrance" cx={entrance.x} cy={entrance.y} r={ENTRANCE_RADIUS} />
      ))}
    </g>
  );
}
