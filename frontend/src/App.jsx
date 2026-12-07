import { useState, useEffect, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
import { INITIAL_LOTS } from './mocks/mockData';
import { fetchParkingLots, uploadLotImage, DATA_SOURCE, API_BASE } from './services/parkingService';
import { loadSavedUser, saveUser, clearSavedUser } from './services/userStorage';
import Navbar from './components/Navbar';
import LotList from './components/LotList';
import CampusMap from './components/CampusMap';
import ForecastPanel from './components/ForecastPanel';
import AccountModal from './components/AccountModal';
import AdminModal from './components/AdminModal';
import AdminPanel from './components/AdminPanel';
import useIsMobile from './hooks/useIsMobile';

// Fixed load delay used only in mock mode (VITE_USE_MOCK unset), ignored by the live API
const MOCK_DELAY_MS = 200;
const MAX_LOG_LINES = 100;

export default function App() {
  // Core Data States
  const [lots, setLots] = useState(INITIAL_LOTS);
  const [loading, setLoading] = useState(false);
  const [timeoutError, setTimeoutError] = useState(null);
  const [systemLogs, setSystemLogs] = useState([
    '[SYSTEM] FlockLite Demo initialized.'
  ]);

  // User Preferences & Filtering
  const [permitFilter, setPermitFilter] = useState(() => loadSavedUser()?.permitType || 'All');
  const [currentUser, setCurrentUser] = useState(loadSavedUser);
  const [favoriteLotId, setFavoriteLotId] = useState(() => {
    return localStorage.getItem('flocklite_favorite_lot') || null;
  });

  // View States: split list + map on desktop, list only on mobile (portrait screens)
  const isMobile = useIsMobile();
  const [selectedLotId, setSelectedLotId] = useState(null);
  const [showHeatZones, setShowHeatZones] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);

  useEffect(() => {
  if (favoriteLotId) {
    localStorage.setItem('flocklite_favorite_lot', favoriteLotId);
  } else {
    localStorage.removeItem('flocklite_favorite_lot');
  }
}, [favoriteLotId]);

  // Admin State: the full-screen admin panel opens after a successful admin login.
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  // Ids of lots marked unavailable by an admin, as { [lotId]: true }. Kept apart from `lots`
  // so a data refresh does not wipe them out. Frontend only for now: resets on reload.
  const [unavailableLots, setUnavailableLots] = useState({});

  // Connection status shown in the admin panel's System tab
  const [connection, setConnection] = useState({
    lastLoadedAt: null,
    lastLoadMs: null,
    lastError: null,
    lastErrorAt: null
  });

  const appendSystemLog = (msg) => {
    const time = new Date().toLocaleTimeString();
    setSystemLogs((prev) => [`[${time}] ${msg}`, ...prev.slice(0, MAX_LOG_LINES - 1)]);
  };

  const recordError = (message) =>
    setConnection((prev) => ({ ...prev, lastError: message, lastErrorAt: new Date() }));

  useEffect(() => {
    const hasSeenPrompt = localStorage.getItem('flocklite_seen_onboarding');
    if (!hasSeenPrompt && !currentUser) {
      localStorage.setItem('flocklite_seen_onboarding', 'true');
    }
  }, [currentUser]);

  // Load live parking lot occupancy on mount
  useEffect(() => {
    loadLots();
  }, []);

  // Load parking lot occupancy from the backend (or mock data), with the 15s timeout and error handling
  const loadLots = (updatedLots = lots) => {
    const startedAt = performance.now();
    setLoading(true);
    setTimeoutError(null);
    fetchParkingLots({
      simulatedDelayMs: MOCK_DELAY_MS,
      customLots: updatedLots,
      permitFilter,
      onSystemLog: appendSystemLog
    })
      .then((data) => {
        setLots(data);
        setLoading(false);
        setConnection((prev) => ({
          ...prev,
          lastLoadedAt: new Date(),
          lastLoadMs: Math.round(performance.now() - startedAt)
        }));
      })
      .catch((err) => {
        setLoading(false);
        setTimeoutError(err.message);
        recordError(err.message);
        appendSystemLog(`[TIMEOUT] ${err.message}`);
      });
  };

  const handlePermitChange = (newPermit) => {
    setPermitFilter(newPermit);
    loadLots();
  };

  // Admin: mark a lot unavailable or available again
  const handleSetAvailability = (lotId, available) => {
    const lot = lots.find((l) => l.id === lotId);
    setUnavailableLots((prev) => {
      const next = { ...prev };
      if (available) delete next[lotId];
      else next[lotId] = true;
      return next;
    });
    appendSystemLog(`[ADMIN] Marked ${lot?.code ?? lotId} ${available ? 'available' : 'unavailable'}.`);
  };

  // Admin: send an aerial image to the backend image processor, then reload the lots so the map updates
  const handleUploadImage = async (lotCode, imageFile) => {
    try {
      const result = await uploadLotImage(lotCode, imageFile);
      appendSystemLog(`[ADMIN] Processed image for ${result.lot}: ${result.available}/${result.total_spaces} open.`);
      loadLots();
      return result;
    } catch (err) {
      recordError(`Upload failed for ${lotCode}: ${err.message}`);
      appendSystemLog(`[ADMIN] Upload failed for ${lotCode}: ${err.message}`);
      throw err;
    }
  };

  const displayLots = lots.map((lot) =>
    unavailableLots[lot.id] ? { ...lot, unavailable: true } : lot
  );

  const filteredLots = displayLots.filter((lot) =>
    permitFilter === 'All' ? true : (lot.permitType || '').toLowerCase() === permitFilter.toLowerCase()
  );

  const sortedLots = [
  ...filteredLots.filter(lot => lot.id === favoriteLotId),
  ...filteredLots.filter(lot => lot.id !== favoriteLotId)
];

const toggleFavorite = (lotId) => {
  setFavoriteLotId((currentFavorite) =>
    currentFavorite === lotId ? null : lotId
  );
};

  // Look the selected lot up by id so its forecast panel follows refreshed data.
  // A lot hidden by the permit filter closes its forecast (and stays closed if the filter is undone).
  const selectedLot = filteredLots.find((lot) => lot.id === selectedLotId) ?? null;
  if (selectedLotId && !selectedLot) setSelectedLotId(null);
  const selectLot = useCallback((lot) => setSelectedLotId(lot.id), []);
  const closeForecast = useCallback(() => setSelectedLotId(null), []);

  // User Login Handler
  const handleUserLogin = (account) => {

    const userObj = { username: account.email, email: account.email, role: account.role }; // EDIT: was { username }
    saveUser(userObj);                     
    setCurrentUser(userObj);              
    setShowAccountModal(false);            
    appendSystemLog(`[ACCOUNT] User login successful for ${account.email}.`); // EDIT: username -> account.email
    alert(`Login successful for ${account.email}.`);                          // EDIT: username -> account.email
  };

  const handleUserLogout = () => {
    clearSavedUser();
    setCurrentUser(null);
    appendSystemLog('[ACCOUNT] Logged out.');
    setShowAccountModal(false);
  };

  return (
    <div className="app-container">
      <Navbar
        permitFilter={permitFilter}
        onPermitChange={handlePermitChange}
        isMobile={isMobile}
        currentUser={currentUser}
        onOpenAccount={() => setShowAccountModal(true)}
        onOpenAdmin={() => setShowAdminModal(true)}
      />

      {/* 15-Second Timeout Banner */}
      {timeoutError && (
        <div className="error-banner">
          <div>
            <strong>Timeout Error:</strong> {timeoutError}
          </div>
          <button className="btn btn-primary" onClick={() => loadLots()}>
            <RefreshCw size={15} /> Refresh Now
          </button>
        </div>
      )}

      {/* Main Content Area: Split-Screen on Desktop, List on Mobile.
          The forecast panel slides over the list column. */}
      <main className={`dashboard-grid ${isMobile ? 'mode-list' : 'mode-split'}`}>
        <div className="list-column">
          <LotList
            lots={sortedLots}
            totalCount={displayLots.length}
            loading={loading}
            onRefresh={() => loadLots()}
            onSelectLot={selectLot}
            covered={Boolean(selectedLot)}
            favoriteLotId={favoriteLotId}
            onToggleFavorite={toggleFavorite}
          />
          <ForecastPanel
            lot={selectedLot}
            lots={filteredLots}
            isMobile={isMobile}
            onSelectLot={selectLot}
            onClose={closeForecast}
          />
        </div>

        {!isMobile && (
          <CampusMap
            lots={filteredLots}
            onSelectLot={selectLot}
            selectedLotId={selectedLotId}
            showHeatZones={showHeatZones}
            onToggleHeatZones={() => setShowHeatZones((prev) => !prev)}
          />
        )}
      </main>

      {showAccountModal && (
        <AccountModal
          currentUser={currentUser}
          onLogin={handleUserLogin}
          onLogout={handleUserLogout}
          onClose={() => setShowAccountModal(false)}
        />
      )}

      <AdminModal
        open={showAdminModal}
        isAuthenticated={isAdminAuthenticated}
        onLogin={() => {
          setIsAdminAuthenticated(true);
          setShowAdminPanel(true);
          appendSystemLog('[ADMIN] Admin login successful.');
        }}
        onLogout={() => {
          setIsAdminAuthenticated(false);
          setShowAdminPanel(false);
          appendSystemLog('[ADMIN] Admin logged out.');
        }}
        onOpenPanel={() => setShowAdminPanel(true)}
        onClose={() => setShowAdminModal(false)}
      />

      {isAdminAuthenticated && showAdminPanel && (
        <AdminPanel
          lots={displayLots}
          systemLogs={systemLogs}
          connection={{ source: DATA_SOURCE, apiBase: API_BASE, loading, ...connection }}
          onRefreshLots={() => loadLots()}
          onClearLogs={() => setSystemLogs([])}
          onSetAvailability={handleSetAvailability}
          onUploadImage={handleUploadImage}
          onClose={() => setShowAdminPanel(false)}
        />
      )}
    </div>
  );
}
