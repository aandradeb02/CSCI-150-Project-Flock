
import { RefreshCw, ChevronRight, Clock, Star } from 'lucide-react';
import { isLotUpdating, isLotUnavailable, isStaffLot, getStatusBarColor } from '../services/lotStatus';

// Lot status card. With onSelectLot it is tappable and opens that lot's forecast.
export function LotCard({ lot, onSelectLot, isFavorite = false, onToggleFavorite }) {
  const isUnavailable = isLotUnavailable(lot);
  const isUpdating = isUnavailable || isLotUpdating(lot);
  const barColor = getStatusBarColor(lot);
  const openPct = isUpdating ? null : 100 - lot.percentFull;

  const tapProps = onSelectLot
    ? {
        role: 'button',
        tabIndex: 0,
        'data-lot-id': lot.id,
        onClick: () => onSelectLot(lot),
        onKeyDown: (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectLot(lot);
          }
        }
      }
    : {};

  return (
    <div className="lot-card-wrapper">
      <div className={`lot-card ${onSelectLot ? 'tappable' : ''}`} {...tapProps}>
        <div className="lot-card-top">
          <div>
            <span className={`permit-tag ${(lot.permitType || 'Student').toLowerCase()}`}>
              {isStaffLot(lot) ? 'Yellow Permit • Staff' : 'Green Permit • Student'}
            </span>
            <h3>{lot.name}</h3>
          </div>

          <div className="lot-pct-box">
            {isUnavailable ? (
              <span className="unavailable-badge">Unavailable</span>
            ) : isUpdating ? (
              <span className="updating-badge">Still Updating...</span>
            ) : (
              <div className="pct-stack">
                <span className="pct-number" style={{ color: barColor }}>
                  {lot.percentFull}% Full
                </span>
                <span className="pct-sub">({openPct}% Open)</span>
              </div>
            )}
          </div>
        </div>

        {/* Reversed Status Progress Bar: Width = % Full */}
        <div
          className="progress-track"
          title={isUnavailable ? 'Unavailable' : isUpdating ? 'Updating' : `${lot.percentFull}% Full`}
        >
          <div
            className="progress-fill"
            style={{
              width: isUpdating ? '100%' : `${lot.percentFull}%`,
              backgroundColor: barColor
            }}
          />
        </div>

        <div className="lot-card-footer">
          <span className="timestamp">
            <Clock size={13} /> {lot.lastUpdated}
            {!isUpdating && (
              <span className="delta">
                ({lot.fiveMinDelta >= 0 ? `+${lot.fiveMinDelta}%` : `${lot.fiveMinDelta}%`} full / 5m)
              </span>
            )}
          </span>

          {onSelectLot && (
            <span className="card-hint">
              Forecast <ChevronRight size={14} />
            </span>
          )}
        </div>
      </div>

      {onToggleFavorite && (
        <button
          type="button"
          className="favorite-btn"
          aria-label={
            isFavorite
              ? `Remove ${lot.name} from favorites`
              : `Favorite ${lot.name}`
          }
          aria-pressed={isFavorite}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(lot.id);
          }}
        >
          <Star
            size={20}
            fill={isFavorite ? '#eab308' : 'none'}
            color={isFavorite ? '#eab308' : 'currentColor'}
          />
        </button>
      )}
    </div>
  );
}

// Left Column: Parking Lot List & Reversed Status Bars (% Full)
export default function LotList({
  lots,
  totalCount,
  loading,
  onRefresh,
  onSelectLot,
  covered = false,
  favoriteLotId,
  onToggleFavorite
}) {
  return (
    <section className="panel list-panel" aria-hidden={covered || undefined} inert={covered}>
      <div className="panel-header">
        <div>
          <h2>Lot Occupancy Status</h2>
          <p className="muted">
            Showing {lots.length} of {totalCount} lot(s) • Bars fill from 0% (Empty) to 100% (Full)
          </p>
        </div>

        <button
          className="btn btn-sm"
          onClick={onRefresh}
          disabled={loading}
        >
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          {loading ? 'Loading...' : 'Refresh'}
        </button>
      </div>

      <div className="lot-cards">
        {lots.map((lot) => (
          <LotCard
            key={lot.id}
            lot={lot}
            onSelectLot={onSelectLot}
            isFavorite={favoriteLotId === lot.id}
            onToggleFavorite={onToggleFavorite}
          />
        ))}
      </div>
    </section>
  );
}
